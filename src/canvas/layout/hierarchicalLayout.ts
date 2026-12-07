/**
 * Hierarchical layout using dagre
 * Arranges nodes in layers based on their relationships
 */
import dagre from 'dagre'
import { compactRanks, type RankedNode } from './rankCompaction'
import { labelRowHeight, labelWidth } from '../routing/labelPlacement'

export interface LayoutNode {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface LayoutEdge {
  source: string
  target: string
  label?: string | null
}

export interface HierarchicalLayoutOptions {
  /** Direction of the hierarchy: TB (top-bottom), BT, LR, RL */
  direction?: 'TB' | 'BT' | 'LR' | 'RL'
  /** Horizontal spacing between nodes */
  nodeSpacingX?: number
  /** Vertical spacing between layers */
  nodeSpacingY?: number
  /** Center X position for the layout */
  centerX?: number
  /** Center Y position for the layout */
  centerY?: number
  /** Alignment within ranks: UL, UR, DL, DR */
  align?: 'UL' | 'UR' | 'DL' | 'DR'
  /** Algorithm for ranking: network-simplex, tight-tree, longest-path */
  ranker?: 'network-simplex' | 'tight-tree' | 'longest-path'
  /**
   * The size edge labels are drawn at, in canvas units, at the lowest zoom
   * that shows them; a gap labelled edges cross gets room for their labels.
   * 0 leaves every gap at nodeSpacingY
   */
  labelFontSize?: number
}

/**
 * Where each rank's centre goes along the rank axis: consecutive ranks
 * nodeSpacingY apart, plus room for the labels of the edges crossing the gap
 * (PRODUCT_DESIGN.md > Hierarchical layout spacing). Ranks are keyed by the
 * rounded centre dagre gave them.
 */
function rankCentres(
  ranked: RankedNode[],
  extentOf: (id: string) => number,
  edges: LayoutEdge[],
  gap: number,
  fontSize: number,
  horizontal: boolean
): Map<number, number> {
  const keys = [...new Set(ranked.map(n => Math.round(n.rankPos)))].sort((a, b) => a - b)
  const indexOf = new Map(keys.map((k, i) => [k, i]))
  const rankIndex = new Map(ranked.map(n => [n.id, indexOf.get(Math.round(n.rankPos))!]))
  const extent = keys.map(() => 0)
  for (const n of ranked) {
    const i = rankIndex.get(n.id)!
    extent[i] = Math.max(extent[i], extentOf(n.id))
  }
  // The room each gap needs for the labels of the edges crossing it
  const room = keys.map(() => 0)
  if (fontSize > 0) {
    for (const e of edges) {
      const a = rankIndex.get(e.source)
      const b = rankIndex.get(e.target)
      if (!e.label || a === undefined || b === undefined || a === b) continue
      const need = Math.round(horizontal ? labelWidth(e.label, fontSize) : 2 * labelRowHeight(fontSize))
      for (let i = Math.min(a, b); i < Math.max(a, b); i++) room[i] = Math.max(room[i], need)
    }
  }
  const centres = new Map<number, number>()
  let centre = keys[0] ?? 0
  keys.forEach((key, i) => {
    if (i > 0) centre += extent[i - 1] / 2 + gap + room[i - 1] + extent[i] / 2
    centres.set(key, centre)
  })
  return centres
}

/**
 * Apply hierarchical layout to nodes using dagre
 * Returns new positions for each node
 */
export function applyHierarchicalLayout(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  options: HierarchicalLayoutOptions = {}
): Map<string, { x: number; y: number }> {
  const {
    direction = 'TB',
    // Tight but non-overlapping (PRODUCT_DESIGN.md > Hierarchical layout spacing)
    nodeSpacingX = 24,
    nodeSpacingY = 60,
    centerX: optionCenterX,
    centerY: optionCenterY,
    align,
    ranker = 'network-simplex',
    labelFontSize = 0,
  } = options

  if (nodes.length === 0) {
    return new Map()
  }

  // Calculate the current center of mass of the graph
  // This preserves the graph position when running layout multiple times
  let initialCenterX = 0
  let initialCenterY = 0
  for (const node of nodes) {
    initialCenterX += node.x + node.width / 2
    initialCenterY += node.y + node.height / 2
  }
  initialCenterX /= nodes.length
  initialCenterY /= nodes.length

  // Use provided center or the graph's current center of mass
  const centerX = optionCenterX ?? initialCenterX
  const centerY = optionCenterY ?? initialCenterY

  // Create dagre graph
  const g = new dagre.graphlib.Graph()

  // Set graph options
  g.setGraph({
    rankdir: direction,
    nodesep: nodeSpacingX,
    ranksep: nodeSpacingY,
    align,
    ranker,
  })

  // Default edge label (required by dagre)
  g.setDefaultEdgeLabel(() => ({}))

  // Add nodes
  const nodeMap = new Map(nodes.map(n => [n.id, n]))
  for (const node of nodes) {
    g.setNode(node.id, {
      width: node.width,
      height: node.height,
    })
  }

  // Add edges (only for nodes that exist)
  for (const edge of edges) {
    if (nodeMap.has(edge.source) && nodeMap.has(edge.target)) {
      g.setEdge(edge.source, edge.target)
    }
  }

  // Run layout
  dagre.layout(g)

  // dagre leaves room in each rank for the edges it would draw through it;
  // the canvas routes its own, so pack the cards along their ranks instead
  const horizontal = direction === 'LR' || direction === 'RL'
  const ranked: RankedNode[] = g.nodes().map(id => {
    const d = g.node(id)
    return horizontal
      ? { id, rankPos: d.x, pos: d.y, size: d.height }
      : { id, rankPos: d.y, pos: d.x, size: d.width }
  })
  const compacted = compactRanks(ranked, edges, nodeSpacingX)
  const extentOf = (id: string) => (horizontal ? g.node(id).width : g.node(id).height)
  const rankCentre = rankCentres(ranked, extentOf, edges, nodeSpacingY, labelFontSize, horizontal)

  // Extract positions
  const positions = new Map<string, { x: number; y: number }>()
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity

  for (const nodeId of g.nodes()) {
    const nodeData = g.node(nodeId)
    if (nodeData) {
      // dagre returns center positions, convert to top-left
      const centre = compacted.get(nodeId)!
      const across = rankCentre.get(Math.round(horizontal ? nodeData.x : nodeData.y))!
      const x = (horizontal ? across : centre) - nodeData.width / 2
      const y = (horizontal ? centre : across) - nodeData.height / 2
      positions.set(nodeId, { x, y })

      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x + nodeData.width)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y + nodeData.height)
    }
  }

  // Center the layout around centerX, centerY
  const layoutCenterX = (minX + maxX) / 2
  const layoutCenterY = (minY + maxY) / 2
  const offsetX = centerX - layoutCenterX
  const offsetY = centerY - layoutCenterY

  const centeredPositions = new Map<string, { x: number; y: number }>()
  for (const [id, pos] of positions) {
    centeredPositions.set(id, {
      x: Math.round(pos.x + offsetX),
      y: Math.round(pos.y + offsetY),
    })
  }

  return centeredPositions
}
