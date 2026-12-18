/**
 * Selection actions composable
 *
 * Handles select all and delete selected operations.
 */
import type { ComputedRef } from 'vue'
import type { Node, Edge } from '../../../types'

/**
 * Context for selection actions
 */
export interface UseSelectionActionsContext {
  /** Store functions */
  store: {
    getNode: (id: string) => Node | undefined
    get selectedNodeIds(): string[]
    set selectedNodeIds(ids: string[])
    /** Every edge of the open workspace, whichever layers are drawn */
    get graphEdges(): Edge[]
    /** Resolves to the ids the backend deleted */
    deleteNodes: (ids: string[]) => Promise<string[]>
  }
  /** Display nodes (respects neighborhood mode filtering) */
  displayNodes: ComputedRef<Array<{ id: string }>>
  /** Push deletion to undo stack */
  pushDeletionUndo: (nodes: Node[], edges: Edge[]) => void
}

/**
 * Return type for useSelectionActions
 */
export interface UseSelectionActionsReturn {
  /** Select all visible nodes (respects neighborhood mode) */
  selectAllNodes: () => void
  /** Delete selected nodes (or specified node IDs) with undo support */
  deleteSelectedNodes: (nodeIds?: string[]) => Promise<void>
}

/**
 * Composable for selection actions
 *
 * Provides select all and delete selected functionality.
 */
export function useSelectionActions(ctx: UseSelectionActionsContext): UseSelectionActionsReturn {
  const { store, displayNodes, pushDeletionUndo } = ctx

  /**
   * Select all visible nodes (respects neighborhood mode)
   */
  function selectAllNodes() {
    const nodeIds = displayNodes.value.map(n => n.id)
    store.selectedNodeIds.splice(0, store.selectedNodeIds.length, ...nodeIds)
  }

  /**
   * Delete selected nodes (or specified node IDs) with undo support
   */
  async function deleteSelectedNodes(nodeIds?: string[]) {
    const ids = nodeIds ?? [...store.selectedNodeIds]
    if (ids.length === 0) return

    // Group the edges by the nodes being deleted in one pass. Filtering every
    // edge once per node made the wait grow with the size of the workspace
    // rather than with the size of the selection
    const deleting = new Set(ids)
    const edgesByNode = new Map<string, Edge[]>()
    // Every edge, not only the drawn ones: an edge in a hidden layer is
    // deleted with its node and must come back with it
    for (const edge of store.graphEdges) {
      for (const endpoint of [edge.source_node_id, edge.target_node_id]) {
        if (!deleting.has(endpoint)) continue
        const existing = edgesByNode.get(endpoint)
        if (existing) existing.push(edge)
        else edgesByNode.set(endpoint, [edge])
        // A self-edge belongs to the node once, not twice
        if (edge.source_node_id === edge.target_node_id) break
      }
    }

    // Taken before the delete, recorded after it as one step for the nodes
    // the backend deleted (PRODUCT_DESIGN.md > Recording an undo step)
    const before = ids.map(id => store.getNode(id)).filter((n): n is Node => n !== undefined)
    const deleted = new Set(await store.deleteNodes(ids))
    const nodes = before.filter(n => deleted.has(n.id))
    // An edge between two deleted nodes is grouped under both
    pushDeletionUndo(nodes, [...new Set(nodes.flatMap(n => edgesByNode.get(n.id) ?? []))])
  }

  return {
    selectAllNodes,
    deleteSelectedNodes,
  }
}
