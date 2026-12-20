/**
 * The MCP duplicate-edge tools use the edge store's rule for when two edges
 * are the same: same pair by the same link type, either direction when
 * undirected. Grouping by the pair alone deleted a wikilink beside a
 * citation between the same two notes (PRODUCT_DESIGN.md > One rule, one place).
 */
import { describe, it, expect, vi } from 'vitest'
import {
  handleGetDuplicateEdges,
  handleCleanupDuplicateEdges,
} from '../mcp/handlers/edgeHandlers'
import type { McpStoreInterface } from '../mcp/messageHandler'
import type { Edge } from '../types'

function edge(
  id: string,
  source: string,
  target: string,
  linkType: string,
  createdAt = 0,
  directed = true
): Edge {
  return {
    id,
    source_node_id: source,
    target_node_id: target,
    label: null,
    link_type: linkType,
    weight: 1,
    color: null,
    storyline_id: null,
    created_at: createdAt,
    directed,
  }
}

function storeWith(edges: Edge[]) {
  const deleteEdge = vi.fn(async (_id: string) => {})
  const store = { getFilteredEdges: () => edges, deleteEdge } as unknown as McpStoreInterface
  return { store, deleteEdge }
}

describe('MCP duplicate edges', () => {
  it('does not count edges of different link types between one pair as duplicates', async () => {
    const { store, deleteEdge } = storeWith([
      edge('wiki', 'a', 'b', 'wikilink'),
      edge('cite', 'a', 'b', 'cites'),
    ])

    expect(handleGetDuplicateEdges(store).duplicates_found).toBe(0)
    const result = await handleCleanupDuplicateEdges(store)

    expect(result.duplicates_removed).toBe(0)
    expect(deleteEdge).not.toHaveBeenCalled()
  })

  it('keeps the oldest of two edges of one link type, whatever order they are listed in', async () => {
    const { store, deleteEdge } = storeWith([
      edge('newer', 'a', 'b', 'related', 20),
      edge('older', 'a', 'b', 'related', 10),
    ])

    const result = await handleCleanupDuplicateEdges(store)

    expect(result.edges_kept).toEqual(['older'])
    expect(deleteEdge).toHaveBeenCalledTimes(1)
    expect(deleteEdge).toHaveBeenCalledWith('newer')
  })

  it('treats undirected edges in either direction as one, and directed ones as two', () => {
    const undirected = storeWith([
      edge('ab', 'a', 'b', 'related', 0, false),
      edge('ba', 'b', 'a', 'related', 1, false),
    ])
    const directed = storeWith([
      edge('ab', 'a', 'b', 'related', 0, true),
      edge('ba', 'b', 'a', 'related', 1, true),
    ])

    expect(handleGetDuplicateEdges(undirected.store).duplicates_found).toBe(1)
    expect(handleGetDuplicateEdges(directed.store).duplicates_found).toBe(0)
  })

  it('removes exactly what get_duplicate_edges reported beyond the kept edge', async () => {
    const edges = [
      edge('x2', 'a', 'b', 'related', 5),
      edge('x1', 'a', 'b', 'related', 1),
      edge('x3', 'a', 'b', 'related', 9),
      edge('w', 'a', 'b', 'wikilink', 0),
    ]
    const { store, deleteEdge } = storeWith(edges)

    const reported = handleGetDuplicateEdges(store)
    const result = await handleCleanupDuplicateEdges(store)

    const reportedIds = reported.duplicate_groups.flatMap((g) => g.edge_ids)
    const deleted = deleteEdge.mock.calls.map((c) => c[0])
    expect(reportedIds.filter((id) => !result.edges_kept.includes(id)).sort()).toEqual(deleted.sort())
    expect(deleted.sort()).toEqual(['x2', 'x3'])
  })
})
