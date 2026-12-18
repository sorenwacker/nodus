/**
 * Nodes store - orchestrator that combines all node store modules
 *
 * This file maintains the original useNodesStore API while delegating
 * to submodules in src/stores/nodes/ for implementation.
 */

import { ref } from 'vue'
import { defineStore } from 'pinia'
import { invoke } from '../lib/tauri'
import { extractHashtags } from '../lib/contentParser'
import { useFileSync } from '../composables/useFileSync'
import { useImport } from '../composables/useImport'
import { useTagNodes } from '../composables/useTagNodes'
import { useNodeEditLocking } from '../composables/useNodeEditLocking'
import { useNodeLayout } from '../composables/useNodeLayout'
import { useEntityOperations } from '../composables/useEntityOperations'
import { storeLogger } from '../lib/logger'
import { planTagEdgeRemoval, withdrawStaleTags, tagNodesTaggedBy, emptiedTagNodes } from '../lib/tagSync'

// Import from submodules
import {
  createState,
  createStoreInstances,
  createComputedProperties,
  createDependencies,
  initializeStore,
  getNode as getNodeFn,
  findNodeByTitle as findNodeByTitleFn,
  selectNode as selectNodeFn,
} from './nodes/state'
// One definition of a node's neighbours, shared with the canvas traversal
import { getNeighborIds as getNeighborIdsFn } from '../canvas/utils/graphTraversal'

import {
  updateNodePosition as updateNodePositionFn,
  setNodePinned as setNodePinnedFn,
  setNodeBorderStyle as setNodeBorderStyleFn,
  setNodePositionsInMemory as setNodePositionsInMemoryFn,
  persistNodePosition as persistNodePositionFn,
  triggerLayoutUpdate as triggerLayoutUpdateFn,
  updateNodeSize as updateNodeSizeFn,
  refreshNodeFromFile as refreshNodeFromFileFn,
  updateNodeContent as updateNodeContentFn,
  updateNodeTitle as updateNodeTitleFn,
  updateNodeTags as updateNodeTagsFn,
  resetInvalidNodeColors as resetInvalidNodeColorsFn,
  updateNodeColor as updateNodeColorFn,
  moveNodesToWorkspace as moveNodesToWorkspaceFn,
  createNode as createNodeFn,
  deleteNode as deleteNodeFn,
  deleteNodes as deleteNodesFn,
  restoreNode as restoreNodeFn,
} from './nodes/crud'
import { getNodeHistory, restoreNodeVersion as restoreNodeVersionFn } from './nodes/history'
import { rememberEdgeLayers } from './nodes/edgeLayers'

import {
  createEdge as createEdgeFn,
  deleteEdge as deleteEdgeFn,
  restoreEdge as restoreEdgeFn,
  updateEdgeLinkType as updateEdgeLinkTypeFn,
  updateEdgeColor as updateEdgeColorFn,
  updateEdgeLabel as updateEdgeLabelFn,
  updateEdgeDirected as updateEdgeDirectedFn,
  cleanupOrphanEdges as cleanupOrphanEdgesFn,
  deduplicateEdges as deduplicateEdgesFn,
} from './nodes/edges'


import {
  createWorkspace as createWorkspaceFn,
  switchWorkspace as switchWorkspaceFn,
  deleteWorkspace as deleteWorkspaceFn,
  recoverWorkspace as recoverWorkspaceFn,
  getOrphanedWorkspaceIds as getOrphanedWorkspaceIdsFn,
  renameWorkspace as renameWorkspaceFn,
  clearCanvas as clearCanvasFn,
  resetDefaultWorkspace as resetDefaultWorkspaceFn,
  loadStorylines as loadStorylinesFn,
  createStoryline as createStorylineFn,
  updateStoryline as updateStorylineFn,
  deleteStoryline as deleteStorylineFn,
  addNodeToStoryline as addNodeToStorylineFn,
  removeNodeFromStoryline as removeNodeFromStorylineFn,
  reorderStorylineNodes as reorderStorylineNodesFn,
  getStorylineNodes as getStorylineNodesFn,
  getStorylinesForNode as getStorylinesForNodeFn,
  repairStorylineEdges as repairStorylineEdgesFn,
  updateStorylineEdgeColors as updateStorylineEdgeColorsFn,
  syncAllTagNodes as syncAllTagNodesFn,
  getEntities as getEntitiesFn,
  getEntitiesByType as getEntitiesByTypeFn,
  getLinkedEntities as getLinkedEntitiesFn,
  getNodesReferencingEntity as getNodesReferencingEntityFn,
  createEntityNode as createEntityNodeFn,
  linkToEntity as linkToEntityFn,
} from './nodes/advanced'

import type { UndoGroup } from './nodes/undoRecorder'
import type {
  Node,
  NodeVersion,
  Edge,
  Workspace,
  CreateNodeInput,
  CreateEdgeInput,
  FileChangeEvent,
  Storyline,
  StorylineNode,
  EntityNodeType,
} from '../types'

// Re-export types for consumers
export type { Node, Edge, Workspace, CreateNodeInput, CreateEdgeInput, FileChangeEvent, Storyline, StorylineNode }

export const useNodesStore = defineStore('nodes', () => {
  // Create core state
  const state = createState()
  const { nodes, selectedNodeIds, loading, error, nodeLayoutVersion, showManualEdges, showStorylineEdges, showWikilinkEdges, showTagEdges, hoverHighlightNodeId, aiWorkingNodeId } = state

  // Create store instances
  const stores = createStoreInstances()
  const { storylinesStore, edgesStore, workspaceStore } = stores
  rememberEdgeLayers(state, () => workspaceStore.currentWorkspaceId)

  // Create computed properties
  const computed = createComputedProperties(state, stores)
  const {
    edges, workspaces, currentWorkspaceId,
    selectedNodeId, selectedNode, graphNodes, filteredNodes, filteredEdges, graphEdges,
    storylines, storylineNodes, storylineNodesVersion, filteredStorylines,
  } = computed

  // Create dependencies for submodules
  const deps = createDependencies(state, computed, stores)

  // The node an editor currently has open, set by the canvas. Transient: it
  // exists so an external file change is not written over what the user is
  // typing (PRODUCT_DESIGN.md > Reconciling a file with the node open in the
  // editor)
  const editingNodeId = ref<string | null>(null)
  function setEditingNode(id: string | null) {
    editingNodeId.value = id
  }

  // File sync composable
  const fileSync = useFileSync({
    getEditingNodeId: () => editingNodeId.value,
    getNodes: () => nodes.value,
    updateNodeInPlace: (id: string, updates: Partial<Node>) => {
      const node = nodes.value.find((n) => n.id === id)
      if (node) {
        Object.assign(node, updates)
      }
    },
    addNode: (node: Node) => {
      nodes.value.push(node)
    },
    // A file deleted in the vault deletes its node as the canvas does: removed
    // from view once stored, edges with it, and an emptied tag node after it
    // (PRODUCT_DESIGN.md > A write the backend refused). deleteNode reports a
    // refusal itself
    removeNode: (id: string) => {
      deleteNode(id).catch(e => storeLogger.error('Failed to delete node of a deleted file:', e))
    },
    getCurrentWorkspaceId: () => workspaceStore.currentWorkspaceId,
    reloadEdges: () => edgesStore.loadEdges(workspaceStore.currentWorkspaceId),
    // Frontmatter sync
    // A title changed in the file is an outside edit: it relinks like any
    // rename, but is not an undo step of this app
    updateNodeTitle: (id: string, title: string) => updateNodeTitleFn(nodes, id, title, { skipUndo: true }),
    updateNodeTags: async (id: string, tags: string[]) => {
      const node = nodes.value.find(n => n.id === id)
      if (node) {
        node.tags = JSON.stringify(tags)
        node.updated_at = Date.now()
        await invoke('update_node_tags', { id, tags })
      }
    },
  })

  // Forward declarations for composables (initialized after createNode is defined)
  let importComposable: ReturnType<typeof useImport> = undefined!
  let tagNodesComposable: ReturnType<typeof useTagNodes> = undefined!
  let layoutComposable: ReturnType<typeof useNodeLayout> = undefined!
  let entityOpsComposable: ReturnType<typeof useEntityOperations> = undefined!

  // ============================================================================
  // Bound functions (wrapping submodule functions with dependencies)
  // ============================================================================

  async function initialize() {
    await initializeStore(deps, createNode)
    // Not awaited: it writes only the nodes holding a value that is not a colour
    // (PRODUCT_DESIGN.md > A node's colour is a colour or nothing)
    resetInvalidNodeColorsFn(nodes).catch(e => storeLogger.error('[Nodes] Colour reset failed:', e))
    // Tags can arrive without their edges: the load-time body scan writes them,
    // and an agent can set a node's tags over MCP. Both leave a node tagged and
    // unconnected, and nothing else puts that right - the whole-vault sync used
    // to run only when the setting was toggled
    // (docs/content/features.md > Tags).
    // Tags the current rule no longer reads go first, so the pass does not
    // connect one that is about to be withdrawn
    // (PRODUCT_DESIGN.md > Tags are not read from code)
    withdrawTagsNoLongerRead().finally(() => syncTagEdgesIfEnabled())
  }

  /**
   * Withdraw the recorded tags the open workspace's notes hold only where the
   * current rule reads none (code, wikilink headings, URL fragments), with
   * their edges. The open workspace, because its edges are the ones loaded
   * (PRODUCT_DESIGN.md > Tags are not read from code).
   */
  async function withdrawTagsNoLongerRead() {
    try {
      const written = await withdrawStaleTags(filteredNodes.value, updateNodeTags, removeTagEdges)
      if (written > 0) storeLogger.debug(`[Tags] Withdrew tags no longer read on ${written} nodes`)
    } catch (e) {
      storeLogger.error('[Tags] Withdrawing tags no longer read failed:', e)
    }
  }

  /**
   * Connect any node whose tags have no edges, when tag nodes are switched on.
   *
   * createTagEdges skips a connection it can see, and it sees the edges the
   * application has loaded, which are the open workspace's. The pass walks that
   * same workspace, so it costs nothing on a vault already connected
   * (PRODUCT_DESIGN.md > Connecting tags on load).
   */
  function syncTagEdgesIfEnabled() {
    syncAllTagNodes().catch(e => storeLogger.error('[Tags] Edge sync failed:', e))
  }

  function getNode(id: string): Node | undefined {
    return getNodeFn(nodes.value, id)
  }

  function getNeighborIds(nodeId: string): string[] {
    return getNeighborIdsFn(nodeId, edgesStore.edges)
  }

  function findNodeByTitle(title: string): Node | undefined {
    return findNodeByTitleFn(nodes.value, title)
  }

  function selectNode(id: string | null, addToSelection = false) {
    selectNodeFn(selectedNodeIds, id, addToSelection)
  }

  async function updateNodePosition(
    id: string,
    x: number,
    y: number,
    options?: { skipLayoutTrigger?: boolean; skipPersist?: boolean }
  ) {
    await updateNodePositionFn(deps, id, x, y, options)
  }

  async function setNodePinned(id: string, pinned: boolean) {
    await setNodePinnedFn(deps, id, pinned)
  }

  async function setNodeBorderStyle(id: string, style: 'dashed' | null) {
    await setNodeBorderStyleFn(deps, id, style)
  }

  function setNodePositionsInMemory(positions: Map<string, { x: number; y: number }>) {
    setNodePositionsInMemoryFn(deps, positions)
  }

  async function persistNodePosition(id: string) {
    await persistNodePositionFn(deps, id)
  }

  function triggerLayoutUpdate() {
    triggerLayoutUpdateFn(nodeLayoutVersion)
  }

  async function updateNodeSize(id: string, width: number, height: number, pushOthers = false) {
    await updateNodeSizeFn(deps, id, width, height, pushOthers, layoutComposable)
  }

  async function refreshNodeFromFile(id: string): Promise<boolean> {
    return refreshNodeFromFileFn(nodes, id)
  }

  async function updateNodeContent(
    id: string,
    content: string,
    options?: { skipUndo?: boolean; skipWikilinkSync?: boolean; source?: string; undoGroup?: UndoGroup }
  ) {
    await updateNodeContentFn(deps, id, content, tagNodesComposable, createEdge, options, removeTagEdges)
  }

  /**
   * Withdraw the edges of tags a node no longer carries.
   *
   * A tag node is shared, so it only goes once the last note using it lets go
   * (docs/content/features.md > Tags).
   */
  async function removeTagEdges(nodeId: string, removedTags: string[]) {
    const plan = planTagEdgeRemoval(nodeId, removedTags, nodes.value, edgesStore.edges)
    for (const edgeId of plan.edgeIds) {
      await edgesStore.deleteEdge(edgeId)
    }
    for (const tagNodeId of plan.orphanTagNodeIds) {
      await deleteNode(tagNodeId)
    }
  }

  async function updateNodeTitle(id: string, title: string, options?: { skipUndo?: boolean; source?: string; undoGroup?: UndoGroup }) {
    await updateNodeTitleFn(nodes, id, title, options)
  }

  /** Make an earlier version current again, as one undo step (PRODUCT_DESIGN.md > Node history) */
  async function restoreNodeVersion(version: NodeVersion) {
    await restoreNodeVersionFn({ updateNodeContent, updateNodeTitle }, version)
  }

  async function updateNodeTags(id: string, tags: string[]) {
    await updateNodeTagsFn(nodes, id, tags)
  }

  async function updateNodeColor(id: string, color: string | null) {
    await updateNodeColorFn(nodes, id, color)
  }

  async function moveNodesToWorkspace(nodeIds: string[], workspaceId: string | null) {
    await moveNodesToWorkspaceFn(nodes, nodeIds, workspaceId)
  }

  async function createNode(data: CreateNodeInput): Promise<Node> {
    return createNodeFn(deps, data, tagNodesComposable)
  }

  async function deleteNode(id: string) {
    const tagNodeIds = tagNodesTaggedBy([id], edgesStore.edges)
    await deleteNodeFn(deps, id)
    await deleteEmptiedTagNodes(tagNodeIds)
  }

  /** Resolves to the ids the backend deleted */
  async function deleteNodes(ids: string[]): Promise<string[]> {
    const tagNodeIds = tagNodesTaggedBy(ids, edgesStore.edges)
    const deleted = await deleteNodesFn(deps, ids)
    await deleteEmptiedTagNodes(tagNodeIds)
    return deleted
  }

  /**
   * Delete the tag nodes that deleted notes were the last to use. Deleting a
   * note left its tag node behind as an unconnected node
   * (docs/content/features.md > Tags).
   */
  async function deleteEmptiedTagNodes(tagNodeIds: string[]) {
    for (const tagNodeId of emptiedTagNodes(tagNodeIds, nodes.value, edgesStore.edges)) {
      // The notes are already gone; a tag node that cannot be deleted stays
      // for Repair Tag Nodes and must not turn the deletion into a failure
      try {
        await deleteNodeFn(deps, tagNodeId)
      } catch (e) {
        storeLogger.error('[Tags] Could not delete an emptied tag node:', e)
      }
    }
  }

  async function restoreNode(node: Node) {
    await restoreNodeFn(nodes, node)
    // Its tag node may have gone with it; reconnect what its tags call for
    if (node.node_type !== 'tag') syncTagEdgesIfEnabled()
  }

  // Edge operations
  const createEdge = (data: CreateEdgeInput) => createEdgeFn(edgesStore, data)

  /** Deleting a wikilink edge rewrites its notes; given a group, as part of that action */
  async function deleteEdge(id: string, options?: { undoGroup?: UndoGroup }): Promise<void> {
    await deleteEdgeFn(deps, id, (nodeId, content, undoGroup) =>
      updateNodeContent(nodeId, content, { skipWikilinkSync: true, undoGroup }),
    options?.undoGroup)
  }

  /**
   * Restore an edge, unless a node it joined no longer exists: a tag node that
   * went with its last note is not brought back by undoing the note's deletion
   * (docs/content/features.md > Tags).
   */
  const restoreEdge = async (edge: Edge): Promise<void> => {
    const present = (id: string) => nodes.value.some(n => n.id === id)
    if (present(edge.source_node_id) && present(edge.target_node_id)) await restoreEdgeFn(edgesStore, edge)
  }
  const updateEdgeLinkType = (id: string, linkType: string) => updateEdgeLinkTypeFn(edgesStore, id, linkType)
  const updateEdgeColor = (id: string, color: string | null) => updateEdgeColorFn(edgesStore, id, color)
  const updateEdgeLabel = (id: string, label: string | null) => updateEdgeLabelFn(edgesStore, id, label)
  const updateEdgeDirected = (id: string, directed: boolean) => updateEdgeDirectedFn(edgesStore, id, directed)
  const cleanupOrphanEdges = () => cleanupOrphanEdgesFn(edgesStore, nodes.value)
  const deduplicateEdges = () => deduplicateEdgesFn(edgesStore)

  // Workspace operations
  const createWorkspace = (name: string) => createWorkspaceFn(workspaceStore, name)

  async function switchWorkspace(workspaceId: string | null) {
    await switchWorkspaceFn(deps, fileSync, workspaceId)
    await withdrawTagsNoLongerRead()
  }

  // Deleting the open workspace closes it as a switch does, so its vault
  // watcher stops and the default workspace's edges load
  // (PRODUCT_DESIGN.md > Workspace settings)
  async function deleteWorkspace(id: string, deleteFiles?: boolean): Promise<string[]> {
    const wasOpen = workspaceStore.currentWorkspaceId === id
    const remaining = await deleteWorkspaceFn(workspaceStore, id, deleteFiles)
    if (wasOpen) await switchWorkspace(null)
    return remaining
  }
  const recoverWorkspace = (id: string) => recoverWorkspaceFn(workspaceStore, id)
  const getOrphanedWorkspaceIds = () => getOrphanedWorkspaceIdsFn(workspaceStore, nodes.value)
  const renameWorkspace = (id: string, newName: string) => renameWorkspaceFn(workspaceStore, id, newName)
  const setWorkspaceVaultSettings = workspaceStore.setVaultSettings

  function clearCanvas() {
    clearCanvasFn(deps)
  }

  async function resetDefaultWorkspace(): Promise<void> {
    await resetDefaultWorkspaceFn(deps, createNode, createEdge, deleteNodes)
  }

  // Storyline operations
  const loadStorylines = () => loadStorylinesFn(storylinesStore)
  const createStoryline = (title: string, description?: string, color?: string) =>
    createStorylineFn(storylinesStore, title, description, color)
  const updateStoryline = (id: string, title: string, description?: string, color?: string) =>
    updateStorylineFn(storylinesStore, id, title, description, color)
  const deleteStoryline = (id: string) => deleteStorylineFn(storylinesStore, id)
  const addNodeToStoryline = (storylineId: string, nodeId: string, position?: number) =>
    addNodeToStorylineFn(storylinesStore, storylineId, nodeId, position)
  const removeNodeFromStoryline = (storylineId: string, nodeId: string) =>
    removeNodeFromStorylineFn(storylinesStore, storylineId, nodeId)
  const reorderStorylineNodes = (storylineId: string, nodeIds: string[]) =>
    reorderStorylineNodesFn(storylinesStore, storylineId, nodeIds)
  const getStorylineNodes = (storylineId: string) => getStorylineNodesFn(storylinesStore, storylineId)
  const getStorylinesForNode = (nodeId: string) => getStorylinesForNodeFn(storylinesStore, nodeId)
  const repairStorylineEdges = (storylineId: string) => repairStorylineEdgesFn(storylinesStore, storylineId)
  const updateStorylineEdgeColors = (storylineId: string, color: string | null) =>
    updateStorylineEdgeColorsFn(storylinesStore, storylineId, color)

  // Tag operations
  async function syncAllTagNodes() {
    if (!tagNodesComposable) return
    // The open workspace, matching the edges the guard can see
    // (PRODUCT_DESIGN.md > Connecting tags on load)
    await syncAllTagNodesFn(
      nodes.value,
      tagNodesComposable,
      workspaceStore.currentWorkspaceId
    )
  }

  // Initialize composables that depend on functions defined above
  importComposable = useImport({
    getCurrentWorkspaceId: () => workspaceStore.currentWorkspaceId,
    setNodes: (n) => { nodes.value = n },
    addNodes: (n) => { nodes.value.push(...n) },
    setEdges: (e) => { edgesStore.edges.splice(0, edgesStore.edges.length, ...e) },
    deduplicateEdges: (e) => edgesStore.deduplicateEdgesLocal(e),
    createNode,
    watchVault: (path) => fileSync.watchVault(path),
    enableWorkspaceSync: id => workspaceStore.setVaultSettings(id, { sync_enabled: true }),
    updateNodePosition: (id, x, y) => {
      const node = nodes.value.find((n) => n.id === id)
      if (node) {
        node.canvas_x = x
        node.canvas_y = y
        // Persist to database
        invoke('update_node_position', { id, x, y }).catch((e) =>
          storeLogger.error('Failed to update node position:', e)
        )
      }
    },
  })

  tagNodesComposable = useTagNodes({
    getNodes: () => nodes.value,
    getCurrentWorkspaceId: () => workspaceStore.currentWorkspaceId,
    createNode,
    getEdges: () => edgesStore.edges,
    createEdge,
  })

  // Initialize layout composable
  layoutComposable = useNodeLayout({
    getNodes: () => nodes.value,
    getFilteredNodes: () => filteredNodes.value,
    getFilteredEdges: () => filteredEdges.value,
    updateNodePosition,
    updateNodeSize: async (id, width, height) => {
      // Update without push to avoid infinite recursion
      await updateNodeSizeFn(deps, id, width, height, false, undefined)
    },
    incrementLayoutVersion: () => { nodeLayoutVersion.value++ },
  })

  // Initialize entity operations composable
  entityOpsComposable = useEntityOperations({
    getNodes: () => nodes.value,
    getFilteredNodes: () => filteredNodes.value,
    getNode,
    createNode,
    createEdge,
    getEntityEdgesForNode: (nodeId, direction) => edgesStore.getEntityEdgesForNode(nodeId, direction),
  })

  // Tag node forwarding
  const getOrCreateTagNode = (tagName: string, nearNodeId?: string) =>
    tagNodesComposable.getOrCreateTagNode(tagName, nearNodeId)
  const createTagEdges = (nodeId: string, tagNames: string[]) =>
    tagNodesComposable.createTagEdges(nodeId, tagNames)
  const getTagNodes = () => tagNodesComposable.getTagNodes()

  // The load-time body scan finishes after initialize returns; when it has
  // written tags, those nodes still need their edges
  window.addEventListener('nodus-tags-backfilled', () => syncTagEdgesIfEnabled())

  // Entity forwarding
  const getEntities = () => getEntitiesFn(entityOpsComposable)
  const getEntitiesByType = (entityType: EntityNodeType) => getEntitiesByTypeFn(entityOpsComposable, entityType)
  const getLinkedEntities = (nodeId: string) => getLinkedEntitiesFn(entityOpsComposable, nodeId)
  const getNodesReferencingEntity = (entityId: string) => getNodesReferencingEntityFn(entityOpsComposable, entityId)
  const createEntityNode = (
    entityType: EntityNodeType,
    title: string,
    options?: { canvas_x?: number; canvas_y?: number; markdown_content?: string; color_theme?: string | null }
  ) => createEntityNodeFn(entityOpsComposable, entityType, title, options)
  const linkToEntity = (sourceNodeId: string, entityNodeId: string, linkType?: string) =>
    linkToEntityFn(entityOpsComposable, sourceNodeId, entityNodeId, linkType)

  // Import forwarding
  const importVault = (path: string, deleteOriginals?: boolean, targetWorkspaceId?: string) =>
    importComposable.importVault(path, deleteOriginals, targetWorkspaceId)
  const importCitations = (filePath: string) => importComposable.importCitations(filePath)
  const importOntology = (
    filePath: string,
    options?: { createClassNodes?: boolean; createIndividualNodes?: boolean; workspaceId?: string; layout?: 'grid' | 'hierarchical' }
  ) => importComposable.importOntology(filePath, options)
  const refreshWorkspace = () => importComposable.refreshWorkspace()

  // File sync forwarding
  const watchVault = (path: string) => fileSync.watchVault(path)
  const stopWatching = () => fileSync.stopWatching()

  // Layout forwarding
  const layoutNodes = (
    nodeIds?: string[],
    options?: {
      centerX?: number
      centerY?: number
      chargeStrength?: number
      linkDistance?: number
    }
  ) => layoutComposable.layoutNodes(nodeIds, options)

  // Edit locking composable
  const editLocking = useNodeEditLocking({
    getNode: (id: string) => nodes.value.find(n => n.id === id),
  })
  const { isNodeEditable, startEditing, stopEditing, hasEditLock } = editLocking

  return {
    // State
    editingNodeId,
    setEditingNode,
    nodes,
    edges,
    graphNodes,
    filteredNodes,
    filteredEdges,
    graphEdges,
    nodeLayoutVersion,
    selectedNodeIds,
    selectedNodeId,
    selectedNode,
    loading,
    error,
    // Edge category visibility filters
    showManualEdges,
    showStorylineEdges,
    showWikilinkEdges,
    showTagEdges,
    hoverHighlightNodeId,
    aiWorkingNodeId,
    workspaces,
    currentWorkspaceId,
    storylines,
    filteredStorylines,
    storylineNodes,
    storylineNodesVersion,
    // Initialization
    initialize,
    // Node operations
    getNode,
    getNeighborIds,
    findNodeByTitle,
    updateNodePosition,
    setNodePinned,
    setNodeBorderStyle,
    setNodePositionsInMemory,
    persistNodePosition,
    triggerLayoutUpdate,
    updateNodeSize,
    updateNodeContent,
    updateNodeTitle,
    getNodeHistory,
    restoreNodeVersion,
    updateNodeTags,
    updateNodeColor,
    moveNodesToWorkspace,
    selectNode,
    refreshNodeFromFile,
    createNode,
    deleteNode,
    deleteNodes,
    restoreNode,
    // Edge operations
    createEdge,
    deleteEdge,
    restoreEdge,
    updateEdgeLinkType,
    updateEdgeColor,
    updateEdgeLabel,
    updateEdgeDirected,
    updateStorylineEdgeColors,
    // Import operations
    importVault,
    importCitations,
    importOntology,
    refreshWorkspace,
    watchVault,
    stopWatching,
    // Workspace operations
    createWorkspace,
    switchWorkspace,
    deleteWorkspace,
    recoverWorkspace,
    getOrphanedWorkspaceIds,
    renameWorkspace,
    setWorkspaceVaultSettings,
    clearCanvas,
    resetDefaultWorkspace,
    // Edge cleanup
    cleanupOrphanEdges,
    deduplicateEdges,
    loadEdges: () => edgesStore.loadEdges(workspaceStore.currentWorkspaceId),
    loadNodes: async () => {
      const fetchedNodes = await invoke<Node[]>('get_nodes')
      nodes.value = fetchedNodes
    },
    // Layout
    layoutNodes,
    // Edit locking
    isNodeEditable,
    startEditing,
    stopEditing,
    hasEditLock,
    // Storylines
    loadStorylines,
    createStoryline,
    updateStoryline,
    deleteStoryline,
    addNodeToStoryline,
    removeNodeFromStoryline,
    reorderStorylineNodes,
    getStorylineNodes,
    getStorylinesForNode,
    repairStorylineEdges,
    // Tag management
    extractHashtags,
    getOrCreateTagNode,
    createTagEdges,
    getTagNodes,
    syncAllTagNodes,
    // Entity management
    getEntities,
    getEntitiesByType,
    getLinkedEntities,
    getNodesReferencingEntity,
    createEntityNode,
    linkToEntity,
  }
})
