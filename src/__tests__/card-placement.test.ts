/**
 * A new card without a position never lands on another card, and one created
 * for something it links to lands beside that card
 * (PRODUCT_DESIGN.md > Placing a new card).
 *
 * An MCP create_node without coordinates put every card at (100, 100), one on
 * top of the other, and the agent placed new cards in a fixed grid at the
 * centre of the view whatever was already there.
 */
import { describe, it, expect, vi } from 'vitest'
import { placeCard, type Rect } from '../lib/cardPlacement'
import { handleCreateNode } from '../mcp/handlers/nodeHandlers'
import { toolRegistry, type ToolContext } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import type { Node } from '../types'

const SIZE = { width: 200, height: 120 }
const MARGIN = 24

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width + MARGIN &&
    a.x + a.width + MARGIN > b.x &&
    a.y < b.y + b.height + MARGIN &&
    a.y + a.height + MARGIN > b.y
  )
}

const card = (x: number, y: number): Rect => ({ x, y, ...SIZE })

describe('a card placed beside another', () => {
  const anchor = card(0, 0)

  it('goes to its right, 96 px from its edge, when that is free', () => {
    expect(placeCard({ anchor, size: SIZE, others: [anchor] })).toEqual({ x: 296, y: 0 })
  })

  it('goes below when the right is taken', () => {
    const others = [anchor, card(296, 0)]
    expect(placeCard({ anchor, size: SIZE, others })).toEqual({ x: 0, y: 216 })
  })

  it('goes left, then above, when right and below are taken', () => {
    expect(placeCard({ anchor, size: SIZE, others: [anchor, card(296, 0), card(0, 216)] })).toEqual({ x: -296, y: 0 })
    expect(
      placeCard({ anchor, size: SIZE, others: [anchor, card(296, 0), card(0, 216), card(-296, 0)] })
    ).toEqual({ x: 0, y: -216 })
  })

  it('moves further out when all four sides are taken, and still overlaps nothing', () => {
    const others = [anchor, card(296, 0), card(0, 216), card(-296, 0), card(0, -216)]
    const placed = placeCard({ anchor, size: SIZE, others })
    expect(others.some(o => overlaps({ ...placed, ...SIZE }, o))).toBe(false)
    expect(placed).toEqual({ x: 592, y: 0 })
  })
})

describe('a card placed at a point', () => {
  it('takes the point itself when it is free', () => {
    expect(placeCard({ anchor: { x: 100, y: 100 }, size: SIZE, others: [] })).toEqual({ x: 100, y: 100 })
  })

  it('never lands on another card, however crowded the area', () => {
    const others: Rect[] = []
    for (let i = 0; i < 25; i++) {
      const placed = placeCard({ anchor: { x: 100, y: 100 }, size: SIZE, others })
      expect(others.some(o => overlaps({ ...placed, ...SIZE }, o))).toBe(false)
      others.push({ ...placed, ...SIZE })
    }
  })
})

function fakeStore(nodes: Partial<Node>[]) {
  const all = nodes.map((n, i) => ({ id: `n${i}`, title: `Card ${i}`, width: 200, height: 120, ...n })) as Node[]
  const createNode = vi.fn(async (data: Partial<Node>) => {
    const node = { id: `new${all.length}`, width: 200, height: 120, ...data } as Node
    all.push(node)
    return node
  })
  // The MCP store reads nodes through a getter, the agent's store as a list
  return { all, createNode, store: { getFilteredNodes: () => all, filteredNodes: all, createNode } as never }
}

describe('MCP create_node', () => {
  it('places a card with near beside the card it names', async () => {
    const { store, createNode } = fakeStore([{ id: 'a', canvas_x: 1000, canvas_y: 500 }])
    await handleCreateNode(store, undefined, { title: 'New', near: 'a' })
    expect(createNode.mock.calls[0][0]).toMatchObject({ canvas_x: 1296, canvas_y: 500 })
  })

  it('no longer stacks cards created without a position', async () => {
    const { store, createNode } = fakeStore([])
    await handleCreateNode(store, undefined, { title: 'One' })
    await handleCreateNode(store, undefined, { title: 'Two' })
    const [first, second] = createNode.mock.calls.map(c => c[0])
    expect(first).toMatchObject({ canvas_x: 100, canvas_y: 100 })
    expect(overlaps(card(first.canvas_x!, first.canvas_y!), card(second.canvas_x!, second.canvas_y!))).toBe(false)
  })

  it('uses coordinates given with the call as given', async () => {
    const { store, createNode } = fakeStore([{ id: 'a', canvas_x: 0, canvas_y: 0 }])
    await handleCreateNode(store, undefined, { title: 'New', x: 0, y: 0, near: 'a' })
    expect(createNode.mock.calls[0][0]).toMatchObject({ canvas_x: 0, canvas_y: 0 })
  })

  it('refuses a near that names no card, and names it', async () => {
    const { store, createNode } = fakeStore([])
    await expect(handleCreateNode(store, undefined, { title: 'New', near: 'missing-id' })).rejects.toThrow(/missing-id/)
    expect(createNode).not.toHaveBeenCalled()
  })
})

describe('the agent create_node', () => {
  function agentCtx(nodes: Partial<Node>[]) {
    const fake = fakeStore(nodes)
    const ctx = {
      store: fake.store,
      screenToCanvas: () => ({ x: 400, y: 300 }),
      snapToGrid: (v: number) => v,
      log: () => {},
    } as unknown as ToolContext
    return { ...fake, ctx }
  }

  it('places a card with near beside the card of that title', async () => {
    registerCoreTools()
    const { ctx, createNode } = agentCtx([{ id: 'a', title: 'Anchor', canvas_x: 0, canvas_y: 0 }])
    await toolRegistry.execute('create_node', { title: 'New', near: 'Anchor' }, ctx)
    expect(createNode.mock.calls[0][0]).toMatchObject({ canvas_x: 296, canvas_y: 0 })
  })

  it('places a card without near at a free spot at the centre of the view', async () => {
    registerCoreTools()
    const { ctx, createNode } = agentCtx([{ id: 'a', title: 'Taken', canvas_x: 400, canvas_y: 300 }])
    await toolRegistry.execute('create_node', { title: 'New' }, ctx)
    const placed = createNode.mock.calls[0][0]
    expect(overlaps(card(placed.canvas_x!, placed.canvas_y!), card(400, 300))).toBe(false)
  })

  it('reports a near that names no card, and creates nothing', async () => {
    registerCoreTools()
    const { ctx, createNode } = agentCtx([])
    const result = await toolRegistry.execute('create_node', { title: 'New', near: 'Nowhere' }, ctx)
    expect(String(result)).toContain('Nowhere')
    expect(createNode).not.toHaveBeenCalled()
  })
})
