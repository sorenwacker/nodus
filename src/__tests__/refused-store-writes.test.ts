/**
 * The canvas shows what is stored
 * (PRODUCT_DESIGN.md > A write the backend refused).
 *
 * A create the backend refused pushed a locally generated node or edge, marked
 * as a development fallback, into the desktop app too: it could be linked and
 * edited, then vanished on the next load and took those links with it. A
 * refused single-node delete removed the node from view anyway, so it came
 * back on the next load. The user was told about neither.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useNodesStore } from '../stores/nodes'
import { useEdgesStore } from '../stores/edges'
import { notifications$ } from '../composables/useNotifications'
import type { Node } from '../types'

const localStorageMock = {
  store: {} as Record<string, string>,
  getItem: vi.fn((key: string) => localStorageMock.store[key] || null),
  setItem: vi.fn((key: string, value: string) => {
    localStorageMock.store[key] = value
  }),
  removeItem: vi.fn((key: string) => {
    delete localStorageMock.store[key]
  }),
  clear: vi.fn(() => {
    localStorageMock.store = {}
  }),
}
Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock })

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn().mockResolvedValue(() => {}),
}))

function makeNode(id: string): Node {
  return {
    id,
    title: id,
    file_path: null,
    markdown_content: '',
    node_type: 'note',
    canvas_x: 0,
    canvas_y: 0,
    width: 200,
    height: 120,
    z_index: 0,
    color_theme: null,
    is_collapsed: false,
    tags: null,
    workspace_id: null,
    checksum: null,
    created_at: 0,
    updated_at: 0,
    deleted_at: null,
  } as Node
}

const refused = new Error('UNIQUE constraint failed')

describe('in the desktop app', () => {
  let notifyError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    ;(window as unknown as Record<string, unknown>).__TAURI__ = {}
    setActivePinia(createPinia())
    invokeMock.mockReset()
    invokeMock.mockRejectedValue(refused)
    notifyError = vi.spyOn(notifications$, 'error')
  })

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI__
    notifyError.mockRestore()
  })

  it('adds no node when the backend refuses to create it, and says so', async () => {
    const store = useNodesStore()
    const before = store.nodes.length

    await expect(store.createNode({ title: 'Orphan', canvas_x: 0, canvas_y: 0 })).rejects.toThrow()

    expect(store.nodes.length).toBe(before)
    expect(notifyError).toHaveBeenCalled()
  })

  it('adds no edge when the backend refuses to create it, and says so', async () => {
    const nodes = useNodesStore()
    nodes.nodes.push(makeNode('a'), makeNode('b'))
    expect(nodes.nodes.map(n => n.id), 'precondition: both endpoints exist').toEqual(['a', 'b'])
    const edges = useEdgesStore()
    const before = edges.edges.length

    await expect(edges.createEdge({ source_node_id: 'a', target_node_id: 'b' })).rejects.toThrow(refused.message)

    expect(edges.edges.length).toBe(before)
    expect(notifyError).toHaveBeenCalled()
  })

  it('keeps a node on the canvas when the backend refuses to delete it, and says so', async () => {
    const store = useNodesStore()
    store.nodes.push(makeNode('keep'))
    expect(store.nodes.some(n => n.id === 'keep'), 'precondition: node on the canvas').toBe(true)

    await expect(store.deleteNode('keep')).rejects.toThrow()

    expect(store.nodes.some(n => n.id === 'keep')).toBe(true)
    expect(notifyError).toHaveBeenCalled()
  })
})

describe('a node change the backend refused', () => {
  let notifyError: ReturnType<typeof vi.spyOn>
  type Store = ReturnType<typeof useNodesStore>

  beforeEach(() => {
    ;(window as unknown as Record<string, unknown>).__TAURI__ = {}
    setActivePinia(createPinia())
    invokeMock.mockReset()
    invokeMock.mockRejectedValue(refused)
    notifyError = vi.spyOn(notifications$, 'error')
  })

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI__
    notifyError.mockRestore()
  })

  function storeWithNode() {
    const store = useNodesStore()
    store.nodes.push({ ...makeNode('n1'), canvas_x: 10, canvas_y: 20, width: 200, height: 120 })
    return { store, before: JSON.parse(JSON.stringify(store.nodes[0])) as Node }
  }
  const stable = (node: Node) => ({ ...node, updated_at: 0 })

  // An edit is stored before it is shown, and the caller learns of a refusal
  it.each([
    ['changing its colour', (s: Store) => s.updateNodeColor('n1', '#ff0000')],
    ['changing its tags', (s: Store) => s.updateNodeTags('n1', ['idea'])],
    ['renaming it', (s: Store) => s.updateNodeTitle('n1', 'Renamed')],
    ['pinning it', (s: Store) => s.setNodePinned('n1', true)],
    ['changing its border', (s: Store) => s.setNodeBorderStyle('n1', 'dashed')],
    ['moving it to another workspace', (s: Store) => s.moveNodesToWorkspace(['n1'], 'w2')],
  ])('leaves the node as stored when %s, and says so', async (_what, write) => {
    const { store, before } = storeWithNode()

    await expect(write(store)).rejects.toThrow(refused.message)

    expect(stable(store.nodes[0])).toEqual(stable(before))
    expect(notifyError).toHaveBeenCalled()
  })

  // A move or resize follows the pointer, so it is shown at once and put back
  it.each([
    ['moving it', (s: Store) => s.updateNodePosition('n1', 300, 400)],
    ['resizing it', (s: Store) => s.updateNodeSize('n1', 400, 300)],
  ])('puts the node back when %s, and says so', async (_what, write) => {
    const { store, before } = storeWithNode()

    await write(store)

    expect(stable(store.nodes[0])).toEqual(stable(before))
    expect(notifyError).toHaveBeenCalled()
  })

  it('shows no restored node the backend did not restore, and says so', async () => {
    const store = useNodesStore()

    await expect(store.restoreNode(makeNode('back'))).rejects.toThrow(refused.message)

    expect(store.nodes.some(n => n.id === 'back')).toBe(false)
    expect(notifyError).toHaveBeenCalled()
  })
})

describe('an edge write the backend refused', () => {
  const stored = { id: 'e1', source_node_id: 'a', target_node_id: 'b', label: 'before', link_type: 'related', directed: true, weight: 1, color: null, storyline_id: null, created_at: 0 }
  let notifyError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    setActivePinia(createPinia())
    invokeMock.mockReset()
    invokeMock.mockRejectedValue(refused)
    notifyError = vi.spyOn(notifications$, 'error')
  })

  afterEach(() => notifyError.mockRestore())

  it.each([
    ['deleting it', (edges: ReturnType<typeof useEdgesStore>) => edges.deleteEdge('e1')],
    ['changing its direction', (edges: ReturnType<typeof useEdgesStore>) => edges.updateEdgeDirected('e1', false)],
    ['changing its label', (edges: ReturnType<typeof useEdgesStore>) => edges.updateEdgeLabel('e1', 'after')],
  ])('leaves the edge as stored when %s, and says so', async (_what, write) => {
    const edges = useEdgesStore()
    edges.edges = [{ ...stored }]

    await expect(write(edges)).rejects.toThrow(refused.message)

    expect(edges.edges).toEqual([stored])
    expect(notifyError).toHaveBeenCalled()
  })

  it('shows no restored edge the backend did not restore, and says so', async () => {
    const edges = useEdgesStore()

    await expect(edges.restoreEdge({ ...stored })).rejects.toThrow(refused.message)

    expect(edges.edges).toEqual([])
    expect(notifyError).toHaveBeenCalled()
  })
})

describe('in the browser build, which has no backend', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    invokeMock.mockReset()
    invokeMock.mockRejectedValue(new Error('Mock: No backend'))
  })

  it('still creates nodes locally, so the interface can be developed without the desktop shell', async () => {
    const store = useNodesStore()
    const node = await store.createNode({ title: 'Local', canvas_x: 0, canvas_y: 0 })

    expect(store.nodes.some(n => n.id === node.id)).toBe(true)
  })
})
