/**
 * Node CRUD operations for the nodes store
 */

import type { Ref } from 'vue'
import { isColorValue } from '../../lib/colorValue'
import { syncWikilinks } from './wikilinkSync'
import { invoke, isTauri } from '../../lib/tauri'
import { storeLogger } from '../../lib/logger'
import { notifications$ } from '../../composables/useNotifications'
import { asOneUndoStep, recordContentBefore, type UndoGroup } from './undoRecorder'
import { generateShortId } from '../../lib/ids'
import { planTagChange } from '../../lib/tagSync'

/**
 * Removes the edges of tags a node has withdrawn, and any tag node left with
 * nothing pointing at it.
 */
export type TagCleanup = (nodeId: string, removedTags: string[]) => Promise<void>
import { extractWikilinks } from '../../lib/contentParser'
import { clampCoord, clampNodeSize } from '../../lib/geometry'
import type {
  Node,
  Edge,
  CreateNodeInput,
  CreateEdgeInput,
  NodeStoreDependencies,
} from './types'
import { findNodeByTitle } from './state'

/**
 * Whether a save of this node was meant to reach a file.
 *
 * True only for a node backed by a file in a workspace that syncs to a vault:
 * everywhere else the backend updating the database alone is the normal case,
 * and a warning would be noise (PRODUCT_DESIGN.md > A save that does not reach
 * the vault).
 */
function expectsFileWrite(deps: NodeStoreDependencies, node: Node): boolean {
  return !!node.file_path && !!deps.workspaceStore.currentWorkspace?.sync_enabled
}

/** Say that the database has the edit and the vault does not. */
function reportVaultWriteMissed(node: Node, detail: string): void {
  notifications$.error(
    `Saved to Nodus only: "${node.title}"`,
    `${detail}. The canvas holds your edit; the vault copy is behind.`
  )
}

/**
 * Store a change to a node before it is shown. A refusal is reported, naming
 * the node, and rethrown, so the canvas and the caller both see that nothing
 * changed (PRODUCT_DESIGN.md > A write the backend refused).
 */
async function storeNodeChange<T>(node: Node, what: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (e) {
    storeLogger.error(`Failed to ${what} of ${node.id}:`, e)
    notifications$.error(`Could not ${what} of "${node.title}"`, String(e))
    throw e
  }
}

/**
 * Store a move or resize that is already shown, since it follows the pointer.
 * A refusal puts the node's geometry back and is reported. It is not
 * rethrown: drags and layouts do not wait for these writes.
 */
async function storeShownGeometry(
  deps: NodeStoreDependencies,
  node: Node,
  before: Pick<Node, 'canvas_x' | 'canvas_y' | 'width' | 'height'>,
  what: string,
  write: () => Promise<unknown>
): Promise<void> {
  try {
    await write()
  } catch (e) {
    Object.assign(node, before)
    deps.state.nodeLayoutVersion.value++
    storeLogger.error(`Failed to ${what} of ${node.id}:`, e)
    notifications$.error(`Could not ${what} of "${node.title}"`, String(e))
  }
}

/**
 * Update node position
 */
export async function updateNodePosition(
  deps: NodeStoreDependencies,
  id: string,
  x: number,
  y: number,
  options?: { skipLayoutTrigger?: boolean; skipPersist?: boolean }
): Promise<void> {
  const { state } = deps
  const node = state.nodes.value.find(n => n.id === id)
  // A pinned card keeps its position (PRODUCT_DESIGN.md > Pinned cards)
  if (node && !node.is_pinned) {
    const finalX = clampCoord(x)
    const finalY = clampCoord(y)
    const before = { canvas_x: node.canvas_x, canvas_y: node.canvas_y, width: node.width, height: node.height }

    node.canvas_x = finalX
    node.canvas_y = finalY
    node.updated_at = Date.now()
    // Skip layout trigger during drag for performance - caller should trigger once at drag end
    if (!options?.skipLayoutTrigger) {
      state.nodeLayoutVersion.value++
    }
    // Skip the backend write during a live drag (one IPC + DB write per
    // pointermove per node otherwise). The caller flushes final positions with
    // persistNodePosition on pointerup.
    if (options?.skipPersist) return
    await storeShownGeometry(deps, node, before, 'save the position', () =>
      invoke('update_node_position', { id, x: finalX, y: finalY })
    )
  }
}

/**
 * Move many nodes in memory at once, for one animation frame: one lookup map
 * and one layout version change, however many nodes move
 * (PRODUCT_DESIGN.md > Persisting animated positions).
 */
export function setNodePositionsInMemory(
  deps: NodeStoreDependencies,
  positions: Map<string, { x: number; y: number }>
): void {
  const { state } = deps
  let moved = false
  for (const node of state.nodes.value) {
    const pos = positions.get(node.id)
    if (!pos || node.is_pinned) continue
    node.canvas_x = clampCoord(pos.x)
    node.canvas_y = clampCoord(pos.y)
    moved = true
  }
  if (moved) state.nodeLayoutVersion.value++
}

/**
 * Give a card a dashed border, or a solid one with null
 * (PRODUCT_DESIGN.md > Card border style).
 */
export async function setNodeBorderStyle(deps: NodeStoreDependencies, id: string, style: 'dashed' | null): Promise<void> {
  const node = deps.state.nodes.value.find(n => n.id === id)
  if (!node) return
  await storeNodeChange(node, 'change the border', () => invoke('update_node_border_style', { id, style }))
  node.border_style = style
  node.updated_at = Date.now()
}

/**
 * Pin or unpin a card. Pinned, it keeps its position through every layout,
 * physics and drag until it is unpinned (PRODUCT_DESIGN.md > Pinned cards).
 */
export async function setNodePinned(deps: NodeStoreDependencies, id: string, pinned: boolean): Promise<void> {
  const node = deps.state.nodes.value.find(n => n.id === id)
  if (!node || !!node.is_pinned === pinned) return
  await storeNodeChange(node, pinned ? 'pin' : 'unpin', () => invoke('update_node_pinned', { id, pinned }))
  node.is_pinned = pinned
  node.updated_at = Date.now()
  deps.state.nodeLayoutVersion.value++
}

/**
 * Persist a node's current in-memory position to the backend. Used to flush
 * positions after a drag that ran with skipPersist.
 */
export async function persistNodePosition(
  deps: NodeStoreDependencies,
  id: string
): Promise<void> {
  const { state } = deps
  const node = state.nodes.value.find(n => n.id === id)
  if (!node) return
  try {
    await invoke('update_node_position', { id, x: node.canvas_x, y: node.canvas_y })
  } catch (e) {
    console.error('Failed to persist position:', e)
  }
}

/**
 * Manually trigger layout version update (call after drag ends)
 */
export function triggerLayoutUpdate(nodeLayoutVersion: Ref<number>): void {
  nodeLayoutVersion.value++
}

/**
 * Update node size with optional push of overlapping nodes
 */
export async function updateNodeSize(
  deps: NodeStoreDependencies,
  id: string,
  width: number,
  height: number,
  pushOthers: boolean,
  layoutComposable?: { pushOverlappingNodes: (node: Node) => void }
): Promise<void> {
  const { state } = deps
  const node = state.nodes.value.find(n => n.id === id)
  if (node) {
    const clampedWidth = clampNodeSize(width)
    const clampedHeight = clampNodeSize(height)
    // Measurement paths call this with the size the node already has. Writing
    // it anyway bumped nodeLayoutVersion, and that version is the signal every
    // edge-routing cache keys on - so a no-op "resize" re-routed ~1,000 edges
    // and re-saved the node for a change of nothing.
    if (
      Math.abs((node.width ?? 0) - clampedWidth) < 0.5 &&
      Math.abs((node.height ?? 0) - clampedHeight) < 0.5
    ) {
      return
    }
    const before = { canvas_x: node.canvas_x, canvas_y: node.canvas_y, width: node.width, height: node.height }
    node.width = clampedWidth
    node.height = clampedHeight
    node.updated_at = Date.now()
    state.nodeLayoutVersion.value++ // Trigger edge re-routing

    // Push overlapping nodes away using layout composable
    if (pushOthers && layoutComposable) {
      layoutComposable.pushOverlappingNodes(node)
    }

    await storeShownGeometry(deps, node, before, 'save the size', () =>
      invoke('update_node_size', { id, width: clampedWidth, height: clampedHeight })
    )
  }
}

/**
 * Check if node's file has changed and refresh content if needed
 */
export async function refreshNodeFromFile(
  nodes: Ref<Node[]>,
  id: string
): Promise<boolean> {
  const node = nodes.value.find(n => n.id === id)
  if (!node || !node.file_path) return false

  try {
    const content = await invoke<string>('read_file_content', { path: node.file_path })
    if (content !== node.markdown_content) {
      node.markdown_content = content
      node.updated_at = Date.now()
      const newChecksum = await invoke<string | null>('update_node_content', { id, content })
      if (newChecksum) node.checksum = newChecksum
      return true
    }
  } catch (e) {
    const errorMsg = String(e)
    if (errorMsg.includes('No such file') || errorMsg.includes('not found')) {
      node.file_path = null
      node.checksum = null
      node.updated_at = Date.now()
      try { await invoke('update_node_file_path', { id, filePath: '' }) } catch { /* ignore */ }
    } else {
      storeLogger.error('Failed to read file:', e)
    }
  }
  return false
}

/**
 * Update node content with tag extraction and wikilink sync
 */
export async function updateNodeContent(
  deps: NodeStoreDependencies,
  id: string,
  content: string,
  tagNodesComposable?: { createTagEdges: (nodeId: string, tags: string[]) => Promise<void> },
  createEdgeFn?: (data: CreateEdgeInput) => Promise<Edge>,
  options?: {
    /** Set only by undo and redo, which must not record their own replay */
    skipUndo?: boolean
    /**
     * Set only by deleting a wikilink edge: the edge is being deleted, and a
     * re-sync of the rewritten text would race that delete
     */
    skipWikilinkSync?: boolean
    /** Names the writer for the node's history; only a restore sets it */
    source?: string
    /** The action this write is part of; without one it is its own undo step */
    undoGroup?: UndoGroup
  },
  tagCleanup?: TagCleanup
): Promise<void> {
  const { state, edgesStore } = deps

  // Remove trailing whitespace from each line, then trim the whole content
  const trimmedContent = content
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')
    .trim()
  const node = state.nodes.value.find(n => n.id === id)
  if (node) {
    // Recorded here, not by the caller. Every write reaches this function, so a
    // writer cannot forget (PRODUCT_DESIGN.md > Recording an undo step)
    if (!options?.skipUndo && node.markdown_content !== trimmedContent) {
      recordContentBefore({
        nodeId: node.id,
        content: node.markdown_content,
        title: node.title,
      }, options?.undoGroup)
    }

    // Read before the write below overwrites it: the tags a body withdraws can
    // only be known by comparing it with the body it replaces
    const previousContent = node.markdown_content

    node.markdown_content = trimmedContent
    node.updated_at = Date.now()
    try {
      const newChecksum = await invoke<string | null>('update_node_content', {
        id,
        content: trimmedContent,
        source: options?.source,
      })
      // Update checksum if file was written (prevents watcher reload loop)
      if (newChecksum) {
        node.checksum = newChecksum
      } else if (expectsFileWrite(deps, node)) {
        // The backend updated the database alone. The edit is not lost, but the
        // vault copy is now behind, and the next external change to that file
        // would replace the newer text with the older
        // (PRODUCT_DESIGN.md > A save that does not reach the vault)
        reportVaultWriteMissed(node, 'The vault file was not written')
      }
    } catch (e) {
      storeLogger.error('Failed to update content:', e)
      if (expectsFileWrite(deps, node)) {
        reportVaultWriteMissed(node, String(e))
      }
    }

    await extractAndPersistHashtags(node, trimmedContent, tagNodesComposable, previousContent, tagCleanup)

    // Sync wikilink edges through the backend engine, whose resolver also
    // handles folder/note path links and #section anchors. A backend that
    // fails leaves the edges alone; only the absence of a backend falls back
    // to the title-only resolver (PRODUCT_DESIGN.md > Syncing wikilink edges)
    if (!options?.skipWikilinkSync) {
      await syncWikilinks(id, trimmedContent, {
        reloadEdges: () => edgesStore.loadEdges(deps.workspaceStore.currentWorkspaceId),
        localFallback: () => syncWikilinkEdgesLocal(deps, id, trimmedContent, createEdgeFn),
      })
    }
  }
}

/**
 * Extract hashtags from content, merge them into the node's tags, persist the
 * result, and create tag nodes when the setting is enabled. Shared by content
 * updates and node creation so both paths produce the same tags.
 */
async function extractAndPersistHashtags(
  node: Node,
  content: string,
  tagNodesComposable?: { createTagEdges: (nodeId: string, tags: string[]) => Promise<void> },
  previousContent?: string | null,
  tagCleanup?: TagCleanup
): Promise<void> {
  let existingTags: string[] = []
  if (node.tags) {
    try {
      const parsed = JSON.parse(node.tags)
      existingTags = Array.isArray(parsed) ? parsed : []
    } catch {
      // Malformed JSON in tags field - reset to empty array
      storeLogger.warn(`Invalid JSON in tags for node ${node.id}, resetting`)
      existingTags = []
    }
  }

  // What the body gives it takes away: a tag the previous body carried and the
  // new one does not is withdrawn, while a tag added from a card's chips was
  // never in the body and survives (docs/content/features.md > Tags).
  const change = planTagChange(previousContent, content, existingTags)
  const unchanged =
    change.added.length === 0 &&
    change.removed.length === 0 &&
    change.tags.length === existingTags.length
  if (unchanged) return

  node.tags = JSON.stringify(change.tags)
  try {
    await invoke('update_node_tags', { id: node.id, tags: change.tags })
  } catch (e) {
    console.error('Failed to update tags:', e)
  }

  // A #tag in the text always gets its tag node and edge. Whether those are
  // drawn is a view question, answered by the tag filter, and a view control
  // must not decide whether data exists (docs/content/features.md > Tags).
  if (tagNodesComposable && change.added.length > 0) {
    try {
      await tagNodesComposable.createTagEdges(node.id, change.added)
    } catch (e) {
      console.error('Failed to create tag edges:', e)
    }
  }

  if (tagCleanup && change.removed.length > 0) {
    try {
      await tagCleanup(node.id, change.removed)
    } catch (e) {
      console.error('Failed to remove tag edges:', e)
    }
  }
}

/**
 * Local wikilink edge diff used when no backend is available.
 * Resolves links by exact title only.
 */
async function syncWikilinkEdgesLocal(
  deps: NodeStoreDependencies,
  id: string,
  content: string,
  createEdgeFn?: (data: CreateEdgeInput) => Promise<Edge>
): Promise<void> {
  const { state, edgesStore, computed } = deps
  const links = extractWikilinks(content)

  // Build set of target node IDs from current wikilinks
  const currentTargetIds = new Set<string>()
  for (const linkTitle of links) {
    const targetNode = findNodeByTitle(state.nodes.value, linkTitle)
    if (targetNode && targetNode.id !== id) {
      currentTargetIds.add(targetNode.id)
    }
  }

  // Find existing wikilink edges from this node
  const existingWikilinkEdges = computed.edges.value.filter(e =>
    e.source_node_id === id && e.link_type === 'wikilink'
  )

  // Delete edges that no longer have corresponding wikilinks
  for (const edge of existingWikilinkEdges) {
    if (!currentTargetIds.has(edge.target_node_id)) {
      await edgesStore.deleteEdge(edge.id)
    }
  }

  // Create edges for new wikilinks (or make existing reverse edges non-directional)
  for (const targetId of currentTargetIds) {
    // Check if edge already exists in this direction
    const existsForward = computed.edges.value.some(e =>
      e.source_node_id === id &&
      e.target_node_id === targetId &&
      e.link_type === 'wikilink'
    )
    if (existsForward) continue

    // Check if reverse edge exists (target→source)
    const reverseEdge = computed.edges.value.find(e =>
      e.source_node_id === targetId &&
      e.target_node_id === id &&
      e.link_type === 'wikilink'
    )

    if (reverseEdge) {
      // Reverse edge exists - make it non-directional instead of creating duplicate
      if (reverseEdge.directed !== false) {
        await edgesStore.updateEdgeDirected(reverseEdge.id, false)
      }
    } else if (createEdgeFn) {
      // No edge in either direction - create new one
      await createEdgeFn({
        source_node_id: id,
        target_node_id: targetId,
        link_type: 'wikilink',
      })
    }
  }
}

/**
 * Replace a node's tags (used by the tag editors and MCP)
 */
export async function updateNodeTags(
  nodes: Ref<Node[]>,
  id: string,
  tags: string[]
): Promise<void> {
  const node = nodes.value.find(n => n.id === id)
  if (!node) return
  await storeNodeChange(node, 'change the tags', () => invoke('update_node_tags', { id, tags }))
  node.tags = JSON.stringify(tags)
  node.updated_at = Date.now()
}

/** What the backend answers a rename with */
interface TitleUpdate {
  filePath: string | null
  relinked: Array<{ id: string; content: string }>
}

/**
 * Update node title.
 *
 * The backend renames the node's vault file and rewrites the links to the
 * node in the notes linking to it; the title and those notes form one undo
 * step (features.md > Wikilink Edges).
 */
export async function updateNodeTitle(
  nodes: Ref<Node[]>,
  id: string,
  title: string,
  options?: { skipUndo?: boolean; source?: string; undoGroup?: UndoGroup }
): Promise<void> {
  const trimmedTitle = title.trim()
  const node = nodes.value.find(n => n.id === id)
  if (!node) return
  const record = (n: Node, group: UndoGroup) => {
    if (!options?.skipUndo) recordContentBefore({ nodeId: n.id, content: n.markdown_content, title: n.title }, group)
  }
  // Stored before it is shown or recorded: a refused rename leaves the title
  // and the undo stack as they were
  const update = await storeNodeChange(node, 'rename', () =>
    invoke<TitleUpdate>('update_node_title', { id, title: trimmedTitle, source: options?.source })
  )
  await asOneUndoStep(async group => {
    if (node.title !== trimmedTitle) record(node, group)
    node.title = trimmedTitle
    node.updated_at = Date.now()
    if (update.filePath) node.file_path = update.filePath
    for (const { id: linkerId, content } of update.relinked) {
      const linker = nodes.value.find(n => n.id === linkerId)
      if (!linker) continue
      record(linker, group)
      linker.markdown_content = content
      linker.updated_at = Date.now()
    }
  }, options?.undoGroup)
}

/**
 * Update node color
 */
export async function updateNodeColor(
  nodes: Ref<Node[]>,
  id: string,
  color: string | null
): Promise<void> {
  const node = nodes.value.find(n => n.id === id)
  if (node) {
    // Only a colour value is stored; anything else leaves the card without a
    // background (PRODUCT_DESIGN.md > A node's colour is a colour or nothing)
    const stored = color && isColorValue(color) ? color : null
    await storeNodeChange(node, 'change the colour', () => invoke('update_node_color', { id, color: stored }))
    node.color_theme = stored
    node.updated_at = Date.now()
  }
}

/**
 * Reset the nodes whose stored colour is not a colour value.
 *
 * Args:
 *   nodes: The loaded nodes, corrected in place.
 *
 * Returns:
 *   The number of nodes reset. None on a vault already consistent.
 */
export async function resetInvalidNodeColors(nodes: Ref<Node[]>): Promise<number> {
  const invalid = nodes.value.filter(n => n.color_theme && !isColorValue(n.color_theme))
  for (const node of invalid) {
    await updateNodeColor(nodes, node.id, null)
  }
  return invalid.length
}

/**
 * Move nodes to a different workspace
 */
export async function moveNodesToWorkspace(
  nodes: Ref<Node[]>,
  nodeIds: string[],
  workspaceId: string | null
): Promise<void> {
  for (const id of nodeIds) {
    const node = nodes.value.find(n => n.id === id)
    if (node) {
      await storeNodeChange(node, 'move to another workspace', () => invoke('update_node_workspace', { id, workspaceId }))
      node.workspace_id = workspaceId
      node.updated_at = Date.now()
    }
  }
}

/**
 * Create a new node
 */
export async function createNode(
  deps: NodeStoreDependencies,
  data: CreateNodeInput,
  tagNodesComposable?: { createTagEdges: (nodeId: string, tags: string[]) => Promise<void> }
): Promise<Node> {
  const { state, computed } = deps

  // Determine workspace_id for the new node
  // "default" maps to null (the default workspace uses null in the database)
  let validWorkspaceId: string | null = data.workspace_id ?? null
  if (data.workspace_id === undefined) {
    // Use current workspace, but convert "default" to null
    if (computed.currentWorkspaceId.value === 'default') {
      validWorkspaceId = null
    } else if (computed.currentWorkspaceId.value && computed.workspaces.value.some(w => w.id === computed.currentWorkspaceId.value)) {
      validWorkspaceId = computed.currentWorkspaceId.value
    } else {
      validWorkspaceId = null
    }
  } else if (data.workspace_id === 'default') {
    validWorkspaceId = null
  }

  const inputWithWorkspace = {
    ...data,
    title: data.title.trim(),
    markdown_content: data.markdown_content?.trim() || null,
    workspace_id: validWorkspaceId,
  }

  try {
    const node = await invoke<Node>('create_node', { input: inputWithWorkspace })
    state.nodes.value.push(node)
    state.nodeLayoutVersion.value++ // Trigger reactivity for displayNodes/visibleNodes
    // Initial content must produce the same side effects as a content edit
    if (node.markdown_content) {
      await extractAndPersistHashtags(node, node.markdown_content, tagNodesComposable)
    }
    // The backend creates wikilink edges from initial content; pull them in
    // so they render without waiting for a content edit
    if (inputWithWorkspace.markdown_content && extractWikilinks(inputWithWorkspace.markdown_content).size > 0) {
      try {
        await deps.edgesStore.loadEdges(deps.workspaceStore.currentWorkspaceId)
      } catch (e) {
        storeLogger.error('Failed to load wikilink edges for new node:', e)
      }
    }
    return node
  } catch (e) {
    storeLogger.error('Failed to create node:', e)
    // The canvas shows what is stored: in the desktop app a refused create
    // adds nothing. Only the browser build, which has no backend, keeps a
    // local node (PRODUCT_DESIGN.md > A write the backend refused)
    if (isTauri()) {
      notifications$.error(`Could not create "${inputWithWorkspace.title}"`, String(e))
      throw e
    }
    const node: Node = {
      id: generateShortId(),
      title: data.title.trim(),
      file_path: data.file_path || null,
      markdown_content: data.markdown_content?.trim() || null,
      node_type: data.node_type || 'note',
      canvas_x: data.canvas_x,
      canvas_y: data.canvas_y,
      width: data.width || 200,
      height: data.height || 120,
      z_index: 0,
      color_theme: data.color_theme ?? null,
      is_collapsed: false,
      is_pinned: false,
      tags: data.tags ? JSON.stringify(data.tags) : null,
      workspace_id: validWorkspaceId,
      checksum: null,
      created_at: Date.now(),
      updated_at: Date.now(),
      deleted_at: null,
    }
    state.nodes.value.push(node)
    state.nodeLayoutVersion.value++ // Trigger reactivity for displayNodes/visibleNodes
    return node
  }
}

/**
 * Delete a single node
 */
export async function deleteNode(
  deps: NodeStoreDependencies,
  id: string
): Promise<void> {
  const { state, edgesStore } = deps
  // Removed from the view only once the backend has deleted it, as deleting
  // several nodes already does (PRODUCT_DESIGN.md > A write the backend refused)
  try {
    await invoke('delete_node', { id })
  } catch (e) {
    storeLogger.error('Failed to delete node:', e)
    const title = state.nodes.value.find(n => n.id === id)?.title ?? id
    notifications$.error(`Could not delete "${title}"`, String(e))
    throw e
  }
  state.nodes.value = state.nodes.value.filter(n => n.id !== id)
  // Clear selection if deleted node was selected
  state.selectedNodeIds.value = state.selectedNodeIds.value.filter(nid => nid !== id)
  // Remove edges connected to deleted node
  edgesStore.cleanupOrphanEdges(new Set(state.nodes.value.map(n => n.id)))
}

/**
 * Delete multiple nodes
 */
export async function deleteNodes(
  deps: NodeStoreDependencies,
  ids: string[]
): Promise<string[]> {
  if (ids.length === 0) return []
  const { state, edgesStore } = deps

  // Remove from the view only what the backend deleted. Clearing the view on a
  // failure hid nodes that are still in the database, and they returned on the
  // next load (PRODUCT_DESIGN.md > Deleting nodes with files)
  let deleted: string[]
  try {
    deleted = (await invoke<string[]>('delete_nodes', { ids })) ?? []
  } catch (e) {
    storeLogger.error(`Failed to delete nodes: ${e}`)
    throw e
  }

  const idSet = new Set(deleted)
  state.nodes.value = state.nodes.value.filter(n => !idSet.has(n.id))
  // Clear selection for deleted nodes
  state.selectedNodeIds.value = state.selectedNodeIds.value.filter(nid => !idSet.has(nid))
  // Remove edges connected to deleted nodes
  edgesStore.cleanupOrphanEdges(new Set(state.nodes.value.map(n => n.id)))
  return deleted
}

/**
 * Restore a deleted node (for undo)
 */
export async function restoreNode(
  nodes: Ref<Node[]>,
  node: Node
): Promise<void> {
  await storeNodeChange(node, 'restore', () => invoke('restore_node', { node }))
  // Add back to local state if not already present
  if (!nodes.value.find(n => n.id === node.id)) {
    nodes.value.push(node)
  }
}
