/**
 * The agent's auto_layout is one undo step, as move_node and batch_update are
 * (PRODUCT_DESIGN.md > Recording an undo step).
 *
 * It moved each node through the store, which records no undo for a move, so
 * a layout of the whole graph could not be taken back.
 */
import { describe, it, expect, vi } from 'vitest'
import { toolRegistry } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'

function contextWith(service?: { moveNodes: ReturnType<typeof vi.fn> }) {
  const updateNodePosition = vi.fn(async () => {})
  const node = (id: string) => ({ id, title: id, canvas_x: 0, canvas_y: 0, width: 200, height: 120 })
  const ctx = {
    store: { filteredNodes: [node('a'), node('b'), node('c')], filteredEdges: [], updateNodePosition },
    service,
    applyForceLayout: async (nodes: Array<{ id: string }>) => new Map(nodes.map((n, i) => [n.id, { x: i * 10, y: 0 }])),
    log: () => {},
  }
  return { ctx: ctx as never, updateNodePosition }
}

describe('auto_layout', () => {
  it.each(['grid', 'circle', 'force'])('moves every node in one undoable step (%s)', async layout => {
    registerCoreTools()
    const service = { moveNodes: vi.fn(async (_moves: Array<{ id: string }>) => {}) }
    const { ctx, updateNodePosition } = contextWith(service)

    await toolRegistry.execute('auto_layout', { layout }, ctx)

    expect(service.moveNodes).toHaveBeenCalledOnce()
    expect(service.moveNodes.mock.calls[0][0].map((m: { id: string }) => m.id)).toEqual(['a', 'b', 'c'])
    expect(updateNodePosition).not.toHaveBeenCalled()
  })

  it('still moves the nodes where no undo service is supplied', async () => {
    registerCoreTools()
    const { ctx, updateNodePosition } = contextWith()

    await toolRegistry.execute('auto_layout', { layout: 'grid' }, ctx)

    expect(updateNodePosition).toHaveBeenCalledTimes(3)
  })
})
