/**
 * The app's MCP adapter keeps each connection inside one workspace
 * (PRODUCT_DESIGN.md > Workspace scoping for MCP connections).
 *
 * Tested through the real adapter, not a fake store: the fakes returned every
 * workspace's storylines, which the app's storyline store never holds, so a
 * scoped connection's empty storyline list went unnoticed.
 */
import { describe, it, expect, vi } from 'vitest'
import { appMcpStore, type AppMcpStoreDeps } from '../mcp/appStore'
import { createMcpMessageHandler } from '../mcp/messageHandler'

const node = (id: string, title: string, workspace_id: string | null) => ({
  id, title, workspace_id, node_type: 'note', markdown_content: '', canvas_x: 0, canvas_y: 0,
  width: 200, height: 120, tags: null, deleted_at: null, created_at: 0, updated_at: 0,
})
const storyline = (id: string, title: string, workspace_id: string | null) => ({ id, title, workspace_id, description: null, color: null })

function setup() {
  const nodes = [node('c1', 'Open one', null), node('r1', 'Research one', 'ws-research')]
  const storylines = [storyline('s-open', 'Open storyline', null), storyline('s-research', 'Research storyline', 'ws-research')]
  const addNodeToStoryline = vi.fn(async () => {})
  const invoke = vi.fn(async (command: string, args?: Record<string, unknown>) => {
    if (command === 'get_storylines') return storylines.filter(s => s.workspace_id === (args?.workspaceId ?? null))
    if (command === 'get_edges') return []
    return undefined
  })
  // The app's stores hold the open workspace's storylines and edges, and
  // every workspace's nodes
  const deps = {
    store: {
      nodes,
      graphNodes: nodes.filter(n => n.workspace_id === null),
      graphEdges: [],
      getNode: (id: string) => nodes.find(n => n.id === id),
      currentWorkspaceId: null,
      workspaces: [{ id: 'ws-research', name: 'Research' }],
    },
    edgesStore: { edges: [] },
    storylinesStore: {
      storylines: storylines.filter(s => s.workspace_id === null),
      filteredStorylines: storylines.filter(s => s.workspace_id === null),
      addNodeToStoryline,
    },
    invoke,
  } as unknown as AppMcpStoreDeps
  const handler = createMcpMessageHandler(appMcpStore(deps))
  const call = (method: string, params: Record<string, unknown>, connection: string) =>
    handler.handleRequest({ jsonrpc: '2.0', id: 1, method, params }, connection)
  return { call, addNodeToStoryline }
}

describe('the app MCP adapter', () => {
  it('does not reach another workspace on an unscoped connection', async () => {
    const { call } = setup()
    expect((await call('get_node', { id: 'c1' }, 'plain')).error).toBeUndefined()
    expect((await call('get_node', { id: 'r1' }, 'plain')).error?.message).toContain('Node not found')
  })

  it('lists the storylines of a scoped workspace that is not open', async () => {
    const { call } = setup()
    await call('set_workspace', { workspace: 'Research' }, 'scoped')
    const res = await call('list_storylines', {}, 'scoped')
    expect((res.result as Array<{ title: string }>).map(s => s.title)).toEqual(['Research storyline'])
  })

  it('refuses to change the nodes of a storyline in a workspace that is not open', async () => {
    const { call, addNodeToStoryline } = setup()
    await call('set_workspace', { workspace: 'Research' }, 'scoped')
    const res = await call('add_node_to_storyline', { storyline_id: 's-research', node_id: 'r1' }, 'scoped')
    expect(res.error?.message).toContain('open in the app')
    expect(addNodeToStoryline).not.toHaveBeenCalled()
  })

  it('changes the nodes of a storyline in the open workspace', async () => {
    const { call, addNodeToStoryline } = setup()
    await call('set_workspace', { workspace: 'Default' }, 'scoped')
    const res = await call('add_node_to_storyline', { storyline_id: 's-open', node_id: 'c1' }, 'scoped')
    expect(res.error).toBeUndefined()
    expect(addNodeToStoryline).toHaveBeenCalledWith('s-open', 'c1', undefined)
  })
})
