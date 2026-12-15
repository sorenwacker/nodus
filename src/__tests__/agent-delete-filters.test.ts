/**
 * The agent's bulk delete tools delete only what their filter names
 * (PRODUCT_DESIGN.md > Agent tools that delete in bulk).
 *
 * A missing or empty filter fell back to "all", and the registry turns
 * arguments it cannot parse into none, so a malformed call deleted every node
 * or edge in the workspace. "even" read a title without a number as 0, which is
 * even, and deleted every such node along with the even-numbered ones.
 */
import { describe, it, expect, vi } from 'vitest'
import { toolRegistry, type ToolContext } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import type { Edge, Node } from '../types'

registerCoreTools()

const node = (id: string, title: string): Node =>
  ({ id, title, markdown_content: 'text', canvas_x: 0, canvas_y: 0 }) as unknown as Node

const nodes = [node('i', 'Introduction'), node('m', 'Methods'), node('s1', 'Step 1'), node('s2', 'Step 2'), node('s4', 'Step 4')]
const edges = [
  { id: 'e1', source_node_id: 'i', target_node_id: 'm' },
  { id: 'e2', source_node_id: 's1', target_node_id: 's2' },
] as Edge[]

function run(name: string, args: unknown) {
  const deleteNode = vi.fn(async (_id: string) => {})
  const deleteEdge = vi.fn(async (_id: string) => {})
  const ctx = {
    store: { filteredNodes: nodes, filteredEdges: edges, deleteNode, deleteEdge },
    log: () => {},
  } as unknown as ToolContext
  return toolRegistry.execute(name, args, ctx).then(result => ({
    result,
    deletedNodes: deleteNode.mock.calls.map(([id]) => id),
    deletedEdges: deleteEdge.mock.calls.map(([id]) => id),
  }))
}

describe('bulk delete filters', () => {
  it.each([
    ['an empty filter', { filter: '' }],
    ['a blank filter', { filter: '  ' }],
    ['no filter', {}],
    ['arguments that do not parse', '{"filter": '],
  ])('delete_matching deletes nothing with %s', async (_, args) => {
    const { result, deletedNodes } = await run('delete_matching', args)
    expect(deletedNodes).toEqual([])
    expect(result).toMatch(/filter/i)
  })

  it.each([
    ['an empty filter', { filter: '' }],
    ['no filter', {}],
  ])('delete_edges deletes nothing with %s', async (_, args) => {
    const { result, deletedEdges } = await run('delete_edges', args)
    expect(deletedEdges).toEqual([])
    expect(result).toMatch(/filter/i)
  })

  it('deletes everything when asked for "all" by name', async () => {
    expect((await run('delete_matching', { filter: 'all' })).deletedNodes).toHaveLength(nodes.length)
    expect((await run('delete_edges', { filter: 'all' })).deletedEdges).toEqual(['e1', 'e2'])
  })

  it('"even" deletes the even-numbered nodes and none without a number', async () => {
    expect((await run('delete_matching', { filter: 'even' })).deletedNodes).toEqual(['s2', 's4'])
  })

  it('"odd" deletes the odd-numbered nodes and none without a number', async () => {
    expect((await run('delete_matching', { filter: 'odd' })).deletedNodes).toEqual(['s1'])
  })
})
