/**
 * A note whose file was deleted in the vault is deleted as a delete on the
 * canvas is (PRODUCT_DESIGN.md > A write the backend refused, features.md >
 * Tags).
 *
 * The watcher's path removed the node from view first and asked the backend
 * afterwards without waiting, so a refused delete hid a node that was still
 * stored; and it skipped the tag cleanup, so the note's tag node stayed behind
 * with no note.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const { invokeMock, handlers } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  handlers: [] as Array<(event: unknown) => void>,
}))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: invokeMock,
  listen: vi.fn(async (_name: string, handler: (event: unknown) => void) => {
    handlers.push(handler)
    return () => {}
  }),
  getWorkspace: vi.fn(async () => ({ sync_enabled: true })),
  isTauri: () => true,
}))

const FILE = '/vault/Note.md'
const note = { id: 'n1', title: 'Note', node_type: 'note', file_path: FILE, workspace_id: 'ws1', markdown_content: '#idea' }
const tag = { id: 't1', title: '#idea', node_type: 'tag', file_path: null, workspace_id: 'ws1', markdown_content: '' }

async function openVault(deleteNode: () => Promise<unknown>) {
  invokeMock.mockReset().mockImplementation(async (command: string) => (command === 'delete_node' ? deleteNode() : null))
  const { useNodesStore } = await import('../stores/nodes')
  const { useEdgesStore } = await import('../stores/edges')
  const { useWorkspaceStore } = await import('../stores/workspaces')
  useWorkspaceStore().currentWorkspaceId = 'ws1'
  const store = useNodesStore()
  store.nodes = [{ ...note }, { ...tag }] as never
  useEdgesStore().edges = [{ id: 'e1', source_node_id: 'n1', target_node_id: 't1', link_type: 'tagged' }] as never
  await store.watchVault('/vault')
  for (const handler of handlers) handler({ change_type: 'Deleted', path: FILE })
  await vi.advanceTimersByTimeAsync(2000)
  return store
}

describe('a note deleted in the vault', () => {
  beforeEach(() => {
    handlers.length = 0
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('takes its emptied tag node with it', async () => {
    const store = await openVault(async () => undefined)

    expect(invokeMock).toHaveBeenCalledWith('delete_node', { id: 't1' })
    expect(store.nodes).toEqual([])
  })

  it('stays on the canvas when the backend refuses the delete', async () => {
    const store = await openVault(async () => { throw new Error('database is locked') })

    expect(store.nodes.map(n => n.id)).toContain('n1')
  })
})
