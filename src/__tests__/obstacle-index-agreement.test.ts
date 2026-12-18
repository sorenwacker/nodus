/**
 * Obstacles are the same with the spatial index as without it
 * (PRODUCT_DESIGN.md > Routing cost).
 *
 * The index offers the cards that overlap a segment's bounding box; the
 * linear scan offered every card, and both then kept the cards within
 * OBSTACLE_MARGIN of the segment. A run passing 20 px past a card was an
 * obstacle without the index and not with it, so tests, which often route
 * without the index, saw different routes from the canvas, which always
 * installs it. Both now take candidates by the same overlap test.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { findObstacles, OBSTACLE_MARGIN, SpatialIndex, setRoutingSpatialIndex, type NodeRect } from '../canvas/routing'

const card: NodeRect = { id: 'c', canvas_x: 400, canvas_y: 300, width: 200, height: 120 }
const nodes: NodeRect[] = [card, { id: 'far', canvas_x: 2000, canvas_y: 2000, width: 200, height: 120 }]
const map = new Map(nodes.map(n => [n.id!, n]))

function lookUp(segment: [number, number, number, number], indexed: boolean): string[] {
  if (indexed) {
    const index = new SpatialIndex()
    index.build(map)
    setRoutingSpatialIndex(index)
  }
  const [x1, y1, x2, y2] = segment
  return findObstacles(x1, y1, x2, y2, nodes, new Set()).map(n => n.id!).sort()
}

afterEach(() => setRoutingSpatialIndex(null))

const near = OBSTACLE_MARGIN / 2
const segments: Array<[string, [number, number, number, number], string[]]> = [
  ['a horizontal run across the card', [0, 360, 1000, 360], ['c']],
  ['a vertical run across the card', [500, 0, 500, 800], ['c']],
  ['a horizontal run just above the card', [0, 300 - near, 1000, 300 - near], []],
  ['a vertical run just right of the card', [600 + near, 0, 600 + near, 800], []],
  ['a run ending just left of the card', [100, 350, 400 - near, 350], []],
  ['a diagonal through the card', [300, 200, 700, 500], ['c']],
  ['a diagonal whose box overlaps the card but which passes well clear of it', [400, 700, 900, 310], []],
]

describe('obstacles of a segment', () => {
  for (const [name, segment, expected] of segments) {
    it(`are the same with and without the index for ${name}`, () => {
      expect(lookUp(segment, false)).toEqual(expected)
      expect(lookUp(segment, true)).toEqual(expected)
    })
  }
})
