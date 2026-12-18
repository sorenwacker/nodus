/**
 * Edges store
 * Manages edge CRUD operations, deduplication, and cleanup
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { invoke, isTauri } from '../lib/tauri'
import { notifications$ } from '../composables/useNotifications'
import { storeLogger } from '../lib/logger'
import { generateShortId } from '../lib/ids'
import type { Edge, CreateEdgeInput, EntityLinkType } from '../types'
import { ENTITY_LINK_TYPES } from '../types'

/** Whether an edge joins two nodes, in either direction */
function joins(edge: Edge, a: string, b: string): boolean {
  return (edge.source_node_id === a && edge.target_node_id === b) || (edge.source_node_id === b && edge.target_node_id === a)
}

export const useEdgesStore = defineStore('edges', () => {
  const edges = ref<Edge[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  // Node validation callback - set by parent store
  let nodeExistsCallback: ((id: string) => boolean) | null = null

  /**
   * Set the callback for validating node existence
   */
  function setNodeExistsCallback(callback: (id: string) => boolean): void {
    nodeExistsCallback = callback
  }

  /**
   * Initialize/load edges from database
   * @param workspaceId - Optional workspace ID to filter edges
   */
  async function loadEdges(workspaceId?: string | null): Promise<void> {
    loading.value = true
    error.value = null
    try {
      // Merge bidirectional wikilinks first to clean up duplicates
      try {
        const merged = await invoke<number>('merge_bidirectional_edges')
        if (merged > 0) {
          storeLogger.info(`Merged ${merged} bidirectional edges`)
        }
      } catch (e) {
        storeLogger.warn('Failed to merge bidirectional edges:', e)
      }

      const fetchedEdges = await invoke<Edge[]>('get_edges', { workspaceId: workspaceId ?? null })
      storeLogger.debug(`Loaded ${fetchedEdges.length} edges for workspace ${workspaceId}`)
      // Deduplicate edges on load
      edges.value = deduplicateEdgesLocal(fetchedEdges)
    } catch (e) {
      error.value = String(e)
      storeLogger.error('Failed to load edges:', e)
      edges.value = []
    } finally {
      loading.value = false
    }
  }

  // Alias for backwards compatibility
  const initialize = loadEdges

  /**
   * Filter edges to only include those where both nodes exist
   */
  function getEdgesForNodes(nodeIds: Set<string>): Edge[] {
    return edges.value.filter(
      (e) => nodeIds.has(e.source_node_id) && nodeIds.has(e.target_node_id)
    )
  }

  /**
   * Create a new edge
   * Validates that both source and target nodes exist and prevents self-loops
   */
  async function createEdge(data: CreateEdgeInput): Promise<Edge> {
    // Prevent self-loops
    if (data.source_node_id === data.target_node_id) {
      throw new Error('Cannot create self-referencing edge')
    }

    // Check for an existing edge with the same source, target AND link_type.
    // The schema's UNIQUE constraint includes link_type, so two nodes may be
    // connected by several edges of different types; ignoring link_type here
    // would silently swallow legitimate new edges.
    const linkType = data.link_type ?? 'related'
    const existingEdge = edges.value.find(
      e =>
        e.source_node_id === data.source_node_id &&
        e.target_node_id === data.target_node_id &&
        (e.link_type ?? 'related') === linkType
    )
    if (existingEdge) {
      storeLogger.debug(
        `Edge already exists: ${data.source_node_id} -> ${data.target_node_id} (${linkType})`
      )
      return existingEdge
    }

    // Validate node existence if callback is set
    if (nodeExistsCallback) {
      if (!nodeExistsCallback(data.source_node_id)) {
        throw new Error(`Source node ${data.source_node_id} does not exist`)
      }
      if (!nodeExistsCallback(data.target_node_id)) {
        throw new Error(`Target node ${data.target_node_id} does not exist`)
      }
    }

    try {
      // The backend returns the stored edge when this link exists already,
      // which the list may not hold (PRODUCT_DESIGN.md > Creating a link that
      // already exists)
      const edge = await invoke<Edge>('create_edge', { input: data })
      const listed = edges.value.find(e => e.id === edge.id)
      if (listed) return listed
      // Create new array to trigger Vue reactivity
      edges.value = [...edges.value, edge]
      storeLogger.debug(`Created edge: ${edge.source_node_id} -> ${edge.target_node_id}`)
      return edge
    } catch (e) {
      storeLogger.error('Failed to create edge:', e)
      // In the desktop app a refused create adds nothing; only the browser
      // build keeps a local edge (PRODUCT_DESIGN.md > A write the backend refused)
      if (isTauri()) {
        notifications$.error('Could not create the link', String(e))
        throw e
      }
      const edge: Edge = {
        id: generateShortId(),
        source_node_id: data.source_node_id,
        target_node_id: data.target_node_id,
        label: data.label || null,
        link_type: data.link_type || 'related',
        weight: 1,
        color: data.color || null,
        storyline_id: data.storyline_id || null,
        created_at: Date.now(),
        directed: data.directed ?? true,
      }
      edges.value = [...edges.value, edge]
      return edge
    }
  }

  /**
   * Store a write, then let the caller show it. A refused write changes
   * nothing on the canvas and is reported (PRODUCT_DESIGN.md > A write the
   * backend refused).
   */
  async function stored<T>(what: string, write: () => Promise<T>): Promise<T> {
    try {
      return await write()
    } catch (e) {
      storeLogger.error(`Failed to ${what}:`, e)
      notifications$.error(`Could not ${what}`, String(e))
      throw e
    }
  }

  /**
   * Update edge directed state (directional vs non-directional)
   */
  async function updateEdgeDirected(id: string, directed: boolean): Promise<void> {
    await stored('change the direction of the link', () => invoke('update_edge_directed', { id, directed }))
    edges.value = edges.value.map((e) => (e.id === id ? { ...e, directed } : e))
  }

  /**
   * Delete an edge. A drawn edge may have held back a wikilink between its
   * nodes; the backend gives that link its edge, and it is shown here
   * (PRODUCT_DESIGN.md > Deleting an edge that held back a wikilink).
   */
  async function deleteEdge(id: string): Promise<void> {
    const deleted = edges.value.find((e) => e.id === id)
    const released = (await stored('delete the link', () => invoke<Edge[] | null>('delete_edge', { id }))) ?? []
    let kept = edges.value.filter((e) => e.id !== id)
    if (deleted && released.length > 0) {
      // The backend may have merged the pair's wikilink edges into one
      kept = kept.filter((e) => !(e.link_type === 'wikilink' && joins(e, deleted.source_node_id, deleted.target_node_id)))
    }
    edges.value = [...kept, ...released]
  }

  /**
   * Restore a deleted edge (for undo). A drawn edge holds back the wikilinks
   * between its nodes again, so the backend removes their edges.
   */
  async function restoreEdge(edge: Edge): Promise<void> {
    const heldBack = (await stored('restore the link', () => invoke<string[] | null>('restore_edge', { edge }))) ?? []
    if (heldBack.length > 0) edges.value = edges.value.filter((e) => !heldBack.includes(e.id))
    // Add back to local state if not already present
    if (!edges.value.find((e) => e.id === edge.id)) {
      edges.value.push(edge)
    }
  }

  /**
   * Update edge link type
   */
  /**
   * Change an edge's link type.
   *
   * Stored before it is shown: the unique constraint covers
   * (source, target, link_type), so this can fail for a real reason, and
   * showing a change that was not stored is worse than showing none
   * (PRODUCT_DESIGN.md > Changing an edge's type).
   */
  async function updateEdgeLinkType(id: string, linkType: string): Promise<void> {
    await invoke('update_edge_link_type', { id, linkType })
    edges.value = edges.value.map((e) => (e.id === id ? { ...e, link_type: linkType } : e))
  }

  /**
   * Update edge color
   */
  async function updateEdgeColor(id: string, color: string | null): Promise<void> {
    await invoke('update_edge_color', { id, color })
    edges.value = edges.value.map((e) => (e.id === id ? { ...e, color } : e))
  }

  /**
   * Update edge label
   */
  async function updateEdgeLabel(id: string, label: string | null): Promise<void> {
    await stored('change the label of the link', () => invoke('update_edge_label', { id, label }))
    edges.value = edges.value.map((e) => (e.id === id ? { ...e, label } : e))
  }

  /**
   * Update edge storyline assignment
   */
  async function updateEdgeStoryline(
    id: string,
    storylineId: string | null,
    color?: string | null
  ): Promise<void> {
    await invoke('update_edge_storyline', { id, storylineId, color })
    edges.value = edges.value.map((e) =>
      e.id === id ? { ...e, storyline_id: storylineId, color: color ?? e.color } : e
    )
  }

  /**
   * Remove orphaned edges (edges pointing to non-existent nodes)
   */
  function cleanupOrphanEdges(nodeIds: Set<string>): number {
    const before = edges.value.length
    edges.value = edges.value.filter(
      (e) => nodeIds.has(e.source_node_id) && nodeIds.has(e.target_node_id)
    )
    return before - edges.value.length
  }

  /**
   * Local edge deduplication
   * - For directed edges: keep exact duplicates only (same source, target, link_type)
   * - For undirected edges: treat A->B and B->A as same
   */
  /**
   * The edges of a list, without duplicates. An edge is the same as another
   * only when it connects the same pair *by the same link type*: two notes may
   * be connected by a wikilink and a citation at once
   * (PRODUCT_DESIGN.md > One rule, one place).
   */
  function deduplicateEdgesLocal(edgeList: Edge[]): Edge[] {
    const seenKeys = new Set<string>()
    const beforeCount = edgeList.length
    const result = edgeList.filter((e) => {
      // For directed edges, use exact source->target->type key
      // For undirected edges, sort IDs to catch bidirectional duplicates
      let key: string
      if (e.directed !== false) {
        // Directed: exact match including link_type
        key = `${e.source_node_id}:${e.target_node_id}:${e.link_type}`
      } else {
        // Undirected: canonical form (sorted IDs + type)
        const ids = [e.source_node_id, e.target_node_id].sort()
        key = `${ids[0]}:${ids[1]}:${e.link_type}`
      }
      if (seenKeys.has(key)) return false
      seenKeys.add(key)
      return true
    })
    const removed = beforeCount - result.length
    if (removed > 0) {
      storeLogger.info(`Deduplication removed ${removed} edges (${beforeCount} -> ${result.length})`)
    }
    return result
  }

  /**
   * Deduplicate edges both in frontend and backend database
   */
  async function deduplicateEdges(): Promise<number> {
    // Backend deduplication
    let backendRemoved = 0
    try {
      backendRemoved = await invoke<number>('deduplicate_edges')
      storeLogger.info(`Backend deduplication removed ${backendRemoved} edges`)
    } catch (e) {
      storeLogger.error('Backend deduplication failed:', e)
    }

    // Frontend deduplication
    const beforeCount = edges.value.length
    edges.value = deduplicateEdgesLocal(edges.value)
    const frontendRemoved = beforeCount - edges.value.length

    return backendRemoved + frontendRemoved
  }

  /**
   * Clean up orphan edges in the database (edges pointing to non-existent nodes)
   */
  async function cleanupOrphanEdgesDb(): Promise<number> {
    try {
      const removed = await invoke<number>('cleanup_orphan_edges')
      storeLogger.info(`Cleaned up ${removed} orphan edges from database`)
      return removed
    } catch (e) {
      storeLogger.error('Failed to cleanup orphan edges:', e)
      return 0
    }
  }

  /**
   * Debug: get all edges in database (across all workspaces)
   */
  async function debugGetAllEdges(): Promise<Edge[]> {
    try {
      return await invoke<Edge[]>('debug_get_all_edges')
    } catch (e) {
      storeLogger.error('Failed to get all edges:', e)
      return []
    }
  }

  /**
   * Get edge by ID
   */
  function getEdge(id: string): Edge | undefined {
    return edges.value.find((e) => e.id === id)
  }

  /**
   * Find edge between two nodes
   */
  function findEdgeBetween(sourceId: string, targetId: string): Edge | undefined {
    return edges.value.find(
      (e) =>
        (e.source_node_id === sourceId && e.target_node_id === targetId) ||
        (e.source_node_id === targetId && e.target_node_id === sourceId)
    )
  }

  /**
   * Check if edge exists between two nodes
   */
  function edgeExists(sourceId: string, targetId: string): boolean {
    return findEdgeBetween(sourceId, targetId) !== undefined
  }

  /**
   * Get all edges connecting a node to entity nodes
   * @param nodeId - The node to find entity edges for
   * @param direction - 'outgoing' (node -> entity), 'incoming' (entity -> node), or 'both'
   */
  function getEntityEdgesForNode(
    nodeId: string,
    direction: 'outgoing' | 'incoming' | 'both' = 'both'
  ): Edge[] {
    return edges.value.filter((e) => {
      const isEntityLink = ENTITY_LINK_TYPES.includes(e.link_type as EntityLinkType)
      if (!isEntityLink) return false

      if (direction === 'outgoing') {
        return e.source_node_id === nodeId
      } else if (direction === 'incoming') {
        return e.target_node_id === nodeId
      } else {
        return e.source_node_id === nodeId || e.target_node_id === nodeId
      }
    })
  }

  /**
   * Get edges by link type
   */
  function getEdgesByLinkType(linkType: string): Edge[] {
    return edges.value.filter((e) => e.link_type === linkType)
  }

  return {
    // State
    edges,
    loading,
    error,

    // Methods
    initialize,
    loadEdges,
    setNodeExistsCallback,
    getEdgesForNodes,
    createEdge,
    deleteEdge,
    restoreEdge,
    updateEdgeLinkType,
    updateEdgeColor,
    updateEdgeLabel,
    updateEdgeStoryline,
    updateEdgeDirected,
    cleanupOrphanEdges,
    deduplicateEdges,
    deduplicateEdgesLocal,
    cleanupOrphanEdgesDb,
    debugGetAllEdges,
    getEdge,
    findEdgeBetween,
    edgeExists,
    getEntityEdgesForNode,
    getEdgesByLinkType,
  }
})

export type { Edge, CreateEdgeInput }
