/**
 * Deleting a workspace with its files reports the files that remain
 * (PRODUCT_DESIGN.md > Workspace settings).
 *
 * A file the backend could not delete reached only its log, and the user was
 * told the workspace and its files were gone.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setActivePinia, createPinia } from 'pinia'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }))

describe('deleting a workspace with its files', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    invoke.mockReset()
  })

  it('returns the files the backend could not delete', async () => {
    invoke.mockImplementation(async (command: string) => (command === 'delete_workspace' ? ['/vault/stuck.md'] : undefined))
    const { useWorkspaceStore } = await import('../stores/workspaces')
    const remaining = await useWorkspaceStore().deleteWorkspace('w1', true)
    expect(remaining).toEqual(['/vault/stuck.md'])
  })

  // PRODUCT_DESIGN.md > A write the backend refused
  it('keeps a workspace the backend refused to delete, and says so', async () => {
    invoke.mockImplementation(async (command: string) => {
      if (command === 'delete_workspace') throw new Error('database is locked')
    })
    const { useWorkspaceStore } = await import('../stores/workspaces')
    const { notifications$ } = await import('../composables/useNotifications')
    const notify = vi.spyOn(notifications$, 'error')
    const workspaces = useWorkspaceStore()
    workspaces.workspaces = [{ id: 'w1', name: 'One', created_at: 0, updated_at: 0 }] as never
    workspaces.currentWorkspaceId = 'w1'

    await expect(workspaces.deleteWorkspace('w1', false)).rejects.toThrow('database is locked')

    expect(workspaces.workspaces.map(w => w.id)).toEqual(['w1'])
    expect(workspaces.currentWorkspaceId).toBe('w1')
    expect(notify).toHaveBeenCalled()
    notify.mockRestore()
  })

  it('keeps the dialog open when the delete was refused', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/App.vue'), 'utf8')
    const start = source.indexOf('async function confirmDeleteWorkspace')
    const body = source.slice(start, source.indexOf('\n}\n', start))
    const deleting = body.indexOf('store.deleteWorkspace(')
    expect(body.slice(deleting, body.indexOf('showDeleteWorkspaceDialog.value = false'))).toMatch(/return/)
  })

  it('tells the user how many files remain', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/App.vue'), 'utf8')
    const start = source.indexOf('async function confirmDeleteWorkspace')
    const body = source.slice(start, source.indexOf('\n}\n', start))
    expect(body).toContain("t('toasts.workspaceFilesRemain'")
  })
})
