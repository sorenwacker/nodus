/**
 * Deleting the open workspace closes it as a switch would
 * (PRODUCT_DESIGN.md > Workspace settings).
 *
 * The delete set the open workspace to the default one directly, so nothing
 * a switch does happened: the watcher on the deleted workspace's vault kept
 * running and filed its changes under the default workspace, and the canvas
 * kept the deleted workspace's edges.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: invokeMock,
  isTauri: () => true,
}))

describe('deleting a workspace', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    invokeMock.mockReset().mockImplementation(async (command: string) =>
      command === 'get_nodes' || command === 'get_edges' || command === 'delete_workspace' ? [] : undefined,
    )
  })

  async function openStore(current: string) {
    const { useNodesStore } = await import('../stores/nodes')
    const { useWorkspaceStore } = await import('../stores/workspaces')
    const workspaces = useWorkspaceStore()
    workspaces.workspaces = [
      { id: 'w1', name: 'One', created_at: 0, updated_at: 0 },
      { id: 'w2', name: 'Two', created_at: 0, updated_at: 0 },
    ] as never
    workspaces.currentWorkspaceId = current
    return { store: useNodesStore(), workspaces }
  }

  const commands = () => invokeMock.mock.calls.map(([command, args]) => ({ command, args }))

  it('stops the vault watcher and loads the default workspace when the open one is deleted', async () => {
    const { store, workspaces } = await openStore('w1')

    await store.deleteWorkspace('w1')

    expect(workspaces.currentWorkspaceId).toBeNull()
    const after = commands().slice(commands().findIndex(c => c.command === 'delete_workspace'))
    expect(after.map(c => c.command)).toContain('stop_watching')
    expect(after).toContainEqual({ command: 'get_edges', args: { workspaceId: null } })
  })

  it('leaves the open workspace alone when another one is deleted', async () => {
    const { store, workspaces } = await openStore('w2')

    await store.deleteWorkspace('w1')

    expect(workspaces.currentWorkspaceId).toBe('w2')
    expect(commands().map(c => c.command)).not.toContain('stop_watching')
  })
})
