/**
 * An edge label sits on the edge it belongs to, and does not overlap another
 * label or a card (PRODUCT_DESIGN.md > Placing an edge label).
 *
 * On a curve: the midpoint was computed from four points only when the path
 * had exactly four. `hyperbolic` returns six - port, standoff, two control
 * points, standoff, port - so it fell through to the polyline branch, which
 * treats the control points as places the line passes through. The label
 * drifted further from the curve the further those points reached.
 *
 * Apart: every label sat at its path's midpoint whatever was there, so in a
 * hierarchical layout labels lay on top of each other and behind cards.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { placeEdgeLabels, labelBox, type LabelRequest } from '../canvas/routing/labelPlacement'
import { applyHierarchicalLayout } from '../canvas/layout/hierarchicalLayout'
import { routeAllEdges } from '../canvas/routing'


/** B(0.5) of a cubic bezier: the point the label should sit on. */
function bezierMidpoint(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number }
) {
  return {
    x: 0.125 * p0.x + 0.375 * p1.x + 0.375 * p2.x + 0.125 * p3.x,
    y: 0.125 * p0.y + 0.375 * p1.y + 0.375 * p2.y + 0.125 * p3.y,
  }
}

describe('the curve points of an edge path', () => {
  // Mirrors the selection the routing composable makes. A hyperbolic path's
  // curve is entries 1..4; a curved path's is 0..3.
  function curvePoints(style: string, path: Array<{ x: number; y: number }>) {
    if (style === 'curved' && path.length === 4) return path.slice(0, 4)
    if (style === 'hyperbolic' && path.length === 6) return path.slice(1, 5)
    return null
  }

  it('takes the four curve points from a six-entry hyperbolic path', () => {
    const path = [
      { x: 0, y: 0 }, // port
      { x: 10, y: 0 }, // standoff, curve start
      { x: 190, y: 0 }, // control point
      { x: 190, y: 100 }, // control point
      { x: 200, y: 100 }, // standoff, curve end
      { x: 210, y: 100 }, // port
    ]

    const points = curvePoints('hyperbolic', path)

    expect(points).not.toBeNull()
    expect(points![0]).toEqual({ x: 10, y: 0 })
    expect(points![3]).toEqual({ x: 200, y: 100 })
  })

  it('puts the label on the curve, not on the control polygon', () => {
    const path = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 190, y: 0 },
      { x: 190, y: 100 },
      { x: 200, y: 100 },
      { x: 210, y: 100 },
    ]
    const points = curvePoints('hyperbolic', path)!
    const onCurve = bezierMidpoint(points[0], points[1], points[2], points[3])

    // What the polyline fallback would have produced: the midpoint of the whole
    // six-point run, which passes through the control points
    const polylineMid = { x: (path[2].x + path[3].x) / 2, y: (path[2].y + path[3].y) / 2 }

    const drift = Math.hypot(onCurve.x - polylineMid.x, onCurve.y - polylineMid.y)
    expect(drift, 'the two must differ, or this test proves nothing').toBeGreaterThan(10)
    // The curve midpoint sits inside the span, not out at the control points
    expect(onCurve.x).toBeLessThan(190)
  })

  it('leaves a four-entry curved path alone', () => {
    const path = [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 100 },
      { x: 100, y: 100 },
    ]

    expect(curvePoints('curved', path)).toHaveLength(4)
  })

  it('is applied by the routing composable', () => {
    const source = readFileSync(
      resolve(__dirname, '../canvas/composables/edges/useEdgeRouting.ts'),
      'utf-8'
    )
    expect(source).toMatch(/routed\.path\.slice\(1, 5\)/)
  })
})

type Box = ReturnType<typeof labelBox>
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
const cardBox = (c: { canvas_x: number; canvas_y: number; width?: number; height?: number }): Box => ({
  left: c.canvas_x, top: c.canvas_y, right: c.canvas_x + (c.width ?? 200), bottom: c.canvas_y + (c.height ?? 120),
})

/** A horizontal edge along y from x = 0 to x = 600, labelled at its middle */
const horizontal = (id: string, text: string, y: number): LabelRequest => ({
  id, text, x: 300, y, points: [{ x: 0, y }, { x: 600, y }],
})

/** Whether a point lies on a polyline */
function onPath(p: { x: number; y: number }, pts: { x: number; y: number }[], tolerance: number): boolean {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const within = (v: number, lo: number, hi: number) => v >= Math.min(lo, hi) - tolerance && v <= Math.max(lo, hi) + tolerance
    if (within(p.x, a.x, b.x) && within(p.y, a.y, b.y)) return true
  }
  return false
}

describe('placing edge labels', () => {
  it('keeps a label where it is when nothing is in the way', () => {
    expect(placeEdgeLabels([horizontal('a', 'contains', 100)], 12, []).get('a')).toEqual({ x: 300, y: 100 })
  })

  it('moves a label along its own edge off another label', () => {
    // Two edges 4 px apart: their midpoint labels would sit on each other
    const requests = [horizontal('a', 'needs SENSOR dock on', 100), horizontal('b', 'needs SENSOR dock on', 104)]
    const placed = placeEdgeLabels(requests, 12, [])
    const [a, b] = requests.map(r => labelBox(r.text, placed.get(r.id)!.x, placed.get(r.id)!.y, 12))
    expect(overlaps(a, b)).toBe(false)
    for (const r of requests) expect(onPath(placed.get(r.id)!, r.points!, 30)).toBe(true)
  })

  it('moves a label off a card', () => {
    const card = { canvas_x: 250, canvas_y: 60, width: 100, height: 60 }
    const placed = placeEdgeLabels([horizontal('a', 'runs on', 100)], 12, [card]).get('a')!
    expect(overlaps(labelBox('runs on', placed.x, placed.y, 12), cardBox(card))).toBe(false)
  })

  it('places the same labels in the same places whatever order they come in', () => {
    const requests = [horizontal('a', 'affects', 100), horizontal('b', 'runs on', 102), horizontal('c', 'how to', 98)]
    const once = placeEdgeLabels(requests, 12, [])
    const again = placeEdgeLabels([...requests].reverse(), 12, [])
    expect([...again.entries()].sort()).toEqual([...once.entries()].sort())
  })

  it('leaves a curved edge its midpoint', () => {
    const requests = [horizontal('a', 'feeds', 100), { id: 'b', text: 'feeds', x: 300, y: 100, points: null }]
    expect(placeEdgeLabels(requests, 12, []).get('b')).toEqual({ x: 300, y: 100 })
  })

  it('separates the labels of a hierarchical layout, as routed on the canvas', () => {
    const ids = ['root', 'bug', 'build', 'touch', 'arch', 'presence', 'climate', 'pin', 'audio', 'boxA', 'boxB', 'wifi', 'serial', 'voice', 'copro']
    const pairs: [string, string, string][] = [
      ['root', 'build', 'how to'], ['root', 'arch', 'firmware'], ['root', 'boxA', 'runs on'], ['root', 'boxB', 'affects'],
      ['bug', 'arch', 'blocks main loop of'], ['bug', 'audio', 'suspected in'], ['bug', 'voice', 'server'],
      ['build', 'boxA', 'runs on'], ['touch', 'presence', 'affects'], ['touch', 'arch', 'seen in'],
      ['arch', 'presence', 'contains'], ['arch', 'climate', 'contains'], ['arch', 'pin', 'contains'], ['arch', 'audio', 'contains'], ['arch', 'serial', 'contains'],
      ['climate', 'presence', 'uses'], ['climate', 'pin', 'contains'], ['pin', 'audio', 'unlocks'], ['pin', 'wifi', 'encrypts credentials of'],
      ['presence', 'boxA', 'needs SENSOR dock on'], ['presence', 'boxB', 'needs SENSOR dock on'], ['audio', 'voice', 'feeds'],
      ['boxB', 'boxA', 'replaces'], ['wifi', 'copro', 'radio via'], ['boxB', 'copro', 'eduroam needs (P4)'], ['serial', 'copro', 'updates'],
    ]
    // The size labels are drawn at on screen in the reported layout (12 px at about 0.57 zoom)
    const fontSize = 21
    const pos = applyHierarchicalLayout(
      ids.map(id => ({ id, x: 0, y: 0, width: 200, height: 120 })),
      pairs.map(([s, t, label]) => ({ source: s, target: t, label })),
      { labelFontSize: fontSize }
    )
    const cards = ids.map(id => ({ id, canvas_x: pos.get(id)!.x, canvas_y: pos.get(id)!.y, width: 200, height: 120 }))
    const edges = pairs.map(([s, t], i) => ({ id: `e${i}`, source_node_id: s, target_node_id: t }))
    const routes = routeAllEdges(edges, cards, new Map(cards.map(c => [c.id, c])), 'orthogonal')
    const requests: LabelRequest[] = pairs.map(([, , text], i) => {
      const pts = routes.get(`e${i}`)!.path
      const mid = pts[Math.floor(pts.length / 2)]
      return { id: `e${i}`, text, x: mid.x, y: mid.y, points: pts }
    })
    const placed = placeEdgeLabels(requests, fontSize, cards)
    const boxes = requests.map(r => ({ id: r.id, box: labelBox(r.text, placed.get(r.id)!.x, placed.get(r.id)!.y, fontSize) }))
    const clashes: string[] = []
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i].box, boxes[j].box)) clashes.push(`${boxes[i].id}/${boxes[j].id}`)
      for (const c of cards) if (overlaps(boxes[i].box, cardBox(c))) clashes.push(`${boxes[i].id} on ${c.id}`)
    }
    expect(clashes).toEqual([])
  })
})

describe('the edge layer', () => {
  const svg = readFileSync(resolve(__dirname, '../canvas/components/CanvasEdgesSVG.vue'), 'utf8')

  it('draws each label where placement put it', () => {
    expect(svg).toMatch(/placeEdgeLabels\(/)
    expect(svg).toMatch(/<text[\s\S]*?:x="labelAt\(edge\)\.x"[\s\S]*?:y="labelAt\(edge\)\.y - 2"/)
  })

  it('places labels again only when their size changes by a step', () => {
    expect(svg).toMatch(/LABEL_SIZE_STEP/)
    expect(svg).toMatch(/labelSizeAtZoom\(/)
  })

  it('is given the cards on the canvas, so labels keep off them', () => {
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf8')
    expect(canvas).toMatch(/<CanvasEdgesSVG[\s\S]*?:label-obstacles="lodCardNodes"/)
  })

  it('is given every routed edge as points', () => {
    const routing = readFileSync(resolve(__dirname, '../canvas/composables/edges/useEdgeRouting.ts'), 'utf8')
    expect(routing).toMatch(/points: [^\n]*routed\.path/)
  })
})
