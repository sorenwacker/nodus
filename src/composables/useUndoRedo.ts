/**
 * Undo/Redo composable
 * Manages position, content, deletion, and creation undo/redo stacks
 */
import { ref } from 'vue'
import type { Node, Edge } from '../types'

interface PositionSnapshot {
  type: 'position'
  positions: Map<string, { x: number; y: number }>
}

interface ContentSnapshot {
  type: 'content'
  content: { nodeId: string; oldContent: string | null; oldTitle: string }
}

interface DeletionSnapshot {
  type: 'deletion'
  /** Every node one delete removed, and every edge they had */
  deletion: { nodes: Node[]; edges: Edge[] }
}

interface CreationSnapshot {
  type: 'creation'
  creation: {
    nodeIds: string[]
    /** The nodes themselves, so a redo can restore what an undo removed */
    nodes?: Node[]
  }
}

/**
 * Several nodes' content and titles as one step.
 *
 * A batch rewrite is one action to the user. Recording an entry per node would
 * mean pressing undo once per node to reverse one instruction
 * (PRODUCT_DESIGN.md > Recording an undo step).
 */
interface ContentsSnapshot {
  type: 'contents'
  contents: Map<string, { content: string | null; title: string }>
}

interface ColorSnapshot {
  type: 'color'
  colors: Map<string, string | null>
}

interface SizeSnapshot {
  type: 'size'
  sizes: Map<string, { width: number; height: number; x: number; y: number }>
}

interface StorylineNodesSnapshot {
  type: 'storyline-nodes'
  storylineId: string
  nodeIds: string[] // previous order of node IDs
}

export type UndoSnapshot = PositionSnapshot | ContentSnapshot | ContentsSnapshot | DeletionSnapshot | CreationSnapshot | ColorSnapshot | SizeSnapshot | StorylineNodesSnapshot

export interface UndoRedoStore {
  getNode: (id: string) => Node | undefined
  getFilteredNodes: () => Node[]
  updateNodePosition: (id: string, x: number, y: number) => Promise<void>
  updateNodeSize: (id: string, width: number, height: number) => Promise<void>
  updateNodeContent: (
    id: string,
    content: string,
    options?: { skipUndo?: boolean }
  ) => Promise<void>
  updateNodeTitle: (id: string, title: string, options?: { skipUndo?: boolean }) => Promise<void>
  updateNodeColor: (id: string, color: string | null) => Promise<void>
  restoreNode: (node: Node) => Promise<void>
  restoreEdge: (edge: Edge) => Promise<void>
  deleteNode: (id: string) => Promise<void>
  // Storyline operations
  getStorylineNodeIds?: (storylineId: string) => string[]
  reorderStorylineNodes?: (storylineId: string, nodeIds: string[]) => Promise<void>
}

export interface UseUndoRedoOptions {
  store: UndoRedoStore
  showToast: (message: string, type: 'error' | 'success' | 'info') => void
  maxUndo?: number
}

export function useUndoRedo(options: UseUndoRedoOptions) {
  const { store, showToast, maxUndo = 50 } = options

  const undoStack = ref<UndoSnapshot[]>([])
  const redoStack = ref<UndoSnapshot[]>([])

  function capturePositionSnapshot(): PositionSnapshot {
    const positions = new Map<string, { x: number; y: number }>()
    for (const node of store.getFilteredNodes()) {
      positions.set(node.id, { x: node.canvas_x, y: node.canvas_y })
    }
    return { type: 'position', positions }
  }

  function pushUndo() {
    const snapshot = capturePositionSnapshot()
    if (snapshot.positions.size === 0) {
      return // Don't push empty snapshots
    }
    undoStack.value.push(snapshot)
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  /**
   * Push a position snapshot with specific positions (for MCP undo integration)
   */
  function pushPositionUndo(positions: Map<string, { x: number; y: number }>) {
    if (positions.size === 0) return
    undoStack.value.push({
      type: 'position',
      positions: new Map(positions),
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function pushContentUndo(nodeId: string, oldContent: string | null, oldTitle: string) {
    undoStack.value.push({
      type: 'content',
      content: { nodeId, oldContent, oldTitle },
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  /** One delete is one step, however many nodes it removed (PRODUCT_DESIGN.md > Recording an undo step) */
  function pushDeletionUndo(nodes: Node[], edges: Edge[]) {
    if (nodes.length === 0) return
    // An edge between two deleted nodes is listed by both
    const uniqueEdges = [...new Map(edges.map(e => [e.id, e])).values()]
    undoStack.value.push({
      type: 'deletion',
      deletion: { nodes: nodes.map(n => ({ ...n })), edges: uniqueEdges.map(e => ({ ...e })) },
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function pushCreationUndo(nodeIds: string[]) {
    if (nodeIds.length === 0) return
    // Keep the nodes, not only their ids: undo soft-deletes them, and a redo
    // then has nothing to look up (PRODUCT_DESIGN.md > Redoing a delete or a
    // create)
    const nodes = nodeIds
      .map(id => store.getNode(id))
      .filter((n): n is Node => n !== undefined)
    undoStack.value.push({
      type: 'creation',
      creation: { nodeIds: [...nodeIds], nodes },
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function pushContentsUndo(
    entries: Array<{ nodeId: string; content: string | null; title: string }>
  ) {
    if (entries.length === 0) return
    const contents = new Map(entries.map(e => [e.nodeId, { content: e.content, title: e.title }]))
    undoStack.value.push({ type: 'contents', contents })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function pushColorUndo(nodeColors: Map<string, string | null>) {
    if (nodeColors.size === 0) return
    undoStack.value.push({
      type: 'color',
      colors: new Map(nodeColors),
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function pushSizeUndo(nodeSizes: Map<string, { width: number; height: number; x: number; y: number }>) {
    if (nodeSizes.size === 0) return
    undoStack.value.push({
      type: 'size',
      sizes: new Map(nodeSizes),
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function pushStorylineNodesUndo(storylineId: string, nodeIds: string[]) {
    undoStack.value.push({
      type: 'storyline-nodes',
      storylineId,
      nodeIds: [...nodeIds],
    })
    if (undoStack.value.length > maxUndo) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  async function undo() {
    if (undoStack.value.length === 0) {
      showToast('Nothing to undo', 'info')
      return
    }
    const snapshot = undoStack.value.pop()!

    if (snapshot.type === 'position') {
      redoStack.value.push(capturePositionSnapshot())
      for (const [id, pos] of snapshot.positions) {
        await store.updateNodePosition(id, pos.x, pos.y)
      }
      showToast('Undo position', 'info')
    } else if (snapshot.type === 'content') {
      const node = store.getNode(snapshot.content.nodeId)
      if (node) {
        // Save current state for redo
        redoStack.value.push({
          type: 'content',
          content: {
            nodeId: node.id,
            oldContent: node.markdown_content,
            oldTitle: node.title,
          },
        })
        // Restore old content
        await store.updateNodeContent(node.id, snapshot.content.oldContent || '', {
          skipUndo: true,
        })
        await store.updateNodeTitle(node.id, snapshot.content.oldTitle, { skipUndo: true })
        showToast('Undo content', 'info')
      }
    } else if (snapshot.type === 'deletion') {
      // Restore deleted node. The snapshot goes on the redo stack so the delete
      // can be repeated (PRODUCT_DESIGN.md > Redoing a delete or a create)
      const { nodes, edges } = snapshot.deletion
      redoStack.value.push({ type: 'deletion', deletion: { nodes, edges } })
      for (const node of nodes) {
        await store.restoreNode(node)
      }
      // Edges after every node, since an edge may join two of them
      for (const edge of edges) {
        // A refused edge is reported by the store; the others still return
        await store.restoreEdge(edge).catch(() => undefined)
      }
      showToast('Undo deletion', 'info')
    } else if (snapshot.type === 'creation') {
      // Delete created nodes (e.g., from PDF import)
      redoStack.value.push({ type: 'creation', creation: snapshot.creation })
      for (const nodeId of snapshot.creation.nodeIds) {
        await store.deleteNode(nodeId)
      }
      showToast(`Undo: deleted ${snapshot.creation.nodeIds.length} nodes`, 'info')
    } else if (snapshot.type === 'contents') {
      // Current state goes on the redo stack, then the recorded state applies
      const current = new Map<string, { content: string | null; title: string }>()
      for (const [id] of snapshot.contents) {
        const node = store.getNode(id)
        if (node) current.set(id, { content: node.markdown_content, title: node.title })
      }
      redoStack.value.push({ type: 'contents', contents: current })
      for (const [id, previous] of snapshot.contents) {
        // skipUndo: replaying a step must not record a new one
        await store.updateNodeContent(id, previous.content || '', { skipUndo: true })
        await store.updateNodeTitle(id, previous.title, { skipUndo: true })
      }
      showToast(`Undo: restored ${snapshot.contents.size} nodes`, 'info')
    } else if (snapshot.type === 'color') {
      // Save current colors for redo
      const currentColors = new Map<string, string | null>()
      for (const [id] of snapshot.colors) {
        const node = store.getNode(id)
        if (node) {
          currentColors.set(id, node.color_theme ?? null)
        }
      }
      redoStack.value.push({ type: 'color', colors: currentColors })
      // Restore old colors
      for (const [id, color] of snapshot.colors) {
        await store.updateNodeColor(id, color)
      }
      showToast('Undo color', 'info')
    } else if (snapshot.type === 'size') {
      // Save current sizes for redo
      const currentSizes = new Map<string, { width: number; height: number; x: number; y: number }>()
      for (const [id] of snapshot.sizes) {
        const node = store.getNode(id)
        if (node) {
          currentSizes.set(id, {
            width: node.width ?? 200,
            height: node.height ?? 100,
            x: node.canvas_x,
            y: node.canvas_y,
          })
        }
      }
      redoStack.value.push({ type: 'size', sizes: currentSizes })
      // Restore old sizes
      for (const [id, size] of snapshot.sizes) {
        await store.updateNodeSize(id, size.width, size.height)
        await store.updateNodePosition(id, size.x, size.y)
      }
      showToast('Undo resize', 'info')
    } else if (snapshot.type === 'storyline-nodes') {
      // Save current order for redo
      if (store.getStorylineNodeIds && store.reorderStorylineNodes) {
        const currentNodeIds = store.getStorylineNodeIds(snapshot.storylineId)
        redoStack.value.push({
          type: 'storyline-nodes',
          storylineId: snapshot.storylineId,
          nodeIds: currentNodeIds,
        })
        // Restore old order
        await store.reorderStorylineNodes(snapshot.storylineId, snapshot.nodeIds)
        showToast('Undo storyline reorder', 'info')
      }
    }
  }

  async function redo() {
    if (redoStack.value.length === 0) return
    const snapshot = redoStack.value.pop()!

    if (snapshot.type === 'position') {
      undoStack.value.push(capturePositionSnapshot())
      for (const [id, pos] of snapshot.positions) {
        await store.updateNodePosition(id, pos.x, pos.y)
      }
      showToast('Redo position', 'info')
    } else if (snapshot.type === 'content') {
      const node = store.getNode(snapshot.content.nodeId)
      if (node) {
        // Save current state for undo
        undoStack.value.push({
          type: 'content',
          content: {
            nodeId: node.id,
            oldContent: node.markdown_content,
            oldTitle: node.title,
          },
        })
        // Apply redo content
        await store.updateNodeContent(node.id, snapshot.content.oldContent || '', {
          skipUndo: true,
        })
        await store.updateNodeTitle(node.id, snapshot.content.oldTitle, { skipUndo: true })
        showToast('Redo content', 'info')
      }
    } else if (snapshot.type === 'deletion') {
      // Redo a delete: remove the node again, and put the snapshot back on the
      // undo stack so it can be restored once more
      const { nodes, edges } = snapshot.deletion
      undoStack.value.push({ type: 'deletion', deletion: { nodes, edges } })
      for (const node of nodes) {
        await store.deleteNode(node.id)
      }
      showToast('Redo deletion', 'info')
    } else if (snapshot.type === 'creation') {
      // Redo a create: bring the nodes back. Restore rather than create, so
      // the ids the snapshot refers to stay valid for a further undo
      undoStack.value.push({ type: 'creation', creation: snapshot.creation })
      for (const node of snapshot.creation.nodes ?? []) {
        await store.restoreNode(node)
      }
      showToast(`Redo: restored ${snapshot.creation.nodeIds.length} nodes`, 'info')
    } else if (snapshot.type === 'contents') {
      const current = new Map<string, { content: string | null; title: string }>()
      for (const [id] of snapshot.contents) {
        const node = store.getNode(id)
        if (node) current.set(id, { content: node.markdown_content, title: node.title })
      }
      undoStack.value.push({ type: 'contents', contents: current })
      for (const [id, next] of snapshot.contents) {
        await store.updateNodeContent(id, next.content || '', { skipUndo: true })
        await store.updateNodeTitle(id, next.title, { skipUndo: true })
      }
      showToast(`Redo: restored ${snapshot.contents.size} nodes`, 'info')
    } else if (snapshot.type === 'color') {
      // Save current colors for undo
      const currentColors = new Map<string, string | null>()
      for (const [id] of snapshot.colors) {
        const node = store.getNode(id)
        if (node) {
          currentColors.set(id, node.color_theme ?? null)
        }
      }
      undoStack.value.push({ type: 'color', colors: currentColors })
      // Apply redo colors
      for (const [id, color] of snapshot.colors) {
        await store.updateNodeColor(id, color)
      }
      showToast('Redo color', 'info')
    } else if (snapshot.type === 'size') {
      // Save current sizes for undo
      const currentSizes = new Map<string, { width: number; height: number; x: number; y: number }>()
      for (const [id] of snapshot.sizes) {
        const node = store.getNode(id)
        if (node) {
          currentSizes.set(id, {
            width: node.width ?? 200,
            height: node.height ?? 100,
            x: node.canvas_x,
            y: node.canvas_y,
          })
        }
      }
      undoStack.value.push({ type: 'size', sizes: currentSizes })
      // Apply redo sizes
      for (const [id, size] of snapshot.sizes) {
        await store.updateNodeSize(id, size.width, size.height)
        await store.updateNodePosition(id, size.x, size.y)
      }
      showToast('Redo resize', 'info')
    } else if (snapshot.type === 'storyline-nodes') {
      // Save current order for undo
      if (store.getStorylineNodeIds && store.reorderStorylineNodes) {
        const currentNodeIds = store.getStorylineNodeIds(snapshot.storylineId)
        undoStack.value.push({
          type: 'storyline-nodes',
          storylineId: snapshot.storylineId,
          nodeIds: currentNodeIds,
        })
        // Apply redo order
        await store.reorderStorylineNodes(snapshot.storylineId, snapshot.nodeIds)
        showToast('Redo storyline reorder', 'info')
      }
    }
  }

  function canUndo() {
    return undoStack.value.length > 0
  }

  function canRedo() {
    return redoStack.value.length > 0
  }

  function clear() {
    undoStack.value = []
    redoStack.value = []
  }

  return {
    undoStack,
    redoStack,
    pushUndo,
    pushPositionUndo,
    pushContentUndo,
    pushDeletionUndo,
    pushCreationUndo,
    pushContentsUndo,
    pushColorUndo,
    pushSizeUndo,
    pushStorylineNodesUndo,
    undo,
    redo,
    canUndo,
    canRedo,
    clear,
  }
}
