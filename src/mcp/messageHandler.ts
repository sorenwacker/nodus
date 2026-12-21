/**
 * MCP Message Handler
 *
 * Routes incoming MCP requests to appropriate store methods and returns responses.
 */

import type { Node, Edge, Storyline } from '../types'
import { cleanWorkspaceName } from '../lib/workspaceName'
import { guideFeature, guideFeatureList, unknownFeatureMessage } from '../lib/appGuide'
import type { ZoteroLibraryClient } from '../lib/zoteroLibrary'
import { ZOTERO_WRITE_TOOLS, type ZoteroManager } from '../lib/zoteroManage'
import { handleZoteroLibraryRequest, handleZoteroWriteRequest, type ZoteroLibraryMethod } from './handlers/zoteroHandlers'
import type {
  JsonRpcRequest,
  JsonRpcResponse,
  McpViewport,
  McpTagNodeRebuild,
} from './types'
import {
  createSuccessResponse,
  createErrorResponse,
  JsonRpcErrorCodes,
} from './types'

// Import handlers from organized modules
import {
  McpError,
  handleGetGraphSummary,
  handleListNodes,
  handleGetNode,
  handleGetNodeNeighbors,
  handleGetGraphStructure,
  handleSearchNodes,
  handleGetOrphanNodes,
  handleGetConnectedComponents,
  handleGetLeafNodes,
  handleGetRootNodes,
  handleGetHubNodes,
  handleGetNodesByColor,
  handleGetNodesByTag,
  handleCreateNode,
  handleUpdateNode,
  handleBatchUpdateNodes,
  handleDeleteNode,
  handleResizeNode,
  handleBatchResizeNodes,
  handleBatchMoveNodes,
  handleSetNodeColor,
  handleBatchSetNodeColors,
  handleGetEdges,
  handleGetEdgeLabels,
  handleCreateEdge,
  handleUpdateEdge,
  handleBatchUpdateEdges,
  handleDeleteEdge,
  handleBatchCreateEdges,
  handleBatchDeleteEdges,
  handleDeleteEdgesForNode,
  handleGetDuplicateEdges,
  handleCleanupDuplicateEdges,
  handleArrangeRadial,
  handleListStorylines,
  handleGetStoryline,
  handleGetStorylineNodes,
  handleCreateStoryline,
  handleUpdateStoryline,
  handleDeleteStoryline,
  handleAddNodeToStoryline,
  handleRemoveNodeFromStoryline,
  handleReorderStorylineNodes,
  handleListTags,
  handleRebuildTagNodes,
} from './handlers'

/**
 * Store interface for MCP handler
 * Subset of nodes store methods needed by MCP
 * Uses getter functions to support Vue reactive refs/computed
 */
export interface McpStoreInterface {
  // Read operations - use getter functions to support computed refs
  getFilteredNodes: () => Node[]
  getFilteredEdges: () => Edge[]
  getNode: (id: string) => Node | undefined

  // Workspace scoping: lets a connection target a workspace other than the
  // one open in the app (parallel agents on parallel workspaces)
  getAllNodes: () => Node[]
  getWorkspaces: () => Array<{ id: string; name: string; current: boolean }>
  createWorkspace: (name: string) => Promise<{ id: string; name: string }>
  loadWorkspaceEdges: (workspaceId: string | null) => Promise<Edge[]>
  createEdgeRaw: (data: {
    source_node_id: string
    target_node_id: string
    label?: string
    link_type?: string
    directed?: boolean
    color?: string
  }) => Promise<Edge>
  deleteEdgeRaw: (id: string) => Promise<void>

  // Write operations
  createNode: (data: {
    title: string
    markdown_content?: string
    canvas_x: number
    canvas_y: number
    width?: number
    height?: number
    node_type?: string
    workspace_id?: string
    tags?: string[]
    border_style?: string | null
  }) => Promise<Node>
  updateNodeContent: (id: string, content: string) => Promise<void>
  updateNodeTags: (id: string, tags: string[]) => Promise<void>
  updateNodeTitle: (id: string, title: string) => Promise<void>
  updateNodePosition: (id: string, x: number, y: number) => Promise<void>
  updateNodeSize: (id: string, width: number, height: number) => Promise<void>
  updateNodeColor: (id: string, color: string | null) => Promise<void>
  deleteNode: (id: string) => Promise<void>

  // Edge operations
  createEdge: (data: {
    source_node_id: string
    target_node_id: string
    label?: string
    link_type?: string
    directed?: boolean
    color?: string
  }) => Promise<Edge>
  deleteEdge: (id: string) => Promise<void>
  updateEdgeDirected: (id: string, directed: boolean) => Promise<void>
  updateEdgeLabel: (id: string, label: string | null) => Promise<void>
  updateEdgeColor: (id: string, color: string | null) => Promise<void>

  // Tag nodes: repair and reconnect the open workspace's tag layer
  // (PRODUCT_DESIGN.md > Tag nodes over MCP)
  rebuildTagNodes: () => Promise<McpTagNodeRebuild>

  // Storyline operations
  /** One workspace's storylines from the database; the app holds only the open one's */
  loadWorkspaceStorylines: (workspaceId: string | null) => Promise<Storyline[]>
  getFilteredStorylines: () => Storyline[]
  getStoryline: (id: string) => Storyline | undefined
  getStorylineNodes: (storylineId: string) => Promise<Node[]>
  createStoryline: (
    title: string,
    description?: string,
    color?: string,
    workspaceId?: string | null
  ) => Promise<Storyline>
  updateStoryline: (id: string, title: string, description?: string, color?: string) => Promise<void>
  deleteStoryline: (id: string) => Promise<void>
  addNodeToStoryline: (storylineId: string, nodeId: string, position?: number) => Promise<void>
  removeNodeFromStoryline: (storylineId: string, nodeId: string) => Promise<void>
  reorderStorylineNodes: (storylineId: string, nodeIds: string[]) => Promise<void>
}

/**
 * Viewport interface for canvas operations
 */
export interface McpViewportInterface {
  getViewport: () => McpViewport
  focusNode: (id: string) => void
}

/**
 * Undo interface for MCP operations
 * Allows MCP mutations to be undone via Cmd+Z
 */
export interface McpUndoInterface {
  pushPositionUndo: (positions: Map<string, { x: number; y: number }>) => void
  pushDeletionUndo: (nodes: Node[], edges: Edge[]) => void
  pushCreationUndo: (nodeIds: string[]) => void
}

/**
 * Adding nodes to the Zotero library, supplied by the application
 * (PRODUCT_DESIGN.md > Adding to Zotero from an agent)
 */
export interface McpZoteroInterface {
  addNodes: (
    nodes: Array<Pick<Node, 'title' | 'markdown_content' | 'node_type'>>
  ) => Promise<{ added: number; duplicates: number; skipped: number; errors: string[] }>
  /** Reading the library (PRODUCT_DESIGN.md > Zotero library tools) */
  library?: ZoteroLibraryClient
  /** Changing the library, with the toast the application shows for every write */
  manager?: ZoteroManager
}

/**
 * Create an MCP message handler with store access
 */
export function createMcpMessageHandler(
  store: McpStoreInterface,
  viewport?: McpViewportInterface,
  undo?: McpUndoInterface,
  zotero?: McpZoteroInterface
) {
  // Workspace each connection targets; absent = follow the open workspace.
  // The stored value uses null for the default workspace.
  const connectionWorkspaces = new Map<string, string | null>()

  function resolveWorkspace(input: string): { id: string | null; name: string } | null {
    const workspaces = store.getWorkspaces()
    const match = workspaces.find(
      w => w.id === input || w.name.toLowerCase() === input.toLowerCase()
    )
    if (!match) return null
    return { id: match.id === 'default' ? null : match.id, name: match.name }
  }

  /** Whether the workspace is the one open in the app (null = default) */
  function isOpenWorkspace(workspaceId: string | null): boolean {
    const open = store.getWorkspaces().find(w => w.current)
    const openId = !open || open.id === 'default' ? null : open.id
    return openId === workspaceId
  }

  /** Store view scoped to one workspace, regardless of what the app shows */
  async function scopedStoreFor(workspaceId: string | null): Promise<McpStoreInterface> {
    const edges = await store.loadWorkspaceEdges(workspaceId)
    const storylines = await store.loadWorkspaceStorylines(workspaceId)

    // Lookups derive from the scoped collections, never from the app's. When
    // only the list getters were scoped, a list returned this workspace's
    // items while a lookup of those same ids failed against whichever
    // workspace the user had open
    // (PRODUCT_DESIGN.md > Workspace scoping for MCP connections)
    const nodesInScope = () =>
      store.getAllNodes().filter(n => (n.workspace_id ?? null) === workspaceId && !n.deleted_at)
    const storylinesInScope = () => storylines

    // Some operations read and write what the app has loaded, which is the
    // open workspace's: the tag rebuild connects the loaded edges, and a
    // storyline's chain edges are worked out from the loaded edges and node
    // order and written through the live edge store. For any other workspace
    // they would act on the wrong data, so they are refused with both names
    // (PRODUCT_DESIGN.md > Tag nodes over MCP, > Workspace scoping for MCP
    // connections)
    const onlyInOpenWorkspace = <A extends unknown[], R>(tool: string, operation: (...args: A) => R) =>
      (...args: A): R => {
        if (!isOpenWorkspace(workspaceId)) {
          const workspaces = store.getWorkspaces()
          const open = workspaces.find(w => w.current)
          const target = workspaces.find(w => (w.id === 'default' ? null : w.id) === workspaceId)
          throw new McpError(
            JsonRpcErrorCodes.INVALID_PARAMS,
            `${tool} acts on the workspace open in the app (${open?.name ?? 'Default'}); ` +
              `this connection is scoped to ${target?.name ?? workspaceId}. ` +
              'Open that workspace in the app, or use an unscoped connection'
          )
        }
        return operation(...args)
      }

    return {
      ...store,
      getFilteredNodes: nodesInScope,
      getFilteredEdges: () => edges,
      getNode: (id: string) => nodesInScope().find(n => n.id === id),
      createNode: data =>
        store.createNode({ ...data, workspace_id: workspaceId === null ? 'default' : workspaceId }),
      // The live edge store holds only the open workspace's edges. A write to
      // the open workspace goes through it so the canvas shows it at once;
      // any other workspace is written to the database alone. Decided per
      // write, since the user may switch workspaces while connected
      // (PRODUCT_DESIGN.md > Workspace scoping for MCP connections)
      createEdge: data =>
        isOpenWorkspace(workspaceId) ? store.createEdge(data) : store.createEdgeRaw(data),
      deleteEdge: id =>
        isOpenWorkspace(workspaceId) ? store.deleteEdge(id) : store.deleteEdgeRaw(id),
      // A write lands where the reads come from. Storylines are scoped like
      // nodes and edges: they were read and written through the app's open
      // workspace throughout
      // (PRODUCT_DESIGN.md > Workspace scoping for MCP connections)
      getFilteredStorylines: storylinesInScope,
      getStoryline: (id: string) => storylinesInScope().find(s => s.id === id),
      createStoryline: (title, description, color) =>
        store.createStoryline(title, description, color, workspaceId),
      rebuildTagNodes: onlyInOpenWorkspace('rebuild_tag_nodes', store.rebuildTagNodes),
      addNodeToStoryline: onlyInOpenWorkspace('add_node_to_storyline', store.addNodeToStoryline),
      removeNodeFromStoryline: onlyInOpenWorkspace('remove_node_from_storyline', store.removeNodeFromStoryline),
      reorderStorylineNodes: onlyInOpenWorkspace('reorder_storyline_nodes', store.reorderStorylineNodes),
    }
  }

  /** Forget a connection's workspace when it disconnects */
  function handleConnectionClosed(connectionId: string): void {
    connectionWorkspaces.delete(connectionId)
  }

  /**
   * Handle an incoming MCP request and return a response
   */
  async function handleRequest(
    request: JsonRpcRequest,
    connectionId?: string
  ): Promise<JsonRpcResponse> {
    try {
      const result = await routeRequest(request, connectionId)
      return createSuccessResponse(request.id, result)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)

      // A handler that raised McpError already chose its code. Discarding it
      // and guessing from the message text meant the code depended on the
      // wording: any message containing "not found" became INVALID_PARAMS,
      // and every other deliberate code became INTERNAL_ERROR
      // (PRODUCT_DESIGN.md > Reporting MCP errors)
      if (error instanceof McpError) {
        return createErrorResponse(request.id, error.code, message)
      }

      return createErrorResponse(request.id, JsonRpcErrorCodes.INTERNAL_ERROR, message)
    }
  }

  /**
   * Route a request: workspace-scoping methods are handled here, everything
   * else dispatches against the connection's effective workspace view
   */
  async function routeRequest(request: JsonRpcRequest, connectionId?: string): Promise<unknown> {
    const params = (request.params || {}) as Record<string, unknown>

    switch (request.method) {
      case 'list_workspaces':
        return store.getWorkspaces()

      // Reads no graph data, so the connection's workspace does not matter
      case 'app_guide': {
        const feature = params.feature
        if (feature === undefined) return { features: guideFeatureList() }
        const described = typeof feature === 'string' ? guideFeature(feature) : null
        if (!described) throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, unknownFeatureMessage(String(feature)))
        return described
      }

      case 'set_workspace': {
        const input = params.workspace
        if (typeof input !== 'string' || !input) {
          throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, 'workspace (id or name) required')
        }
        if (connectionId === undefined) {
          throw new McpError(
            JsonRpcErrorCodes.INVALID_PARAMS,
            'set_workspace requires a connection'
          )
        }
        const resolved = resolveWorkspace(input)
        if (!resolved) {
          throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, `Unknown workspace: ${input}`)
        }
        connectionWorkspaces.set(connectionId, resolved.id)
        return { success: true, workspace: resolved.name }
      }

      case 'get_workspace': {
        const scopedTo =
          connectionId !== undefined && connectionWorkspaces.has(connectionId)
            ? connectionWorkspaces.get(connectionId)!
            : undefined
        if (scopedTo === undefined) {
          return { scoped: false, workspace: store.getWorkspaces().find(w => w.current)?.name }
        }
        const id = scopedTo === null ? 'default' : scopedTo
        return { scoped: true, workspace: store.getWorkspaces().find(w => w.id === id)?.name }
      }

      // PRODUCT_DESIGN.md > MCP Server > Creating a workspace
      case 'create_workspace': {
        const name = typeof params.name === 'string' ? cleanWorkspaceName(params.name) : ''
        if (!name) {
          throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, 'name required')
        }
        // set_workspace resolves a name to the first match, so a second
        // workspace with the same name could not be reached by name
        if (resolveWorkspace(name)) {
          throw new McpError(
            JsonRpcErrorCodes.INVALID_PARAMS,
            `A workspace named "${name}" already exists`
          )
        }
        const created = await store.createWorkspace(name)
        return { id: created.id, name: created.name }
      }
    }

    const hasScope = connectionId !== undefined && connectionWorkspaces.has(connectionId)
    if (hasScope) {
      const scopedStore = await scopedStoreFor(connectionWorkspaces.get(connectionId!)!)
      // Foreign-workspace changes stay off the user's undo stack
      return dispatchRequest(request, scopedStore, undefined)
    }
    return dispatchRequest(request, store, undo)
  }

  /**
   * Dispatch a request to its handler against the given store view
   */
  async function dispatchRequest(
    request: JsonRpcRequest,
    store: McpStoreInterface,
    undo?: McpUndoInterface
  ): Promise<unknown> {
    const params = request.params || {}

    switch (request.method) {
      // Read operations
      case 'get_graph_summary':
        return handleGetGraphSummary(store)

      case 'list_nodes':
        return handleListNodes(
          store,
          params as { include_content?: boolean; fields?: string[]; limit?: number; offset?: number }
        )

      case 'get_node':
        return handleGetNode(store, params as { id: string })

      case 'get_node_neighbors':
        return handleGetNodeNeighbors(store, params as { id: string; depth?: number })

      case 'get_graph_structure':
        return handleGetGraphStructure(store, params as { limit?: number })

      case 'search_nodes':
        return handleSearchNodes(store, params as { query: string })

      case 'get_orphan_nodes':
        return handleGetOrphanNodes(store)

      case 'get_connected_components':
        return handleGetConnectedComponents(store)

      case 'get_leaf_nodes':
        return handleGetLeafNodes(store)

      case 'get_root_nodes':
        return handleGetRootNodes(store)

      case 'get_hub_nodes':
        return handleGetHubNodes(store, params as { limit?: number })

      case 'get_nodes_by_color':
        return handleGetNodesByColor(store, params as { color: string })

      case 'get_nodes_by_tag':
        return handleGetNodesByTag(store, params as { tag?: string; fields?: string[] })

      case 'list_tags':
        return handleListTags(store)

      case 'rebuild_tag_nodes':
        return handleRebuildTagNodes(store)

      case 'get_edges':
        return handleGetEdges(
          store,
          params as {
            node_id?: string
            label?: string
            unlabelled_only?: boolean
            include_titles?: boolean
            limit?: number
            offset?: number
          }
        )

      case 'get_edge_labels':
        return handleGetEdgeLabels(store)

      // Write operations
      case 'create_node':
        return handleCreateNode(
          store,
          undo,
          params as {
            title: string
            content?: string
            x?: number
            y?: number
            near?: string
            node_type?: string
            border_style?: string
          }
        )

      case 'update_node':
        return handleUpdateNode(
          store,
          undo,
          params as {
            id: string
            updates: {
              title?: string
              content?: string
              x?: number
              y?: number
            }
          }
        )

      case 'batch_update_nodes':
        return handleBatchUpdateNodes(
          store,
          undo,
          params as {
            updates: Array<{
              id: string
              title?: string
              content?: string
              x?: number
              y?: number
            }>
          }
        )

      case 'delete_node':
        return handleDeleteNode(store, undo, params as { id: string })

      case 'resize_node':
        return handleResizeNode(store, params as { id: string; width: number; height: number })

      case 'batch_resize_nodes':
        return handleBatchResizeNodes(store, params as { node_ids?: string[]; width: number; height: number })

      case 'batch_move_nodes':
        return handleBatchMoveNodes(store, undo, params as { moves: Array<{ id: string; x: number; y: number }> })

      case 'set_node_color':
        return handleSetNodeColor(store, params as { id: string; color: string | null })

      case 'batch_set_node_colors':
        return handleBatchSetNodeColors(store, params as { node_ids: string[]; color: string | null })

      // Edge operations
      case 'create_edge':
        return handleCreateEdge(
          store,
          params as {
            source_node_id?: string
            target_node_id?: string
            source_title?: string
            target_title?: string
            label?: string
            link_type?: string
            directed?: boolean
            color?: string
          }
        )

      case 'update_edge':
        return handleUpdateEdge(
          store,
          params as {
            id: string
            label?: string
            directed?: boolean
          }
        )

      case 'batch_update_edges':
        return handleBatchUpdateEdges(
          store,
          params as { updates: Array<{ id: string; label?: string; directed?: boolean; color?: string }> }
        )

      case 'delete_edge':
        return handleDeleteEdge(store, params as { id: string })

      case 'batch_create_edges':
        return handleBatchCreateEdges(store, params as { edges: Array<{ source_node_id: string; target_node_id: string; label?: string; link_type?: string }> })

      case 'batch_delete_edges':
        return handleBatchDeleteEdges(store, params as { edge_ids: string[] })

      case 'delete_edges_for_node':
        return handleDeleteEdgesForNode(store, params as { node_id: string; direction?: 'incoming' | 'outgoing' | 'both' })

      case 'get_duplicate_edges':
        return handleGetDuplicateEdges(store)

      case 'cleanup_duplicate_edges':
        return handleCleanupDuplicateEdges(store)

      case 'arrange_radial':
        return handleArrangeRadial(store, params as { center_node_id: string; node_ids?: string[]; radius?: number })

      // Storyline operations
      case 'list_storylines':
        return handleListStorylines(store)

      case 'get_storyline':
        return handleGetStoryline(store, params as { id: string })

      case 'get_storyline_nodes':
        return handleGetStorylineNodes(store, params as { storyline_id: string })

      case 'create_storyline':
        return handleCreateStoryline(store, params as { title: string; description?: string; color?: string })

      case 'update_storyline':
        return handleUpdateStoryline(store, params as { id: string; title?: string; description?: string; color?: string })

      case 'delete_storyline':
        return handleDeleteStoryline(store, params as { id: string })

      case 'add_node_to_storyline':
        return handleAddNodeToStoryline(store, params as { storyline_id: string; node_id: string; position?: number })

      case 'remove_node_from_storyline':
        return handleRemoveNodeFromStoryline(store, params as { storyline_id: string; node_id: string })

      case 'reorder_storyline_nodes':
        return handleReorderStorylineNodes(store, params as { storyline_id: string; node_ids: string[] })

      // Zotero
      case 'add_to_zotero':
        return localHandleAddToZotero(store, params as { node_ids?: unknown })

      case 'zotero_list_collections':
      case 'zotero_search_items':
      case 'zotero_get_item':
      case 'import_zotero_items':
        return handleZoteroLibraryRequest(request.method as ZoteroLibraryMethod, params as Record<string, unknown>, store, zotero)

      case 'zotero_create_item':
      case 'zotero_update_item':
      case 'zotero_add_tags':
      case 'zotero_remove_tags':
      case 'zotero_add_to_collection':
      case 'zotero_remove_from_collection':
      case 'zotero_create_collection':
      case 'zotero_rename_collection':
      case 'zotero_delete_collection':
      case 'zotero_add_note':
      case 'zotero_trash_items':
      case 'zotero_restore_items':
        return handleZoteroWriteRequest(ZOTERO_WRITE_TOOLS[request.method], params as Record<string, unknown>, zotero?.manager)

      // Canvas operations
      case 'get_viewport':
        return localHandleGetViewport()

      case 'focus_node':
        return localHandleFocusNode(params as { id: string })

      default:
        throw new McpError(
          JsonRpcErrorCodes.METHOD_NOT_FOUND,
          `Method not found: ${request.method}`
        )
    }
  }

  /** Add the named nodes of the connection's workspace to the Zotero library */
  async function localHandleAddToZotero(scopedStore: McpStoreInterface, params: { node_ids?: unknown }) {
    const ids = params.node_ids
    if (!Array.isArray(ids) || ids.length === 0 || ids.some(id => typeof id !== 'string')) {
      throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, 'node_ids (a non-empty array of node ids) required')
    }
    if (!zotero) {
      throw new McpError(JsonRpcErrorCodes.INTERNAL_ERROR, 'Adding to Zotero is not available in this application')
    }
    const nodes: Node[] = []
    const errors: string[] = []
    for (const id of ids as string[]) {
      const node = scopedStore.getNode(id)
      if (node) nodes.push(node)
      else errors.push(`Node not found: ${id}`)
    }
    if (nodes.length === 0) return { added: 0, duplicates: 0, skipped: 0, errors }
    const report = await zotero.addNodes(nodes)
    return { added: report.added, duplicates: report.duplicates, skipped: report.skipped, errors: [...errors, ...report.errors] }
  }

  // Local viewport handlers (not extracted since they need viewport closure)

  function localHandleGetViewport(): McpViewport {
    if (!viewport) {
      return { x: 0, y: 0, zoom: 1 }
    }
    return viewport.getViewport()
  }

  function localHandleFocusNode(params: { id: string }): { success: boolean } {
    const node = store.getNode(params.id)
    if (!node) {
      throw new McpError(
        JsonRpcErrorCodes.INVALID_PARAMS,
        `Node not found: ${params.id}`
      )
    }

    if (viewport) {
      viewport.focusNode(params.id)
    }

    return { success: true }
  }

  return { handleRequest, handleConnectionClosed }
}
