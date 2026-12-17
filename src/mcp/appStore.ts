/**
 * The adapter between the application's stores and the MCP store interface.
 *
 * This is composition, not logic: it maps what the app holds onto what the
 * message handler needs. It lived inline in App.vue, which is over the
 * project's file size limit, and a boundary of this size is easier to read,
 * and to check against the interface, with a name of its own.
 *
 * Everything it needs is passed in. Reaching for the stores here would give
 * the boundary a hidden dependency that no caller could substitute.
 */
import type { Ref } from 'vue'
import type { McpStoreInterface, McpViewportInterface, McpZoteroInterface } from './messageHandler'
import type { Edge, Storyline } from '../types'
import { repairTagNodes } from '../composables/tagNodeRepair'
import type { ZoteroLibraryClient } from '../lib/zoteroLibrary'
import { createZoteroManager, type ZoteroManageClient, type ZoteroNotify } from '../lib/zoteroManage'

/** What the canvas component exposes for MCP requests */
export interface McpCanvas {
  focusNode: (id: string) => void
  getViewport: () => { x: number; y: number; zoom: number }
  addNodesToZotero: McpZoteroInterface['addNodes']
}

/**
 * The canvas's part of the MCP interfaces, and the Zotero library and its
 * manager beside the canvas's "Add to Zotero"; `notify` is the app's toast. The canvas mounts after the server is set up and
 * can be absent, so each request reads the reference when it arrives.
 */
export function canvasMcpAccess(
  canvas: Ref<McpCanvas | null>,
  zoteroLibrary: ZoteroLibraryClient & ZoteroManageClient,
  notify: ZoteroNotify
): { viewport: McpViewportInterface; zotero: McpZoteroInterface } {
  return {
    viewport: {
      getViewport: () => canvas.value?.getViewport() ?? { x: 0, y: 0, zoom: 1 },
      focusNode: (id: string) => canvas.value?.focusNode(id),
    },
    zotero: {
      addNodes: nodes => canvas.value?.addNodesToZotero(nodes) ?? Promise.reject(new Error('The canvas is not open')),
      library: zoteroLibrary,
      manager: createZoteroManager(zoteroLibrary, notify),
    },
  }
}

type NodesStore = ReturnType<typeof import('../stores/nodes').useNodesStore>
type EdgesStore = ReturnType<typeof import('../stores/edges').useEdgesStore>
type StorylinesStore = ReturnType<typeof import('../stores/storylines').useStorylinesStore>

export interface AppMcpStoreDeps {
  store: NodesStore
  edgesStore: EdgesStore
  storylinesStore: StorylinesStore
  /** The Tauri bridge, so this module performs no imports of its own for it */
  invoke: <T = unknown>(command: string, args?: Record<string, unknown>) => Promise<T>
}

export function appMcpStore(deps: AppMcpStoreDeps): McpStoreInterface {
  const { store, edgesStore, storylinesStore, invoke } = deps

  return {
    // The graph as data, not as drawn: the canvas filter hides tag nodes while
    // the tag layer is off, and that is a view choice
    // (PRODUCT_DESIGN.md > MCP reads are independent of the canvas layers)
    getFilteredNodes: () => store.graphNodes,
    getFilteredEdges: () => store.graphEdges,
    // A lookup reaches what the lists list: the store's getNode searches every
    // workspace's nodes, so an unscoped connection could read, change and
    // connect nodes of workspaces it does not see
    // (PRODUCT_DESIGN.md > Workspace scoping for MCP connections)
    getNode: (id: string) => store.graphNodes.find(n => n.id === id),
    // Workspace scoping: lets each MCP connection target its own workspace
    getAllNodes: () => store.nodes,
    getWorkspaces: () => {
      const current = store.currentWorkspaceId ?? 'default'
      return [
        { id: 'default', name: 'Default', current: current === 'default' },
        ...store.workspaces.map(w => ({ id: w.id, name: w.name, current: w.id === current })),
      ]
    },
    createWorkspace: store.createWorkspace,
    loadWorkspaceEdges: workspaceId => invoke<Edge[]>('get_edges', { workspaceId }),
    createEdgeRaw: data => invoke<Edge>('create_edge', { input: data }),
    deleteEdgeRaw: id => invoke('delete_edge', { id }).then(() => undefined),
    createNode: store.createNode,
    updateNodeContent: store.updateNodeContent,
    updateNodeTags: async (id: string, tags: string[]) => {
      await invoke('update_node_tags', { id, tags })
      const node = store.getNode(id)
      if (node) node.tags = JSON.stringify(tags)
    },
    updateNodeTitle: store.updateNodeTitle,
    updateNodePosition: store.updateNodePosition,
    updateNodeSize: store.updateNodeSize,
    updateNodeColor: store.updateNodeColor,
    deleteNode: store.deleteNode,
    createEdge: store.createEdge,
    deleteEdge: store.deleteEdge,
    updateEdgeDirected: edgesStore.updateEdgeDirected,
    updateEdgeLabel: edgesStore.updateEdgeLabel,
    updateEdgeColor: edgesStore.updateEdgeColor,
    // The repair the settings panel runs, then the connection pass that
    // loading the workspace runs (PRODUCT_DESIGN.md > Tag nodes over MCP)
    rebuildTagNodes: async () => {
      const repair = (await repairTagNodes(store)) ?? {
        merged: 0,
        renamed: 0,
        removedUnused: 0,
        edgesRepointed: 0,
        edgesDeleted: 0,
      }
      const before = edgesStore.edges.length
      await store.syncAllTagNodes()
      return {
        merged: repair.merged,
        renamed: repair.renamed,
        removed_unused: repair.removedUnused,
        edges_repointed: repair.edgesRepointed,
        edges_deleted: repair.edgesDeleted,
        edges_added: edgesStore.edges.length - before,
      }
    },
    // Storyline operations
    loadWorkspaceStorylines: workspaceId => invoke<Storyline[]>('get_storylines', { workspaceId }),
    getFilteredStorylines: () => storylinesStore.filteredStorylines,
    getStoryline: (id: string) => storylinesStore.filteredStorylines.find(s => s.id === id),
    getStorylineNodes: storylinesStore.getStorylineNodes,
    createStoryline: storylinesStore.createStoryline,
    updateStoryline: storylinesStore.updateStoryline,
    deleteStoryline: storylinesStore.deleteStoryline,
    addNodeToStoryline: storylinesStore.addNodeToStoryline,
    removeNodeFromStoryline: storylinesStore.removeNodeFromStoryline,
    reorderStorylineNodes: storylinesStore.reorderStorylineNodes,
  }
}
