/**
 * A diagonal route leaves and enters each card at right angles to the side
 * of its port, also when the standoffs cross (#306, PRODUCT_DESIGN.md >
 * Edge Routing (PCB-Style)).
 *
 * When the target's port lay behind the source's standoff, the route took its
 * shape from whether the edge was wider than tall: from a bottom port to a top
 * port it ran out of the bottom side sideways and into the top side sideways.
 * Moving the end point clear of the arrow head then tilted the last run, a
 * segment at an angle the diagonal style does not allow.
 */
import { describe, it, expect } from 'vitest'
import { routeDiagonal, validateDiagonalPath } from '../canvas/routing/diagonalRouter'
import { GridTracker } from '../canvas/routing/gridTracker'
import type { Point, Side } from '../canvas/routing/types'

const STANDOFF = 80
const ARROW_OFFSET = 5

const NORMAL: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}

function along(p: Point, side: Side, distance: number): Point {
  return { x: p.x + NORMAL[side].x * distance, y: p.y + NORMAL[side].y * distance }
}

function route(startPort: Point, sourceSide: Side, endPort: Point, targetSide: Side): Point[] {
  const { path } = routeDiagonal({
    startPort,
    startStandoff: along(startPort, sourceSide, STANDOFF),
    endPort,
    endStandoff: along(endPort, targetSide, STANDOFF),
    sourceSide,
    targetSide,
    nodes: [],
    excludeIds: new Set(),
    gridTracker: new GridTracker(),
  })
  return path
}

/** The unit direction of a segment, or null where it is not axis-aligned */
function axis(from: Point, to: Point): Point | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) < 1 && Math.abs(dy) >= 1) return { x: 0, y: Math.sign(dy) }
  if (Math.abs(dy) < 1 && Math.abs(dx) >= 1) return { x: Math.sign(dx), y: 0 }
  return null
}

/** As the canvas draws it: the end point moved clear of the arrow head */
function withArrow(path: Point[], targetSide: Side): Point[] {
  return [...path.slice(0, -1), along(path[path.length - 1], targetSide, ARROW_OFFSET)]
}

function expectPerpendicularEnds(path: Point[], sourceSide: Side, targetSide: Side) {
  // Leaves the source outward along its side's normal
  expect(axis(path[0], path[1])).toEqual(NORMAL[sourceSide])
  // Arrives at the target inward, against its side's normal
  const last = axis(path[path.length - 2], path[path.length - 1])
  expect(last).toEqual({ x: -NORMAL[targetSide].x || 0, y: -NORMAL[targetSide].y || 0 })
}

// Cards 200 wide; the target's port lies behind the source's standoff
const CROSSED: Array<[string, Point, Side, Point, Side]> = [
  ['bottom to top, wider than tall', { x: 100, y: 120 }, 'bottom', { x: 500, y: 100 }, 'top'],
  ['top to bottom, wider than tall', { x: 100, y: 100 }, 'top', { x: 500, y: 120 }, 'bottom'],
  ['bottom to top, close beside', { x: 100, y: 120 }, 'bottom', { x: 104, y: 60 }, 'top'],
  ['right to left, taller than wide', { x: 200, y: 60 }, 'right', { x: 180, y: 400 }, 'left'],
  ['bottom to left', { x: 100, y: 120 }, 'bottom', { x: 400, y: 80 }, 'left'],
  ['right to top', { x: 200, y: 60 }, 'right', { x: 150, y: 300 }, 'top'],
  ['right to left, ports level and touching', { x: 960, y: 1199 }, 'right', { x: 959, y: 1200 }, 'left'],
  ['bottom to top, facing each other 53 apart', { x: 187.5, y: 833 }, 'bottom', { x: 170, y: 886 }, 'top'],
  ['right to left, facing each other 103 apart', { x: 2156, y: 498 }, 'right', { x: 2259, y: 482 }, 'left'],
]

/** Axis-parallel segments of one route that run along each other, closer than a trace's width */
function foldsBack(path: Point[]): boolean {
  const segments = path.slice(1).map((p, i) => [path[i], p] as const)
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 2; j < segments.length; j++) {
      const [a0, a1] = segments[i]
      const [b0, b1] = segments[j]
      const horizontal = (s: readonly [Point, Point]) => Math.abs(s[0].y - s[1].y) < 1 && Math.abs(s[0].x - s[1].x) >= 1
      const vertical = (s: readonly [Point, Point]) => Math.abs(s[0].x - s[1].x) < 1 && Math.abs(s[0].y - s[1].y) >= 1
      const overlap = (p0: number, p1: number, q0: number, q1: number) =>
        Math.min(Math.max(p0, p1), Math.max(q0, q1)) - Math.max(Math.min(p0, p1), Math.min(q0, q1)) > 1
      if (horizontal(segments[i]) && horizontal(segments[j]) && Math.abs(a0.y - b0.y) < 4 && overlap(a0.x, a1.x, b0.x, b1.x)) return true
      if (vertical(segments[i]) && vertical(segments[j]) && Math.abs(a0.x - b0.x) < 4 && overlap(a0.y, a1.y, b0.y, b1.y)) return true
    }
  }
  return false
}

describe('a diagonal route whose standoffs cross', () => {
  it.each(CROSSED)('%s leaves and enters at right angles to the port sides', (_, start, sourceSide, end, targetSide) => {
    const path = route(start, sourceSide, end, targetSide)

    expectPerpendicularEnds(path, sourceSide, targetSide)
    expect(path[path.length - 1]).toEqual(end)
  })

  it.each(CROSSED)('%s keeps to 45 and 90 degrees once the end is moved clear of the arrow', (_, start, sourceSide, end, targetSide) => {
    const path = route(start, sourceSide, end, targetSide)

    expect(validateDiagonalPath(path)).toBe(true)
    expect(validateDiagonalPath(withArrow(path, targetSide))).toBe(true)
  })

  it.each(CROSSED)('%s never turns back on itself', (_, start, sourceSide, end, targetSide) => {
    const path = route(start, sourceSide, end, targetSide)

    for (let i = 1; i < path.length - 1; i++) {
      const a = axis(path[i - 1], path[i]) ?? { x: Math.sign(path[i].x - path[i - 1].x), y: Math.sign(path[i].y - path[i - 1].y) }
      const b = axis(path[i], path[i + 1]) ?? { x: Math.sign(path[i + 1].x - path[i].x), y: Math.sign(path[i + 1].y - path[i].y) }
      expect(a.x * b.x + a.y * b.y, `turn at point ${i} of ${JSON.stringify(path)}`).toBeGreaterThanOrEqual(0)
    }
  })

  it.each(CROSSED)('%s does not run back along itself', (_, start, sourceSide, end, targetSide) => {
    expect(foldsBack(route(start, sourceSide, end, targetSide))).toBe(false)
  })

  it('keeps the plain shape when the ports face each other with room for a 45 degree run', () => {
    // Right port to left port 103 across and 16 up: out, 45 degrees, in
    const path = route({ x: 2156, y: 498 }, 'right', { x: 2259, y: 482 }, 'left')

    expect(path).toHaveLength(4)
    expect(validateDiagonalPath(path)).toBe(true)
  })
})
