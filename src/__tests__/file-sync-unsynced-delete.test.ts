/**
 * With vault sync off, a deleted file unlinks its note in the database too
 * (PRODUCT_DESIGN.md > File Watcher Logic).
 *
 * The path was cleared in memory only: after a restart the note pointed at
 * the deleted file again, and later writes and watcher events matched a path
 * that no longer existed.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const invoke = vi.fn()
vi.mock('../lib/tauri', () => ({
  invoke: (...args: unknown[]) => invoke(...args),
  listen: vi.fn(async () => () => {}),
  readTextFile: vi.fn(),
  readTextFileWithChecksum: vi.fn(),
  createNodeFromFile: vi.fn(),
  syncNodeWikilinks: vi.fn(async () => 0),
  getWorkspace: vi.fn(async () => ({ sync_enabled: false })),
  isTauri: () => true,
}))

const error = vi.fn()
vi.mock('../composables/useNotifications', () => ({
  notifications$: { info: vi.fn(), error, success: vi.fn(), warning: vi.fn() },
}))

const FILE = '/vault/Note.md'

async function deleteFile() {
  const { useFileSync } = await import('../composables/useFileSync')
  const updateNodeInPlace = vi.fn()
  const sync = useFileSync({
    getNodes: () => [{ id: 'n1', title: 'Note', file_path: FILE, markdown_content: 'text', checksum: 'c' }],
    updateNodeInPlace,
    addNode: vi.fn(),
    removeNode: vi.fn(),
    getCurrentWorkspaceId: () => 'ws1',
    getEditingNodeId: () => null,
  } as never)
  await sync.handleFileChange({ change_type: 'Deleted', path: FILE } as never)
  await vi.advanceTimersByTimeAsync(2000)
  return updateNodeInPlace
}

describe('a file deleted from a vault that is not synced', () => {
  beforeEach(() => {
    invoke.mockReset()
    error.mockReset()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('clears the note\'s file path in the database, then on the canvas', async () => {
    invoke.mockResolvedValue(null)
    const updateNodeInPlace = await deleteFile()

    expect(invoke).toHaveBeenCalledWith('update_node_file_path', { id: 'n1', filePath: null })
    expect(updateNodeInPlace).toHaveBeenCalledWith('n1', expect.objectContaining({ file_path: null }))
  })

  it('keeps the path and says so when the backend refuses', async () => {
    invoke.mockRejectedValue(new Error('database is locked'))
    const updateNodeInPlace = await deleteFile()

    expect(updateNodeInPlace).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalled()
  })
})
