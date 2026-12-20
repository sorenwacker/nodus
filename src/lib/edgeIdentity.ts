/**
 * When two edges are the same edge (PRODUCT_DESIGN.md > One rule, one place).
 *
 * Two edges are the same when they connect the same pair by the same link
 * type: two notes may be connected by a wikilink and a citation at once. An
 * undirected edge connects its pair in either direction.
 */
import type { Edge } from '../types'

type EdgeIdentity = Pick<Edge, 'source_node_id' | 'target_node_id' | 'link_type' | 'directed'>

/** The key two edges share exactly when they are the same edge */
export function edgeIdentityKey(e: EdgeIdentity): string {
  if (e.directed !== false) {
    return `${e.source_node_id}:${e.target_node_id}:${e.link_type}`
  }
  const [first, second] = [e.source_node_id, e.target_node_id].sort()
  return `${first}:${second}:${e.link_type}`
}

/**
 * The groups of edges that are the same edge, each with more than one member,
 * oldest first (by creation time, then id), as the database's deduplication
 * orders them.
 */
export function duplicateEdgeGroups(edges: Edge[]): Edge[][] {
  const groups = new Map<string, Edge[]>()
  for (const e of edges) {
    const key = edgeIdentityKey(e)
    const group = groups.get(key)
    if (group) group.push(e)
    else groups.set(key, [e])
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => [...group].sort((x, y) => x.created_at - y.created_at || x.id.localeCompare(y.id)))
}
