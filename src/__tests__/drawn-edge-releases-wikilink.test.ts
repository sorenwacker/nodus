/**
 * Deleting a drawn edge gives the wikilink it held back its edge, and undoing
 * the deletion holds it back again
 * (PRODUCT_DESIGN.md > Deleting an edge that held back a wikilink).
 *
 * The backend makes both changes; the canvas has to show them without a
 * reload, or the restored link stays invisible until the workspace is opened
 * again.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useEdgesStore } from '../stores/edges'
import type { Edge } from '../types'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
}))

function edge(id: string, linkType: string, source = 'a', target = 'b'): Edge {
  return {
    id,
    source_node_id: source,
    target_node_id: target,
    label: null,
    link_type: linkType,
    weight: 1,
    color: null,
    storyline_id: null,
    created_at: 0,
    directed: true,
  } as Edge
}

describe('a drawn edge over a wikilink', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    invokeMock.mockReset()
  })

  it('shows the wikilink edge its deletion brings back', async () => {
    const store = useEdgesStore()
    store.edges.push(edge('drawn', 'related'), edge('other', 'related', 'c', 'd'))
    invokeMock.mockResolvedValue([edge('wl', 'wikilink')])

    await store.deleteEdge('drawn')

    expect(store.edges.map(e => e.id).sort()).toEqual(['other', 'wl'])
  })

  it('replaces wikilink edges between the pair the backend merged', async () => {
    const store = useEdgesStore()
    store.edges.push(edge('drawn', 'related'), edge('old', 'wikilink', 'b', 'a'))
    invokeMock.mockResolvedValue([{ ...edge('merged', 'wikilink'), directed: false }])

    await store.deleteEdge('drawn')

    expect(store.edges.map(e => e.id)).toEqual(['merged'])
  })

  it('removes the wikilink edge again when the deletion is undone', async () => {
    const store = useEdgesStore()
    store.edges.push(edge('wl', 'wikilink'), edge('other', 'wikilink', 'c', 'd'))
    invokeMock.mockResolvedValue(['wl'])

    await store.restoreEdge(edge('drawn', 'related'))

    expect(store.edges.map(e => e.id).sort()).toEqual(['drawn', 'other'])
  })
})
