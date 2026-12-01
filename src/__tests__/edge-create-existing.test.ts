/**
 * Asking for a link that is stored but not in the canvas's list shows that
 * link instead of failing (PRODUCT_DESIGN.md > Creating a link that already
 * exists).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setActivePinia, createPinia } from 'pinia'
import type { Edge } from '../types'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('../lib/tauri', () => ({ invoke, isTauri: () => true }))

import { useEdgesStore } from '../stores/edges'

const stored: Edge = {
  id: 'stored1',
  source_node_id: 'a',
  target_node_id: 'b',
  label: 'kept',
  link_type: 'related',
  weight: 1,
  color: null,
  storyline_id: null,
  created_at: 1,
  directed: true,
}

beforeEach(() => {
  setActivePinia(createPinia())
  invoke.mockReset()
})

describe('creating a link the backend already holds', () => {
  it('adds the stored edge the backend returns to the list', async () => {
    invoke.mockResolvedValue(stored)
    const store = useEdgesStore()
    const edge = await store.createEdge({ source_node_id: 'a', target_node_id: 'b' })
    expect(edge).toEqual(stored)
    expect(store.edges).toEqual([stored])
  })

  it('does not list an edge twice when the backend returns one already listed', async () => {
    const store = useEdgesStore()
    store.edges = [stored]
    // The list check looks for this exact request and misses; the backend
    // answers with an edge the list already holds
    invoke.mockResolvedValue(stored)
    await store.createEdge({ source_node_id: 'a', target_node_id: 'b', link_type: 'cites' })
    expect(store.edges).toEqual([stored])
  })

  it('is served by the backend command that returns the stored edge', () => {
    const command = readFileSync(resolve(__dirname, '../../src-tauri/src/commands/edges.rs'), 'utf8')
    const create = command.slice(command.indexOf('pub async fn create_edge'), command.indexOf('pub async fn update_edge_directed'))
    expect(create).toMatch(/edges::create_or_get\(/)
  })
})
