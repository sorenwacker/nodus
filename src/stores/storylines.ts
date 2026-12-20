import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { invoke, isTauri } from '../lib/tauri'
import { notifications$ } from '../composables/useNotifications'
import { storeLogger } from '../lib/logger'
import type { Storyline, CreateStorylineInput, Node, Edge } from '../types'

export interface StorylineStoreDeps {
  getCurrentWorkspaceId: () => string | null
  getEdges: () => Edge[]
  getNodes: () => Node[]
  createEdge: (data: { source_node_id: string; target_node_id: string; link_type: string; color?: string; storyline_id?: string }) => Promise<Edge>
  deleteEdge: (id: string) => Promise<void>
}

/**
 * Whether this storyline already chains the two nodes.
 *
 * The check must include the storyline: matching source and target alone let
 * any existing edge - a wikilink, a `supports` edge the user drew - suppress
 * the chain edge, leaving a gap in the sequence the reader walks
 * (PRODUCT_DESIGN.md > Storyline chain edges).
 */
function storylineLinks(
  edges: Edge[],
  storylineId: string,
  nodeA: string,
  nodeB: string
): boolean {
  return edges.some(
    e =>
      e.storyline_id === storylineId &&
      ((e.source_node_id === nodeA && e.target_node_id === nodeB) ||
        (e.source_node_id === nodeB && e.target_node_id === nodeA))
  )
}

export const useStorylinesStore = defineStore('storylines', () => {
  // State
  const storylines = ref<Storyline[]>([])
  const storylineNodes = ref<Map<string, string[]>>(new Map())
  const storylineNodesVersion = ref(0)

  // Dependencies - set via initialize
  let deps: StorylineStoreDeps | null = null

  function setDependencies(d: StorylineStoreDeps) {
    deps = d
  }

  // Computed
  const filteredStorylines = computed(() => {
    if (!deps) return storylines.value
    const workspaceId = deps.getCurrentWorkspaceId()
    return storylines.value.filter(s =>
      s.workspace_id === workspaceId || (!s.workspace_id && !workspaceId)
    )
  })

  // Load storylines for current workspace
  async function loadStorylines(): Promise<void> {
    if (!deps) return
    try {
      const fetched = await invoke<Storyline[]>('get_storylines', {
        workspaceId: deps.getCurrentWorkspaceId()
      })
      storylines.value = fetched
      storeLogger.debug(`Loaded ${fetched.length} storylines`)

      const newMap = new Map<string, string[]>()
      for (const storyline of fetched) {
        try {
          const nodeData = await invoke<{ id: string }[]>('get_storyline_nodes', {
            storylineId: storyline.id
          })
          newMap.set(storyline.id, nodeData.map(n => n.id))
        } catch {
          newMap.set(storyline.id, [])
        }
      }
      storylineNodes.value = newMap
      storylineNodesVersion.value++
    } catch (e) {
      storeLogger.error('Failed to load storylines:', e)
    }
  }

  /**
   * Create a storyline.
   *
   * `workspaceId` names the workspace explicitly, for a caller that is not the
   * open one: an MCP connection scoped to another workspace wrote its
   * storylines into whichever the user had open
   * (PRODUCT_DESIGN.md > Workspace scoping for MCP connections).
   */
  async function createStoryline(
    title: string,
    description?: string,
    color?: string,
    workspaceId?: string | null
  ): Promise<Storyline> {
    if (!deps) throw new Error('Storylines store not initialized')
    const target = workspaceId !== undefined ? workspaceId : deps.getCurrentWorkspaceId()
    const input: CreateStorylineInput = {
      title,
      description,
      color,
      workspace_id: target || undefined,
    }

    try {
      const storyline = await invoke<Storyline>('create_storyline', { input })
      storylines.value.push(storyline)
      storylineNodes.value.set(storyline.id, [])
      storeLogger.info(`Created storyline: ${title}`)
      return storyline
    } catch (e) {
      storeLogger.error('Failed to create storyline:', e)
      throw e
    }
  }

  /**
   * Update a storyline. A changed colour recolours the storyline's edges, so
   * every caller - the panel and the MCP tool - gets the same result
   * (PRODUCT_DESIGN.md > Storyline colour).
   */
  async function updateStoryline(id: string, title: string, description?: string, color?: string): Promise<void> {
    const storyline = storylines.value.find(s => s.id === id)
    const previousColor = storyline?.color ?? null
    try {
      await invoke('update_storyline', { id, title, description, color })
    } catch (e) {
      storeLogger.error('Failed to update storyline:', e)
      throw e
    }
    if (storyline) {
      storyline.title = title
      storyline.description = description || null
      storyline.color = color || null
      storyline.updated_at = Date.now()
    }
    if ((color || null) !== previousColor) {
      await recolourStorylineEdges(id, color || null)
    }
  }

  /** Persist a user-chosen storyline order (overview and timelines follow it) */
  async function reorderStorylines(ids: string[]): Promise<void> {
    const byId = new Map(storylines.value.map(s => [s.id, s]))
    const reordered = ids
      .map(id => byId.get(id))
      .filter((s): s is Storyline => s !== undefined)
    const rest = storylines.value.filter(s => !ids.includes(s.id))
    storylines.value = [...reordered, ...rest]
    try {
      await invoke('reorder_storylines', { ids })
    } catch (e) {
      storeLogger.error('Failed to persist storyline order:', e)
    }
  }

  async function deleteStoryline(id: string): Promise<void> {
    try {
      await invoke('delete_storyline', { id })
      storylines.value = storylines.value.filter(s => s.id !== id)
      storylineNodes.value.delete(id)
      storeLogger.info(`Deleted storyline: ${id}`)
    } catch (e) {
      storeLogger.error('Failed to delete storyline:', e)
      throw e
    }
  }

  async function addNodeToStoryline(storylineId: string, nodeId: string, position?: number): Promise<void> {
    if (!deps) throw new Error('Storylines store not initialized')
    try {
      await invoke('add_node_to_storyline', { storylineId, nodeId, position })

      const storyline = storylines.value.find(s => s.id === storylineId)
      const edgeColor = storyline?.color || undefined

      const nodeIds = [...(storylineNodes.value.get(storylineId) || [])]
      const insertPosition = position ?? nodeIds.length

      // If inserting in middle, delete old edge between prev and next
      if (position !== undefined && position > 0 && position < nodeIds.length) {
        const prevNodeId = nodeIds[position - 1]
        const nextNodeId = nodeIds[position]
        const oldEdge = deps.getEdges().find(
          e => e.storyline_id === storylineId &&
               ((e.source_node_id === prevNodeId && e.target_node_id === nextNodeId) ||
                (e.source_node_id === nextNodeId && e.target_node_id === prevNodeId))
        )
        if (oldEdge) {
          await deps.deleteEdge(oldEdge.id)
        }
      }

      // Create edge from previous node (skip if same node to prevent self-loop)
      if (insertPosition > 0) {
        const prevNodeId = nodeIds[insertPosition - 1]
        if (prevNodeId !== nodeId) {
          const edgeExists = storylineLinks(deps.getEdges(), storylineId, prevNodeId, nodeId)
          if (!edgeExists) {
            await deps.createEdge({ source_node_id: prevNodeId, target_node_id: nodeId, link_type: 'related', color: edgeColor, storyline_id: storylineId })
          }
        }
      }

      // If inserting in middle, create edge to next node (skip if same node)
      if (position !== undefined && position < nodeIds.length) {
        const nextNodeId = nodeIds[position]
        if (nextNodeId !== nodeId) {
          const edgeExists = storylineLinks(deps.getEdges(), storylineId, nodeId, nextNodeId)
          if (!edgeExists) {
            await deps.createEdge({ source_node_id: nodeId, target_node_id: nextNodeId, link_type: 'related', color: edgeColor, storyline_id: storylineId })
          }
        }
      }

      // Update local cache
      if (position !== undefined) {
        nodeIds.splice(position, 0, nodeId)
      } else {
        nodeIds.push(nodeId)
      }

      const newMap = new Map(storylineNodes.value)
      newMap.set(storylineId, nodeIds)
      storylineNodes.value = newMap
      storeLogger.debug(`Added node ${nodeId} to storyline ${storylineId}`)
    } catch (e) {
      storeLogger.error('Failed to add node to storyline:', e)
      throw e
    }
  }

  async function removeNodeFromStoryline(storylineId: string, nodeId: string): Promise<void> {
    if (!deps) throw new Error('Storylines store not initialized')
    try {
      // The backend removes the node first; the chain edges change only once it
      // has (PRODUCT_DESIGN.md > Storyline chain edges)
      await invoke('remove_node_from_storyline', { storylineId, nodeId })

      const nodeIds = storylineNodes.value.get(storylineId) || []
      const nodeIndex = nodeIds.indexOf(nodeId)

      const storyline = storylines.value.find(s => s.id === storylineId)
      const edgeColor = storyline?.color || undefined

      // Delete edges belonging to this storyline that involve this node
      const storylineEdges = deps.getEdges().filter(
        e => e.storyline_id === storylineId &&
             (e.source_node_id === nodeId || e.target_node_id === nodeId)
      )
      for (const edge of storylineEdges) {
        await deps.deleteEdge(edge.id)
      }

      // If node was in the middle, reconnect prev and next
      if (nodeIndex > 0 && nodeIndex < nodeIds.length - 1) {
        const prevNodeId = nodeIds[nodeIndex - 1]
        const nextNodeId = nodeIds[nodeIndex + 1]
        const edgeExists = storylineLinks(deps.getEdges(), storylineId, prevNodeId, nextNodeId)
        if (!edgeExists) {
          await deps.createEdge({ source_node_id: prevNodeId, target_node_id: nextNodeId, link_type: 'related', color: edgeColor, storyline_id: storylineId })
        }
      }

      const newMap = new Map(storylineNodes.value)
      newMap.set(storylineId, nodeIds.filter(id => id !== nodeId))
      storylineNodes.value = newMap
      storeLogger.debug(`Removed node ${nodeId} from storyline ${storylineId}`)
    } catch (e) {
      storeLogger.error('Failed to remove node from storyline:', e)
      throw e
    }
  }

  async function reorderStorylineNodes(storylineId: string, nodeIds: string[]): Promise<void> {
    if (!deps) throw new Error('Storylines store not initialized')

    // Update local state first (optimistic update)
    const stored = storylineNodes.value.get(storylineId)
    const newMap = new Map(storylineNodes.value)
    newMap.set(storylineId, [...nodeIds])
    storylineNodes.value = newMap
    storylineNodesVersion.value++

    try {
      await invoke('reorder_storyline_nodes', { storylineId, nodeIds })
    } catch (e) {
      storeLogger.error('Failed to persist storyline reorder:', e)
      // The storyline shows what is stored; only the browser build, which
      // has no backend, keeps the order locally
      // (PRODUCT_DESIGN.md > A write the backend refused)
      if (isTauri()) {
        const reverted = new Map(storylineNodes.value)
        if (stored) reverted.set(storylineId, stored)
        else reverted.delete(storylineId)
        storylineNodes.value = reverted
        storylineNodesVersion.value++
        const title = storylines.value.find(s => s.id === storylineId)?.title ?? storylineId
        notifications$.error(`Could not reorder "${title}": ${e}`)
        return
      }
    }

    // Update edges separately - don't let edge failures affect the reorder
    try {
      const storyline = storylines.value.find(s => s.id === storylineId)
      const edgeColor = storyline?.color || undefined

      // Delete all old edges belonging to this storyline
      const oldStorylineEdges = deps.getEdges().filter(e => e.storyline_id === storylineId)
      for (const edge of oldStorylineEdges) {
        try {
          await deps.deleteEdge(edge.id)
        } catch {
          // Ignore individual edge deletion failures
        }
      }

      // Create edges between consecutive nodes
      for (let i = 0; i < nodeIds.length - 1; i++) {
        try {
          await deps.createEdge({ source_node_id: nodeIds[i], target_node_id: nodeIds[i + 1], link_type: 'related', color: edgeColor, storyline_id: storylineId })
        } catch {
          // Ignore individual edge creation failures
        }
      }

      storeLogger.debug(`Reordered nodes in storyline ${storylineId}`)
    } catch (e) {
      storeLogger.error('Failed to update storyline edges:', e)
      // Don't throw - the reorder itself succeeded
    }
  }

  async function getStorylineNodes(storylineId: string): Promise<Node[]> {
    try {
      const nodeData = await invoke<Node[]>('get_storyline_nodes', { storylineId })
      const newMap = new Map(storylineNodes.value)
      newMap.set(storylineId, nodeData.map(n => n.id))
      storylineNodes.value = newMap
      storylineNodesVersion.value++
      await repairStorylineEdges(storylineId)
      return nodeData
    } catch (e) {
      storeLogger.error('Failed to get storyline nodes:', e)
      throw e
    }
  }

  function getStorylinesForNode(nodeId: string): Storyline[] {
    return storylines.value.filter(s => {
      const nodeIds = storylineNodes.value.get(s.id)
      return nodeIds?.includes(nodeId)
    })
  }

  function getStorylineNodeIds(storylineId: string): string[] {
    return storylineNodes.value.get(storylineId) || []
  }

  async function repairStorylineEdges(storylineId: string): Promise<void> {
    if (!deps) return
    try {
      const nodeIds = storylineNodes.value.get(storylineId) || []
      if (nodeIds.length < 2) return

      const storyline = storylines.value.find(s => s.id === storylineId)
      const edgeColor = storyline?.color || undefined

      const expectedPairs = new Set<string>()
      for (let i = 0; i < nodeIds.length - 1; i++) {
        const pair = [nodeIds[i], nodeIds[i + 1]].sort().join(':')
        expectedPairs.add(pair)
      }

      // Delete orphan edges
      const storylineEdges = deps.getEdges().filter(e => e.storyline_id === storylineId)
      for (const edge of storylineEdges) {
        const pair = [edge.source_node_id, edge.target_node_id].sort().join(':')
        if (!expectedPairs.has(pair)) {
          await deps.deleteEdge(edge.id)
          storeLogger.debug(`Deleted orphan storyline edge ${edge.id}`)
        }
      }

      // Create missing edges
      for (let i = 0; i < nodeIds.length - 1; i++) {
        const sourceId = nodeIds[i]
        const targetId = nodeIds[i + 1]
        const edgeExists = deps.getEdges().some(
          e => e.storyline_id === storylineId &&
               ((e.source_node_id === sourceId && e.target_node_id === targetId) ||
                (e.source_node_id === targetId && e.target_node_id === sourceId))
        )
        if (!edgeExists) {
          await deps.createEdge({ source_node_id: sourceId, target_node_id: targetId, link_type: 'related', color: edgeColor, storyline_id: storylineId })
          storeLogger.debug(`Created missing storyline edge ${sourceId} -> ${targetId}`)
        }
      }
    } catch (e) {
      storeLogger.error('Failed to repair storyline edges:', e)
    }
  }

  /**
   * Give every edge of a storyline its colour. Every edge is attempted; an
   * edge the backend refused keeps its old colour, and the refusals are
   * reported together afterwards.
   */
  async function recolourStorylineEdges(storylineId: string, color: string | null): Promise<void> {
    if (!deps) return
    const failed: string[] = []
    for (const edge of deps.getEdges().filter(e => e.storyline_id === storylineId)) {
      try {
        await invoke('update_edge_color', { id: edge.id, color })
        edge.color = color
      } catch (e) {
        storeLogger.error(`Failed to update edge color for ${edge.id}:`, e)
        failed.push(edge.id)
      }
    }
    if (failed.length > 0) {
      throw new Error(`Could not recolour ${failed.length} storyline edge(s): ${failed.join(', ')}`)
    }
  }

  return {
    // State
    storylines,
    storylineNodes,
    storylineNodesVersion,

    // Computed
    filteredStorylines,

    // Methods
    setDependencies,
    loadStorylines,
    createStoryline,
    updateStoryline,
    deleteStoryline,
    reorderStorylines,
    addNodeToStoryline,
    removeNodeFromStoryline,
    reorderStorylineNodes,
    getStorylineNodes,
    getStorylineNodeIds,
    getStorylinesForNode,
    repairStorylineEdges,
  }
})

export type { Storyline }
