import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMcpMessageHandler, type McpStoreInterface } from '../mcp/messageHandler'
import type { Node, Edge } from '../types'

function makeNode(id: string, title: string, workspaceId: string | null): Node {
  return {
    id,
    title,
    file_path: null,
    markdown_content: null,
    node_type: 'note',
    canvas_x: 0,
    canvas_y: 0,
    width: 200,
    height: 120,
    z_index: 0,
    color_theme: null,
    is_collapsed: false,
    tags: null,
    workspace_id: workspaceId,
    checksum: null,
    created_at: 0,
    updated_at: 0,
    deleted_at: null,
  }
}

const researchEdge: Edge = {
  id: 'e-research',
  source_node_id: 'r1',
  target_node_id: 'r2',
  label: null,
  link_type: 'related',
  weight: 1,
  color: null,
  storyline_id: null,
  created_at: 0,
  directed: true,
}

function makeFakeStore() {
  const allNodes = [
    makeNode('c1', 'Current one', null),
    makeNode('r1', 'Research one', 'ws-research'),
    makeNode('r2', 'Research two', 'ws-research'),
  ]
  const createNode = vi.fn(async (data: { title: string; workspace_id?: string }) =>
    makeNode('new', data.title, data.workspace_id ?? null)
  )
  const loadWorkspaceEdges = vi.fn(async (workspaceId: string | null) =>
    workspaceId === 'ws-research'
      ? [researchEdge]
      : [{ ...researchEdge, id: 'e-open', source_node_id: 'c1', target_node_id: 'c1' }]
  )
  const allStorylines = [
    { id: 's-open', title: 'Open storyline', workspace_id: null },
    { id: 's-research', title: 'Research storyline', workspace_id: 'ws-research' },
  ]
  const createStoryline = vi.fn(async (title: string) => ({ id: 'new-storyline', title }))

  const store = {
    // Unscoped view follows the open (default) workspace
    getFilteredNodes: () => allNodes.filter(n => n.workspace_id === null),
    getFilteredEdges: () => [] as Edge[],
    getNode: (id: string) => allNodes.find(n => n.id === id),
    getAllNodes: () => allNodes,
    loadWorkspaceStorylines: async (workspaceId: string | null) =>
      allStorylines.filter(s => s.workspace_id === workspaceId),
    // The app's own views, which follow the workspace the user has open
    getFilteredStorylines: () => allStorylines.filter(s => s.workspace_id === null),
    getStoryline: (id: string) =>
      allStorylines.filter(s => s.workspace_id === null).find(s => s.id === id),
    createStoryline,
    getWorkspaces: () => [
      { id: 'default', name: 'Default', current: true },
      { id: 'ws-research', name: 'Research', current: false },
    ],
    loadWorkspaceEdges,
    createEdgeRaw: vi.fn(async () => ({ ...researchEdge, id: 'raw' })),
    deleteEdgeRaw: vi.fn(async () => undefined),
    createEdge: vi.fn(async () => ({ ...researchEdge, id: 'live' })),
    deleteEdge: vi.fn(async () => undefined),
    createNode,
  } as unknown as McpStoreInterface
  return { store, createNode, loadWorkspaceEdges, createStoryline }
}

describe('MCP workspace scoping', () => {
  let store: McpStoreInterface
  let createNode: ReturnType<typeof vi.fn>
  let createStoryline: ReturnType<typeof vi.fn>
  let handler: ReturnType<typeof createMcpMessageHandler>

  beforeEach(() => {
    const fake = makeFakeStore()
    store = fake.store
    createNode = fake.createNode
    createStoryline = fake.createStoryline
    handler = createMcpMessageHandler(store)
  })

  function request(method: string, params: Record<string, unknown> = {}, id = 1) {
    return { jsonrpc: '2.0' as const, id, method, params }
  }

  it('lists workspaces with the current one marked', async () => {
    const res = await handler.handleRequest(request('list_workspaces'), 'conn-a')
    expect(res.result).toEqual([
      { id: 'default', name: 'Default', current: true },
      { id: 'ws-research', name: 'Research', current: false },
    ])
  })

  it('scopes reads to the set workspace, per connection', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'Research' }), 'conn-a')

    const scoped = await handler.handleRequest(request('list_nodes'), 'conn-a')
    const titles = (scoped.result as Array<{ title: string }>).map(n => n.title)
    expect(titles).toEqual(['Research one', 'Research two'])

    // A different connection still follows the open workspace
    const unscoped = await handler.handleRequest(request('list_nodes'), 'conn-b')
    expect((unscoped.result as Array<{ title: string }>).map(n => n.title)).toEqual([
      'Current one',
    ])
  })

  it('creates nodes in the scoped workspace', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'ws-research' }), 'conn-a')
    await handler.handleRequest(
      request('create_node', { title: 'Agent note', x: 0, y: 0 }),
      'conn-a'
    )
    expect(createNode).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Agent note', workspace_id: 'ws-research' })
    )
  })

  it('serves the scoped workspace edges', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'Research' }), 'conn-a')
    const res = await handler.handleRequest(request('get_edges'), 'conn-a')
    expect((res.result as Edge[]).map(e => e.id)).toEqual(['e-research'])
  })

  it('writes edges of the open workspace through the live store', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'Default' }), 'conn-a')
    await handler.handleRequest(
      request('create_edge', { source_node_id: 'c1', target_node_id: 'c1' }),
      'conn-a'
    )
    await handler.handleRequest(request('delete_edge', { id: 'e-open' }), 'conn-a')

    expect(store.createEdge).toHaveBeenCalled()
    expect(store.deleteEdge).toHaveBeenCalledWith('e-open')
    expect(store.createEdgeRaw).not.toHaveBeenCalled()
    expect(store.deleteEdgeRaw).not.toHaveBeenCalled()
  })

  it('writes edges of a workspace that is not open to the database only', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'Research' }), 'conn-a')
    await handler.handleRequest(
      request('create_edge', { source_node_id: 'r1', target_node_id: 'r2' }),
      'conn-a'
    )
    await handler.handleRequest(request('delete_edge', { id: 'e-research' }), 'conn-a')

    expect(store.createEdgeRaw).toHaveBeenCalled()
    expect(store.deleteEdgeRaw).toHaveBeenCalledWith('e-research')
    expect(store.createEdge).not.toHaveBeenCalled()
    expect(store.deleteEdge).not.toHaveBeenCalled()
  })

  it('lists the scoped workspace storylines, not the open one', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'Research' }), 'conn-a')

    const res = await handler.handleRequest(request('list_storylines'), 'conn-a')
    const titles = (res.result as Array<{ title: string }>).map(s => s.title)

    expect(titles).toEqual(['Research storyline'])
  })

  it('creates storylines in the scoped workspace', async () => {
    await handler.handleRequest(request('set_workspace', { workspace: 'Research' }), 'conn-a')
    await handler.handleRequest(
      request('create_storyline', { title: 'Agent storyline' }),
      'conn-a'
    )

    expect(createStoryline).toHaveBeenCalledWith(
      'Agent storyline',
      undefined,
      undefined,
      'ws-research'
    )
  })

  it('rejects unknown workspaces and reports scope via get_workspace', async () => {
    const bad = await handler.handleRequest(
      request('set_workspace', { workspace: 'nope' }),
      'conn-a'
    )
    expect(bad.error).toBeDefined()

    await handler.handleRequest(request('set_workspace', { workspace: 'Research' }), 'conn-a')
    const info = await handler.handleRequest(request('get_workspace'), 'conn-a')
    expect(info.result).toEqual({ scoped: true, workspace: 'Research' })

    handler.handleConnectionClosed('conn-a')
    const after = await handler.handleRequest(request('get_workspace'), 'conn-a')
    expect(after.result).toEqual({ scoped: false, workspace: 'Default' })
  })
})
