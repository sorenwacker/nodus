/**
 * Resetting the default workspace removes only what the backend deleted
 * (PRODUCT_DESIGN.md > A write the backend refused, > Starter content).
 *
 * Every default-workspace note was cleared from view whether or not its
 * delete succeeded, so a refused one vanished and came back on the next load,
 * and the starter notes were added beside it. The deletes also bypassed the
 * store, so the deleted notes' edges stayed in the edge list.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: invokeMock,
  isTauri: () => true,
}))
const error = vi.fn()
vi.mock('../composables/useNotifications', () => ({
  notifications$: { info: vi.fn(), error, success: vi.fn(), warning: vi.fn() },
}))

describe('resetting the default workspace', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    error.mockReset()
    // "stuck" cannot be deleted, whichever command is asked
    invokeMock.mockReset().mockImplementation(async (command: string, args?: { id?: string; ids?: string[] }) => {
      if (command === 'delete_node') {
        if (args?.id === 'stuck') throw new Error('database is locked')
        return undefined
      }
      if (command === 'delete_nodes') return (args?.ids ?? []).filter(id => id !== 'stuck')
      return null
    })
  })

  it('keeps a note it could not delete, adds no starter notes, and says so', async () => {
    const { useNodesStore } = await import('../stores/nodes')
    const { useEdgesStore } = await import('../stores/edges')
    const store = useNodesStore()
    store.nodes = [
      { id: 'gone', title: 'Gone', workspace_id: null, node_type: 'note' },
      { id: 'stuck', title: 'Stuck', workspace_id: null, node_type: 'note' },
    ] as never
    useEdgesStore().edges = [{ id: 'e1', source_node_id: 'gone', target_node_id: 'stuck', link_type: 'related' }] as never

    await expect(store.resetDefaultWorkspace()).rejects.toThrow()

    expect(store.nodes.map(n => n.id)).toEqual(['stuck'])
    expect(useEdgesStore().edges).toEqual([])
    expect(invokeMock.mock.calls.map(([c]) => c)).not.toContain('create_node')
    expect(error).toHaveBeenCalled()
  })
})
