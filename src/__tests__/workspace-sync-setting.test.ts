/**
 * A save knows whether the open workspace syncs its vault
 * (PRODUCT_DESIGN.md > A save that does not reach the vault).
 *
 * The workspace list was read once at startup, and turning sync on or off in
 * the editor, or by an import, wrote only to the backend. Saves kept deciding
 * from the stale value: with sync turned off, every save of a note with a
 * file warned "Saved to Nodus only"; with sync turned on, a failed file write
 * went unreported.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: invokeMock,
  setWorkspaceSync: (id: string, syncEnabled: boolean) => invokeMock('set_workspace_sync', { id, syncEnabled }),
  setWorkspaceVaultPath: (id: string, vaultPath: string | null) => invokeMock('set_workspace_vault_path', { id, vaultPath }),
}))

describe('the vault settings of a workspace', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    invokeMock.mockReset().mockResolvedValue(undefined)
  })

  it('are stored and kept in step in the workspace list', async () => {
    const { useWorkspaceStore } = await import('../stores/workspaces')
    const workspaces = useWorkspaceStore()
    workspaces.workspaces = [{ id: 'w1', name: 'One', vault_path: '/old', sync_enabled: true }] as never
    workspaces.currentWorkspaceId = 'w1'

    await workspaces.setVaultSettings('w1', { vault_path: '/vault', sync_enabled: false })

    expect(invokeMock).toHaveBeenCalledWith('set_workspace_vault_path', { id: 'w1', vaultPath: '/vault' })
    expect(invokeMock).toHaveBeenCalledWith('set_workspace_sync', { id: 'w1', syncEnabled: false })
    expect(workspaces.currentWorkspace).toMatchObject({ vault_path: '/vault', sync_enabled: false })
  })

  it('are changed through the workspace store alone', () => {
    // Writing them anywhere else leaves the list behind
    for (const file of ['src/App.vue', 'src/composables/useImport.ts']) {
      const source = readFileSync(resolve(process.cwd(), file), 'utf8')
      expect(source, file).not.toMatch(/setWorkspaceSync|setWorkspaceVaultPath/)
    }
  })
})
