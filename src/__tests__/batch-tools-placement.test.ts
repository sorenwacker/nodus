/**
 * Cards the agent creates in batches never land on other cards
 * (PRODUCT_DESIGN.md > Placing a new card).
 *
 * create_node found a free spot, but create_nodes_batch, generate_sequence
 * and research_topic laid their cards on a fixed grid from the centre of the
 * view, over whatever was already there.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../llm/queue', () => ({
  llmQueue: {
    generate: vi.fn(async () => JSON.stringify([
      { title: 'Soil carbon', content: 'a' },
      { title: 'Soil water', content: 'b' },
      { title: 'Soil biota', content: 'c' },
    ])),
  },
}))

import { toolRegistry } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import { cardRect, type Rect } from '../lib/cardPlacement'

type Card = { id: string; title: string; canvas_x: number; canvas_y: number; markdown_content: string }

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

function contextOn(existing: Card[]) {
  const nodes = [...existing]
  const created: Card[] = []
  const ctx = {
    store: {
      get filteredNodes() { return nodes },
      filteredEdges: [],
      createNode: vi.fn(async (data: Omit<Card, 'id'>) => {
        const card = { ...data, id: `new-${created.length}` } as Card
        created.push(card)
        nodes.push(card)
        return card
      }),
      createEdge: vi.fn(async () => ({})),
      updateNodeContent: vi.fn(async () => {}),
    },
    // The view centre is where the existing cards are
    screenToCanvas: () => ({ x: 0, y: 0 }),
    snapToGrid: (v: number) => Math.round(v / 20) * 20,
    log: () => {},
  }
  return { ctx: ctx as never, created }
}

/** A tight grid of cards around the view centre */
const crowded: Card[] = Array.from({ length: 9 }, (_, i) => ({
  id: `old-${i}`, title: `Old ${i}`, markdown_content: '',
  canvas_x: (i % 3) * 250, canvas_y: Math.floor(i / 3) * 180,
}))

const CALLS: Array<[string, Record<string, unknown>]> = [
  ['create_nodes_batch', { nodes: [{ title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'D' }] }],
  ['generate_sequence', { count: 6, title_pattern: 'Item {n}' }],
  ['research_topic', { topic: 'soil', target_count: 3 }],
]

describe('a batch of cards the agent creates', () => {
  beforeEach(() => registerCoreTools())

  it.each(CALLS)('%s puts none on an existing card or on each other', async (name, args) => {
    const { ctx, created } = contextOn(crowded)

    await toolRegistry.execute(name, args, ctx)

    expect(created.length).toBeGreaterThan(0)
    const rects = created.map(c => cardRect(c))
    for (const [i, rect] of rects.entries()) {
      for (const old of crowded) expect(overlaps(rect, cardRect(old))).toBe(false)
      for (const other of rects.slice(i + 1)) expect(overlaps(rect, other)).toBe(false)
    }
  })
})
