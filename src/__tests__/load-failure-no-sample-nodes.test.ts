/**
 * A failed load in the desktop app shows no invented nodes
 * (PRODUCT_DESIGN.md > A write the backend refused).
 *
 * When loading failed, the store replaced the canvas with sample nodes in
 * every build. In the desktop app those could be edited and linked, and each
 * such write went to the backend for ids it does not have. Only the browser
 * build, which has no backend, uses sample data.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useNodesStore } from '../stores/nodes'
import { createMockNodes } from '../lib/mockData'

const { tauri } = vi.hoisted(() => ({ tauri: { present: true } }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: vi.fn(async () => {
    throw new Error('database is locked')
  }),
  isTauri: () => tauri.present,
}))

describe('a load that failed', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('shows no nodes and keeps the error in the desktop app', async () => {
    tauri.present = true
    const store = useNodesStore()

    await store.initialize()

    expect(store.nodes).toEqual([])
    expect(store.error).toContain('database is locked')
  })

  it('shows the sample nodes in the browser build', async () => {
    tauri.present = false
    const store = useNodesStore()

    await store.initialize()

    expect(store.nodes.map(n => n.id)).toEqual(createMockNodes().map(n => n.id))
  })
})
