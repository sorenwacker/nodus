/**
 * Collapsed tags on the canvas (PRODUCT_DESIGN.md > Collapsing a tag).
 *
 * Holds which tag nodes are collapsed in the open workspace, remembers them
 * across restarts, and derives what the canvas draws. Selecting a hidden note,
 * from anywhere, expands the tag that hides it.
 */
import { computed, ref, watch } from 'vue'
import type { Edge, Node } from '../../../types'
import { collapsedView, pruneCollapsed } from '../../../lib/collapsedTags'
import { collapsedTagStorage } from '../../../lib/storage'

export interface CollapsedTagsDeps {
  getWorkspaceId: () => string | null
  /** The store's drawn lists, before collapsing */
  getDrawnNodes: () => Node[]
  getDrawnEdges: () => Edge[]
  /** The workspace as data, whatever the layers show */
  getGraphNodes: () => Node[]
  getGraphEdges: () => Edge[]
  getSelectedNodeIds: () => string[]
}

export function useCollapsedTags(deps: CollapsedTagsDeps) {
  const workspaceKey = () => deps.getWorkspaceId() || 'default'
  const collapsed = ref<string[]>(collapsedTagStorage.get(workspaceKey()))

  watch(workspaceKey, key => {
    collapsed.value = collapsedTagStorage.get(key)
  })

  const view = computed(() =>
    collapsedView({
      drawnNodes: deps.getDrawnNodes(),
      drawnEdges: deps.getDrawnEdges(),
      graphNodes: deps.getGraphNodes(),
      graphEdges: deps.getGraphEdges(),
      collapsed: collapsed.value,
    })
  )

  // Every write drops collapsed tags whose node no longer exists
  function write(ids: string[]) {
    collapsed.value = pruneCollapsed(ids, deps.getGraphNodes())
    collapsedTagStorage.set(workspaceKey(), collapsed.value)
  }

  function isCollapsed(tagId: string): boolean {
    return collapsed.value.includes(tagId)
  }

  function expand(tagId: string) {
    if (isCollapsed(tagId)) write(collapsed.value.filter(id => id !== tagId))
  }

  function toggle(tagId: string) {
    if (isCollapsed(tagId)) expand(tagId)
    else write([...collapsed.value, tagId])
  }

  // Search, links, the contents sidebar and MCP focus_node all select the
  // note, so one rule covers them all
  watch(deps.getSelectedNodeIds, ids => {
    for (const id of ids) {
      const tag = view.value.hiddenBy.get(id)
      if (tag) expand(tag)
    }
  })

  return { view, isCollapsed, toggle, expand }
}

/** The store members the drawn view is built from */
interface DrawableStore {
  filteredNodes: Node[]
  filteredEdges: Edge[]
  graphNodes: Node[]
  graphEdges: Edge[]
  currentWorkspaceId: string | null
  selectedNodeIds: string[]
  getNode: (id: string) => Node | undefined
}

/**
 * The store as the canvas draws it: the same store, except that its node and
 * edge lists have collapsed tags folded away. Drawing paths read it; data
 * operations keep the store itself.
 */
export function useDrawnStore<S extends DrawableStore>(store: S) {
  const collapsedTags = useCollapsedTags({
    getWorkspaceId: () => store.currentWorkspaceId,
    getDrawnNodes: () => store.filteredNodes,
    getDrawnEdges: () => store.filteredEdges,
    getGraphNodes: () => store.graphNodes,
    getGraphEdges: () => store.graphEdges,
    getSelectedNodeIds: () => [...store.selectedNodeIds],
  })
  const drawnStore = new Proxy(store, {
    get(target, key) {
      if (key === 'filteredNodes') return collapsedTags.view.value.nodes
      if (key === 'filteredEdges') return collapsedTags.view.value.edges
      if (key === 'getFilteredNodes') return () => collapsedTags.view.value.nodes
      if (key === 'getFilteredEdges') return () => collapsedTags.view.value.edges
      return Reflect.get(target, key)
    },
  })
  /** The context menu's item for a node: collapse or expand on a tag node, none elsewhere */
  const tagCollapseFor = (id: string | null): 'collapse' | 'expand' | null =>
    id && store.getNode(id)?.node_type === 'tag' ? (collapsedTags.isCollapsed(id) ? 'expand' : 'collapse') : null
  return { collapsedTags, drawnStore, tagCollapseFor }
}
