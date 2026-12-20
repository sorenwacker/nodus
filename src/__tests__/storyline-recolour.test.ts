/**
 * Changing a storyline's colour recolours its edges, on every path.
 *
 * Only the storyline panel recoloured the edges, by a second call after the
 * update; the MCP `update_storyline` tool, whose description promises it,
 * changed the storyline record and left the edges in the old colour
 * (PRODUCT_DESIGN.md > Storyline colour).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useStorylinesStore } from '../stores/storylines'
import { handleUpdateStoryline } from '../mcp/handlers/storylineHandlers'
import type { McpStoreInterface } from '../mcp/messageHandler'
import type { Edge, Storyline } from '../types'

const invokeMock = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...a: unknown[]) => invokeMock(...a) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn().mockResolvedValue(() => {}) }))

function edge(id: string, storylineId: string | null, color: string | null): Edge {
  return {
    id,
    source_node_id: `${id}-from`,
    target_node_id: `${id}-to`,
    label: null,
    link_type: 'related',
    weight: 1,
    color,
    storyline_id: storylineId,
    created_at: 0,
    directed: true,
  }
}

const storyline: Storyline = {
  id: 's1',
  title: 'Argument',
  description: null,
  color: '#94a3b8',
  workspace_id: null,
  created_at: 0,
  updated_at: 0,
}

function edgeColourWrites(): Array<{ id: string; color: string | null }> {
  return invokeMock.mock.calls.filter((c) => c[0] === 'update_edge_color').map((c) => c[1])
}

describe('recolouring a storyline', () => {
  let edges: Edge[]

  beforeEach(() => {
    setActivePinia(createPinia())
    invokeMock.mockReset()
    invokeMock.mockResolvedValue(undefined)
    edges = [edge('c1', 's1', '#94a3b8'), edge('c2', 's1', '#94a3b8'), edge('other', 's2', '#00ff00')]
    const store = useStorylinesStore()
    store.storylines = [{ ...storyline }]
    store.setDependencies({
      getCurrentWorkspaceId: () => null,
      getEdges: () => edges,
      getNodes: () => [],
      createEdge: vi.fn() as never,
      deleteEdge: vi.fn() as never,
    })
  })

  it('gives every edge of the storyline the new colour and leaves other edges alone', async () => {
    await useStorylinesStore().updateStoryline('s1', 'Argument', undefined, '#ff0000')

    expect(edgeColourWrites()).toEqual([
      { id: 'c1', color: '#ff0000' },
      { id: 'c2', color: '#ff0000' },
    ])
    expect(edges.map((e) => e.color)).toEqual(['#ff0000', '#ff0000', '#00ff00'])
  })

  it('writes no edge when the colour is unchanged', async () => {
    await useStorylinesStore().updateStoryline('s1', 'Renamed', undefined, '#94a3b8')

    expect(edgeColourWrites()).toEqual([])
  })

  it('recolours the edges when the colour is changed over MCP', async () => {
    const storylines = useStorylinesStore()
    const store = {
      getStoryline: (id: string) => storylines.storylines.find((s) => s.id === id),
      updateStoryline: storylines.updateStoryline,
    } as unknown as McpStoreInterface

    await handleUpdateStoryline(store, { id: 's1', color: '#ff0000' })

    expect(edges.filter((e) => e.storyline_id === 's1').map((e) => e.color)).toEqual(['#ff0000', '#ff0000'])
  })

  it('reports an edge it could not recolour and keeps that edge in its old colour', async () => {
    invokeMock.mockImplementation(async (cmd: string, args: { id?: string }) => {
      if (cmd === 'update_edge_color' && args.id === 'c2') throw new Error('refused')
    })

    await expect(useStorylinesStore().updateStoryline('s1', 'Argument', undefined, '#ff0000')).rejects.toThrow()

    expect(edges.map((e) => e.color)).toEqual(['#ff0000', '#94a3b8', '#00ff00'])
  })
})
