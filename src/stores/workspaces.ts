/**
 * Workspace store
 * Manages workspace CRUD operations, switching, and recovery
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { invoke, setWorkspaceSync, setWorkspaceVaultPath } from '../lib/tauri'
import { workspaceStorage } from '../lib/storage'
import { notifications$ } from '../composables/useNotifications'
import { storeLogger } from '../lib/logger'
import { cleanWorkspaceName } from '../lib/workspaceName'
import type { Workspace } from '../types'

/**
 * Clean a workspace name, falling back to a placeholder when nothing is left
 */
function sanitizeWorkspaceName(name: string): string {
  return cleanWorkspaceName(name) || 'Untitled Workspace'
}

interface DbWorkspace {
  id: string
  name: string
  color: string | null
  vault_path: string | null
  sync_enabled: boolean
  created_at: number
  updated_at: number
}

// Extended workspace type for internal use with vault_path
interface InternalWorkspace extends Workspace {
  vault_path?: string | null
  /**
   * Whether this workspace writes its nodes back to files in its vault. Read
   * from the database and dropped in the mapping below, so nothing in the
   * frontend could tell a workspace that syncs from one that does not
   * (PRODUCT_DESIGN.md > A save that does not reach the vault).
   */
  sync_enabled?: boolean
}

/**
 * A workspace as the frontend holds it, from its database record. Loading and
 * recovering both use this, so neither can drop the vault settings the other
 * keeps (PRODUCT_DESIGN.md > Workspace settings).
 */
function toWorkspace(w: DbWorkspace): InternalWorkspace {
  return {
    id: w.id,
    name: w.name,
    created_at: w.created_at,
    vault_path: w.vault_path,
    sync_enabled: w.sync_enabled,
  }
}

export const useWorkspaceStore = defineStore('workspaces', () => {
  // Initialize from localStorage for quick startup, but database is source of truth
  const workspaces = ref<InternalWorkspace[]>(workspaceStorage.getAll())
  const currentWorkspaceId = ref<string | null>(workspaceStorage.getCurrent())
  const loading = ref(false)
  const error = ref<string | null>(null)

  // Get current workspace object
  const currentWorkspace = computed(() =>
    workspaces.value.find((w) => w.id === currentWorkspaceId.value)
  )

  // Get current workspace vault path
  const currentVaultPath = computed(() => currentWorkspace.value?.vault_path ?? null)

  // Persist workspaces to localStorage (cache for quick startup)
  function saveWorkspacesToStorage() {
    workspaceStorage.setAll(workspaces.value)
    workspaceStorage.setCurrent(currentWorkspaceId.value)
  }

  // Load workspaces from database (database is source of truth)
  async function loadWorkspacesFromDatabase() {
    const dbWorkspaces = await invoke<DbWorkspace[]>('get_workspaces')
    storeLogger.debug(`[Workspace] DB workspaces: ${JSON.stringify(dbWorkspaces.map(w => ({ id: w.id, name: w.name })))}`)

    // Convert database workspaces to frontend format (including vault_path for sync)
    const loadedWorkspaces = dbWorkspaces.map(toWorkspace)

    // Update local state from database
    workspaces.value = loadedWorkspaces

    // Cache to localStorage for quick startup next time
    saveWorkspacesToStorage()
  }

  async function initialize() {
    loading.value = true
    error.value = null
    try {
      storeLogger.debug('[Workspace] Starting initialization...')
      storeLogger.debug(`[Workspace] localStorage cache: ${JSON.stringify(workspaces.value.map(w => ({ id: w.id, name: w.name })))}`)
      storeLogger.debug(`[Workspace] localStorage currentWorkspaceId: ${currentWorkspaceId.value}`)

      // Load workspaces from database (source of truth)
      await loadWorkspacesFromDatabase()

      storeLogger.debug(`[Workspace] After load, workspaces: ${JSON.stringify(workspaces.value.map(w => ({ id: w.id, name: w.name })))}`)

      // Validate currentWorkspaceId exists in workspaces list
      const storedId = currentWorkspaceId.value
      if (storedId && !workspaces.value.some((w) => w.id === storedId)) {
        // Stored workspace ID is invalid - fallback to null (default workspace)
        // This ensures nodes without workspace_id are displayed
        currentWorkspaceId.value = null
        workspaceStorage.setCurrent(null)
        storeLogger.warn(
          `Invalid workspace ID "${storedId}" in storage, falling back to default workspace`
        )
      }

      storeLogger.debug(`[Workspace] Final currentWorkspaceId: ${currentWorkspaceId.value}`)
    } catch (e) {
      error.value = String(e)
      storeLogger.error('Failed to load workspaces:', e)
    } finally {
      loading.value = false
    }
  }

  async function createWorkspace(name: string): Promise<Workspace> {
    const sanitizedName = sanitizeWorkspaceName(name)
    const workspace: Workspace = {
      id: crypto.randomUUID(),
      name: sanitizedName,
      created_at: Date.now(),
    }

    // Create workspace in database first (for foreign key constraints)
    await invoke('create_workspace', {
      input: {
        id: workspace.id,
        name: workspace.name,
        color: null,
      },
    })

    workspaces.value.push(workspace)
    saveWorkspacesToStorage()
    return workspace
  }

  function switchWorkspace(workspaceId: string | null) {
    currentWorkspaceId.value = workspaceId
    saveWorkspacesToStorage()
  }

  /**
   * Store a workspace's vault folder and sync switch, and keep this list in
   * step: a save decides from it whether a file write was expected
   * (PRODUCT_DESIGN.md > A save that does not reach the vault).
   */
  async function setVaultSettings(
    id: string,
    settings: { vault_path?: string | null; sync_enabled?: boolean }
  ): Promise<void> {
    if (settings.vault_path !== undefined) await setWorkspaceVaultPath(id, settings.vault_path)
    if (settings.sync_enabled !== undefined) await setWorkspaceSync(id, settings.sync_enabled)
    const workspace = workspaces.value.find(w => w.id === id)
    if (workspace) Object.assign(workspace, settings)
  }

  /**
   * Delete a workspace, and optionally its nodes' files.
   *
   * @returns The files that could not be deleted and remain on disk
   *   (PRODUCT_DESIGN.md > Workspace settings)
   */
  async function deleteWorkspace(id: string, deleteFiles?: boolean): Promise<string[]> {
    let remaining: string[]
    // Removed here only once the backend has deleted it: a workspace kept in
    // the database came back as an orphan while the user was told it was
    // gone (PRODUCT_DESIGN.md > A write the backend refused)
    try {
      remaining = (await invoke<string[]>('delete_workspace', { id, deleteFiles: deleteFiles ?? false })) ?? []
    } catch (e) {
      storeLogger.error('Failed to delete workspace from database:', e)
      notifications$.error('Could not delete the workspace', String(e))
      throw e
    }

    // Remove from local state
    workspaces.value = workspaces.value.filter((w) => w.id !== id)
    if (currentWorkspaceId.value === id) {
      currentWorkspaceId.value = null
    }
    saveWorkspacesToStorage()
    return remaining
  }

  async function renameWorkspace(id: string, newName: string) {
    const workspace = workspaces.value.find((w) => w.id === id)
    if (workspace) {
      const previousName = workspace.name
      const sanitizedName = sanitizeWorkspaceName(newName)
      workspace.name = sanitizedName
      saveWorkspacesToStorage()
      // Persist to database
      try {
        await invoke('rename_workspace', { id, newName: sanitizedName })
      } catch (e) {
        storeLogger.error('[Workspaces] Failed to persist workspace rename:', e)
        // A refused rename keeps the old name (PRODUCT_DESIGN.md > Workspace settings)
        workspace.name = previousName
        saveWorkspacesToStorage()
        notifications$.error(`Could not rename "${previousName}"`, String(e))
        throw e
      }
    }
  }

  /**
   * Recover a workspace that was deleted from localStorage but still exists in DB.
   * Useful when workspace was accidentally deleted but nodes still reference it.
   */
  async function recoverWorkspace(id: string): Promise<Workspace | null> {
    // Check if already in local list
    if (workspaces.value.some((w) => w.id === id)) {
      storeLogger.debug('[Store] Workspace already exists locally:', id)
      return workspaces.value.find((w) => w.id === id) || null
    }

    // Fetch from database
    const dbWorkspaces = await invoke<DbWorkspace[]>('get_workspaces')
    const dbWorkspace = dbWorkspaces.find((w) => w.id === id)

    if (!dbWorkspace) {
      storeLogger.debug('[Store] Workspace not found in database:', id)
      return null
    }

    // Add to local list, with the vault settings the database holds
    const workspace = toWorkspace(dbWorkspace)

    workspaces.value.push(workspace)
    saveWorkspacesToStorage()
    storeLogger.debug('[Store] Recovered workspace:', workspace.name)

    return workspace
  }

  /**
   * Find orphaned workspace IDs (nodes reference workspaces not in local list)
   * Requires node list from nodes store
   */
  function getOrphanedWorkspaceIds(nodes: { workspace_id: string | null }[]): string[] {
    const localIds = new Set(workspaces.value.map((w) => w.id))
    const referencedIds = new Set<string>()

    for (const node of nodes) {
      if (node.workspace_id && !localIds.has(node.workspace_id)) {
        referencedIds.add(node.workspace_id)
      }
    }

    return Array.from(referencedIds)
  }

  return {
    // State
    workspaces,
    currentWorkspaceId,
    currentWorkspace,
    currentVaultPath,
    loading,
    error,

    // Methods
    initialize,
    createWorkspace,
    switchWorkspace,
    deleteWorkspace,
    renameWorkspace,
    setVaultSettings,
    recoverWorkspace,
    getOrphanedWorkspaceIds,
    saveWorkspacesToStorage,
    loadWorkspacesFromDatabase,
  }
})

export type { Workspace }
