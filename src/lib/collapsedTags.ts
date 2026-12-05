/**
 * What the canvas draws while tags are collapsed
 * (PRODUCT_DESIGN.md > Collapsing a tag).
 *
 * Pure: it derives the drawn cards and edges from the store's lists and
 * changes neither. A collapsed tag's notes are left out, its tag node stands
 * for them, and each outside card linked to them gets one stand-in edge.
 */
import type { Edge, Node } from '../types'

/** Ids of stand-in edges start with this; they exist only in the drawing */
const STAND_IN_PREFIX = 'collapsed:'

export function isStandInEdge(id: string): boolean {
  return id.startsWith(STAND_IN_PREFIX)
}

export interface CollapsedView {
  nodes: Node[]
  edges: Edge[]
  /** Each hidden note and the collapsed tag node that hides it */
  hiddenBy: Map<string, string>
  /** Each collapsed tag node and how many notes it hides */
  counts: Map<string, number>
}

export function collapsedView(input: {
  /** What the canvas would draw without collapsing (the store's filtered lists) */
  drawnNodes: Node[]
  drawnEdges: Edge[]
  /** The workspace as data, whatever the layers show */
  graphNodes: Node[]
  graphEdges: Edge[]
  /** Collapsed tag node ids, in the order they were collapsed */
  collapsed: string[]
}): CollapsedView {
  const { drawnNodes, drawnEdges, graphNodes, graphEdges, collapsed } = input
  const hiddenBy = new Map<string, string>()
  const counts = new Map<string, number>()
  if (collapsed.length === 0) return { nodes: drawnNodes, edges: drawnEdges, hiddenBy, counts }

  const tagNodes = new Map(graphNodes.filter(n => collapsed.includes(n.id)).map(n => [n.id, n]))
  // Members are the notes with a tagged edge to the tag node; the tag
  // collapsed first claims a note carrying several
  for (const tagId of collapsed) {
    if (!tagNodes.has(tagId)) continue
    let count = 0
    for (const e of graphEdges) {
      if (e.link_type !== 'tagged' || e.target_node_id !== tagId) continue
      const member = e.source_node_id
      if (hiddenBy.has(member) || tagNodes.has(member)) continue
      hiddenBy.set(member, tagId)
      count++
    }
    counts.set(tagId, count)
  }

  // The collapsed tag nodes are drawn even while the tag layer is hidden
  const drawnIds = new Set(drawnNodes.map(n => n.id))
  const nodes: Node[] = drawnNodes
    .filter(n => !hiddenBy.has(n.id))
    .map(n => (counts.has(n.id) ? { ...n, title: `${n.title} (${counts.get(n.id)})` } : n))
  for (const [id, tag] of tagNodes) {
    if (!drawnIds.has(id)) nodes.push({ ...tag, title: `${tag.title} (${counts.get(id) ?? 0})` })
  }

  const edges: Edge[] = []
  const standIns = new Map<string, Edge>()
  for (const e of drawnEdges) {
    const source = hiddenBy.get(e.source_node_id) ?? e.source_node_id
    const target = hiddenBy.get(e.target_node_id) ?? e.target_node_id
    const touchesHidden = source !== e.source_node_id || target !== e.target_node_id
    if (!touchesHidden) {
      edges.push(e)
      continue
    }
    // Inside one group, including a member's tagged edge to its own tag
    if (source === target) continue
    const [a, b] = [source, target].sort()
    const key = `${STAND_IN_PREFIX}${a}:${b}`
    const existing = standIns.get(key)
    if (existing) {
      existing.label = String(Number(existing.label) + 1)
      continue
    }
    const standIn: Edge = {
      id: key,
      source_node_id: a,
      target_node_id: b,
      label: '1',
      link_type: 'collapsed',
      weight: 1,
      color: null,
      storyline_id: null,
      created_at: 0,
      directed: false,
    }
    standIns.set(key, standIn)
    edges.push(standIn)
  }

  return { nodes, edges, hiddenBy, counts }
}

/** The remembered collapsed tags whose tag node still exists */
export function pruneCollapsed(collapsed: string[], graphNodes: Node[]): string[] {
  const ids = new Set(graphNodes.map(n => n.id))
  return collapsed.filter(id => ids.has(id))
}
