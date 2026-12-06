/**
 * What "Print to PDF" puts on its page, and how large the page is
 * (PRODUCT_DESIGN.md > Printing the canvas).
 */

/** Space around the printed cards, in canvas units (CSS pixels on the page) */
export const PRINT_MARGIN = 40

const DEFAULT_WIDTH = 200
const DEFAULT_HEIGHT = 120

/** The selection, or every card when nothing is selected */
export function nodesToPrint<T extends { id: string }>(nodes: T[], selectedIds: string[]): T[] {
  if (selectedIds.length === 0) return nodes
  const selected = new Set(selectedIds)
  return nodes.filter(n => selected.has(n.id))
}

/** Edges with both ends printed; an edge to an unprinted card would point at nothing */
export function edgesToPrint<T extends { source_node_id: string; target_node_id: string }>(
  nodes: Array<{ id: string }>,
  edges: T[]
): T[] {
  const ids = new Set(nodes.map(n => n.id))
  return edges.filter(e => e.source_node_id !== e.target_node_id && ids.has(e.source_node_id) && ids.has(e.target_node_id))
}

/** The page: the bounding box of the cards plus the margin, in canvas units */
export function printPage(
  nodes: Array<{ canvas_x: number; canvas_y: number; width?: number; height?: number }>
): { left: number; top: number; width: number; height: number } {
  if (nodes.length === 0) return { left: 0, top: 0, width: 2 * PRINT_MARGIN, height: 2 * PRINT_MARGIN }
  const left = Math.min(...nodes.map(n => n.canvas_x))
  const top = Math.min(...nodes.map(n => n.canvas_y))
  const right = Math.max(...nodes.map(n => n.canvas_x + (n.width || DEFAULT_WIDTH)))
  const bottom = Math.max(...nodes.map(n => n.canvas_y + (n.height || DEFAULT_HEIGHT)))
  return {
    left: left - PRINT_MARGIN,
    top: top - PRINT_MARGIN,
    width: right - left + 2 * PRINT_MARGIN,
    height: bottom - top + 2 * PRINT_MARGIN,
  }
}
