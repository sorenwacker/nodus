/**
 * Edge routing gets faster without changing any route
 * (PRODUCT_DESIGN.md > Routing cost).
 *
 * The baseline was re-recorded when the maze router took over the
 * orthogonal and diagonal styles (PRODUCT_DESIGN.md > Edge Routing
 * (PCB-Style)); since then it guards every style's routes again. Re-recorded
 * when edges whose ends face the same way first try a route out, across and
 * in again, when crossing another trace became dearer than two bends, when
 * ports on a wide canvas moved onto its coarser lanes, and when diagonal
 * routes whose standoffs cross began leaving and entering their ports
 * straight (4 of the 4842 routes; #306)
 * (PRODUCT_DESIGN.md > Edge Routing (PCB-Style)).
 */
import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { routeAllEdges, SpatialIndex, setRoutingSpatialIndex, validateOrthogonalPath, validateDiagonalPath, type Point } from '../canvas/routing'

type Style = 'orthogonal' | 'straight' | 'curved' | 'diagonal' | 'hyperbolic' | 'direct'

/** A deterministic graph: nodes on a jittered grid, edges from a linear congruential sequence */
function graph(n: number, e: number, seed: number) {
  let s = seed
  const rand = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: `n${i}`,
    canvas_x: (i % 30) * 320 + Math.round(rand() * 80),
    canvas_y: Math.floor(i / 30) * 220 + Math.round(rand() * 60),
    width: 200 + Math.round(rand() * 60),
    height: 120,
  }))
  const edges = Array.from({ length: e }, (_, i) => ({
    id: `e${i}`,
    source_node_id: `n${Math.floor(rand() * n)}`,
    target_node_id: `n${Math.floor(rand() * n)}`,
  })).filter(x => x.source_node_id !== x.target_node_id)
  return { nodes, edges, map: new Map(nodes.map(x => [x.id, x])) }
}

/** Route as the canvas does: with the spatial index installed */
function route(g: ReturnType<typeof graph>, style: Style) {
  const index = new SpatialIndex()
  index.build(g.map)
  setRoutingSpatialIndex(index)
  try {
    return routeAllEdges(g.edges, g.nodes, g.map, style)
  } finally {
    setRoutingSpatialIndex(null)
  }
}

function fingerprint(): string {
  const hash = createHash('sha256')
  for (const [n, e, seed] of [[40, 60, 1], [150, 250, 2], [300, 500, 3]] as const) {
    const g = graph(n, e, seed)
    for (const style of ['orthogonal', 'straight', 'curved', 'diagonal', 'hyperbolic', 'direct'] as Style[]) {
      const routed = route(g, style)
      for (const id of [...routed.keys()].sort()) hash.update(`${style}|${id}|${routed.get(id)!.svgPath}\n`)
    }
  }
  return hash.digest('hex')
}

describe('edge routing', () => {
  // The fingerprint says only that no route changed; it was re-recorded each
  // time a change was meant. These say what the routes on the same graphs
  // must be, whatever the fingerprint: an orthogonal route runs only
  // horizontally and vertically, a diagonal one also at 45 degrees. On a
  // canvas this wide, before ports moved onto the router's coarser lanes,
  // 49 of 58 and 135 of 249 orthogonal routes had a slanted segment
  // (PRODUCT_DESIGN.md > Edge Routing (PCB-Style))
  function invalidRoutes(style: 'orthogonal' | 'diagonal', valid: (path: Point[]) => boolean): string[] {
    const bad: string[] = []
    for (const [n, e, seed] of [[40, 60, 1], [150, 250, 2], [300, 500, 3]] as const) {
      for (const [id, r] of route(graph(n, e, seed), style)) if (!valid(r.path)) bad.push(`${n}:${id}`)
    }
    return bad
  }

  it('draws every orthogonal route with horizontal and vertical segments only', () => {
    expect(invalidRoutes('orthogonal', validateOrthogonalPath)).toEqual([])
  })

  // The per-edge diagonal router joined top and bottom ports sideways when
  // their standoffs crossed: 3 of the 300-card graph's 500 routes (#306)
  it('draws every diagonal route with 45 and 90 degree segments only', () => {
    expect(invalidRoutes('diagonal', validateDiagonalPath)).toEqual([])
  })

  it('routes exactly as it did when the baseline was recorded', () => {
    expect(fingerprint()).toBe(BASELINE)
  })
})

const BASELINE = '7f95ae6eba72dc9bb47185fd3cccd1c84a09cdad991f03d6b5216181514d48c6'
