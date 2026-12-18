/**
 * The canvas hands its composables store arrays as getters, never as the
 * array the store held at setup (PRODUCT_DESIGN.md > Reads that stay live).
 *
 * Entity linking received `store.filteredNodes` by value, so a node created,
 * imported or loaded after the canvas was set up got no entity badges and a
 * deleted one kept its entry. Storylines received the selection and the
 * workspace list the same way. The store replaces these arrays rather than
 * changing them, so a copy is frozen at the moment it was taken.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, computed } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { useNodesStore } from '../stores/nodes'
import { useEdgesStore } from '../stores/edges'
import { useWorkspaceStore } from '../stores/workspaces'
import { useCanvasEntityLinking } from '../canvas/composables/nodes/useCanvasEntityLinking'
import { useStorylines } from '../canvas/composables/util/useStorylines'
import type { Node, Edge, Workspace } from '../types'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn().mockResolvedValue(null) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn().mockResolvedValue(() => {}) }))

const note = (id: string) => ({ id, title: id, node_type: 'note', workspace_id: null }) as Node
const person = { id: 'p', title: 'Ada', node_type: 'person', workspace_id: null } as Node
const mention = (from: string) => ({ id: `m-${from}`, source_node_id: from, target_node_id: 'p', link_type: 'mentions' }) as Edge

beforeEach(() => setActivePinia(createPinia()))

// The composables get the store itself, as the canvas hands it over; each test
// then replaces a store array, as loading, importing and selecting do
describe('entity badges on the canvas', () => {
  it('follow nodes and links added after the canvas was set up', () => {
    const store = useNodesStore()
    store.nodes = [note('a'), person]
    const linking = useCanvasEntityLinking({ store, contextMenu: { affectedNodeIds: computed(() => []), close: () => {} } })
    expect(linking.getLinkedEntities('b')).toEqual([])

    store.nodes = [note('a'), note('b'), person]
    // The nodes store reads its edges from the edges store
    useEdgesStore().edges = [mention('b')]

    expect(linking.getLinkedEntities('b').map(n => n.id)).toEqual(['p'])
  })
})

describe('storyline and workspace actions on the canvas', () => {
  function storylinesOn(store: ReturnType<typeof useNodesStore>, menuNode: string) {
    const toasts: string[] = []
    const actions = useStorylines({
      store,
      contextMenuNodeId: ref(menuNode),
      closeContextMenu: () => {},
      showToast: message => { toasts.push(message) },
    })
    return { actions, toasts }
  }

  it('act on the selection made after the canvas was set up', async () => {
    const store = useNodesStore()
    store.nodes = [note('a'), note('b')]
    const added = vi.spyOn(store, 'addNodeToStoryline').mockResolvedValue()
    const { actions } = storylinesOn(store, 'a')

    store.selectedNodeIds = ['a', 'b']
    await actions.addNodeToStoryline('s1')

    expect(added.mock.calls.map(([, nodeId]) => nodeId)).toEqual(['a', 'b'])
  })

  it('name a workspace loaded after the canvas was set up', async () => {
    const store = useNodesStore()
    vi.spyOn(store, 'moveNodesToWorkspace').mockResolvedValue()
    const { actions, toasts } = storylinesOn(store, 'a')

    // Loading replaces the list, as deleting a workspace does
    useWorkspaceStore().workspaces = [{ id: 'w2', name: 'Fieldwork' } as Workspace]
    await actions.moveNodesToWorkspace('w2')

    expect(toasts).toEqual(['Moved 1 node(s) to Fieldwork'])
  })
})

describe('the canvas wiring', () => {
  // A property set to a store array, on its own line or inside a one-line
  // call: `key: store.nodes` followed by a comma, a brace or the line's end.
  // A getter (`return store.nodes`) or a call (`store.nodes.map(`) is fine
  const BY_VALUE = /\b[a-zA-Z]+: store\.(filteredNodes|selectedNodeIds|workspaces|nodes|edges|filteredEdges|graphEdges|frames|storylines)\s*(?=[,}]|$)/gm

  const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')

  it('passes no store array by value', () => {
    expect(canvas.match(BY_VALUE) ?? []).toEqual([])
  })

  it('hands entity linking and storylines the store itself, as the tests above do', () => {
    expect(canvas).toMatch(/useCanvasEntityLinking\(\{\s*store,/)
    expect(canvas).toMatch(/useStorylines\(\{\s*store,/)
  })

  it('recognises a by-value pass on its own line and inside a one-line call', () => {
    const own = '  useX({\n    filteredNodes: store.filteredNodes,\n  })'
    const inline = 'useX({ scale, workspaces: store.workspaces, getNode })'
    const last = 'useX({ nodes: store.nodes })'
    const fine = 'useX({ get nodes() { return store.nodes }, n: store.nodes.length, sel: computed(() => store.selectedNodeIds) })'
    expect(own.match(BY_VALUE)).toHaveLength(1)
    expect(inline.match(BY_VALUE)).toHaveLength(1)
    expect(last.match(BY_VALUE)).toHaveLength(1)
    expect(fine.match(BY_VALUE)).toBeNull()
  })
})
