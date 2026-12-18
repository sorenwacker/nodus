/**
 * Edge routing composable
 *
 * Computes edge paths with routing, port assignments, and optimization for large graphs
 */

import { computed, ref, watch, type Ref, type ComputedRef } from 'vue'
import { NODE_DEFAULTS } from '../../constants'
import {
  routeAllEdges,
  assignPorts,
  optimizePortAssignments,
  calculatePortOffset,
  getSide,
  getPortPoint,
  getStandoff,
  getAngledStandoff,
  SpatialIndex,
  setRoutingSpatialIndex,
  portLanePitch,
  type NodeRect,
  type EdgeStyle,
  type RoutedEdge,
} from '../../routing'
import type { Node, Edge } from '../../../types'

export interface EdgeLine {
  id: string
  source_node_id: string
  target_node_id: string
  x1: number
  y1: number
  x2: number
  y2: number
  labelX: number
  labelY: number
  path: string
  /** The edge as a polyline, for placing its label along it; null for a curve (PRODUCT_DESIGN.md > Placing an edge label) */
  points?: { x: number; y: number }[] | null
  style: string
  strokeWidth: number
  hitX1: number
  hitY1: number
  hitX2: number
  hitY2: number
  link_type: string | null
  color?: string | null
  label: string | null
  storyline_id?: string | null
  isBidirectional: boolean
  isShortEdge: boolean
  debugInfo?: unknown
}

export interface UseEdgeRoutingContext {
  store: {
    nodeLayoutVersion: number
    nodes: Node[]
    edges: Edge[]
    filteredEdges: Edge[]
    selectedNodeIds?: string[]
  }
  displayNodes: ComputedRef<Node[]>
  neighborhoodMode: Ref<boolean>
  focusNodeId: Ref<string | null>
  isMassiveGraph: ComputedRef<boolean>
  isHugeGraph: ComputedRef<boolean>
  isLODMode: ComputedRef<boolean>
  globalEdgeStyle: Ref<string>
  edgeStyleMap: Ref<Record<string, string>>
  getNodeHeight: (
    node: { height?: number; markdown_content: string | null },
    respectCollapse?: boolean
  ) => number
  /**
   * A node is being dragged. Its edges must be re-routed on every recompute so
   * they follow it, which the routing cache cannot do
   * (PRODUCT_DESIGN.md > Re-routing edges during an interaction).
   */
  isDragging?: Ref<boolean>
  /**
   * The node under the pointer during a drag. It moves alone, or with the
   * whole selection when it is part of one; while the drag is in progress
   * only the moving nodes' edges are re-routed, the others keep their paths
   * (PRODUCT_DESIGN.md > Edge Routing (PCB-Style)).
   */
  draggingNodeId?: Ref<string | null>
  /**
   * A layout animation is moving the nodes. Edges are drawn as
   * direct lines meanwhile and routed in their style when the motion ends
   * (PRODUCT_DESIGN.md > Routing while a layout moves the nodes).
   */
  isMoving?: Ref<boolean>
}

export interface UseEdgeRoutingReturn {
  edgeLines: ComputedRef<EdgeLine[]>
}

export function useEdgeRouting(ctx: UseEdgeRoutingContext): UseEdgeRoutingReturn {
  const {
    store,
    displayNodes,
    neighborhoodMode,
    focusNodeId,
    isMassiveGraph,
    isHugeGraph,
    isLODMode,
    globalEdgeStyle,
    edgeStyleMap,
    getNodeHeight,
    isDragging,
    draggingNodeId,
    isMoving,
  } = ctx

  // Combined flag for deferring expensive routing
  /**
   * Whether edges must be re-routed on this recompute regardless of the cache.
   *
   * Only a drag needs it. The previous name, `isDeferringRouting`, described
   * deferring while the code forced the most expensive path. It also counted
   * zooming, which cannot change edge geometry: pan and zoom are one container
   * transform, so the cache stays correct
   * (PRODUCT_DESIGN.md > Re-routing edges during an interaction).
   */
  const mustRerouteLive = () => isDragging?.value === true
  const movingNodeIds = (): Set<string> => {
    const id = draggingNodeId?.value
    if (!id) return new Set()
    const selected = store.selectedNodeIds ?? []
    return new Set(selected.length > 1 && selected.includes(id) ? selected : [id])
  }

  // Cache for routed edges - only recalculate when not dragging
  const cachedRoutedEdges = ref<Map<
    string,
    {
      svgPath: string
      strokeWidth?: number
      path?: Array<{ x: number; y: number }>
      debugInfo?: unknown
    }
  > | null>(null)
  const lastRoutingKey = ref('')

  // Memo of the computed's full product, not only the routing. The routing
  // cache below spares routeAllEdges, but every recompute still re-ran the
  // whole O(edges) pipeline around it - dedup, bidirectional merge, node map,
  // port assignment, the sort, the geometry map - at 65-88ms for ~1,000 edges,
  // four to five dropped frames per invalidation. When nothing that shapes an
  // edge has changed, the previous array is returned by identity, which also
  // lets every downstream computed (visibleEdgeLines, canvasEdges) keep its
  // own cache. Geometry changes are represented by nodeLayoutVersion, which
  // the store bumps on every position and size write - the same contract the
  // routing cache already relies on.
  let memoEdgeLines: EdgeLine[] | null = null
  let memoKey = ''
  let memoStyleMap: Record<string, string> | null = null

  // Recalculate routing when drag ends
  watch(
    () => isDragging?.value,
    (dragging, wasDragging) => {
      if (wasDragging && !dragging) {
        // Drag ended - invalidate cache to trigger re-routing
        lastRoutingKey.value = ''
        memoKey = ''
      }
    }
  )

  const edgeLines = computed((): EdgeLine[] => {
    // Only track edge count and layout version for routing triggers (not every position)
    const _layoutVersion = store.nodeLayoutVersion
    const _edgeCount = store.edges.length
    void _layoutVersion
    void _edgeCount

    let edges = store.filteredEdges

    // Deduplicate only exact duplicate edges
    const seenEdgeIds = new Set<string>()
    edges = edges.filter(e => {
      if (seenEdgeIds.has(e.id)) return false
      seenEdgeIds.add(e.id)
      return true
    })

    // Filter edges for neighborhood mode
    if (neighborhoodMode.value && focusNodeId.value) {
      const focusId = focusNodeId.value
      edges = edges.filter(e => e.source_node_id === focusId || e.target_node_id === focusId)
    }

    // LOD/BUBBLE MODE or MASSIVE GRAPH: Simple center-to-center lines
    if (isLODMode.value || isMassiveGraph.value) {
      const nodeMap = new Map(displayNodes.value.map(n => [n.id, n]))

      return edges
        .map(edge => {
          const source = nodeMap.get(edge.source_node_id)
          const target = nodeMap.get(edge.target_node_id)
          if (!source || !target) return null

          const sw = source.width || NODE_DEFAULTS.WIDTH
          const sh = source.height || NODE_DEFAULTS.HEIGHT
          const tw = target.width || NODE_DEFAULTS.WIDTH
          const th = target.height || NODE_DEFAULTS.HEIGHT

          const x1 = source.canvas_x + sw / 2
          const y1 = source.canvas_y + sh / 2
          const x2 = target.canvas_x + tw / 2
          const y2 = target.canvas_y + th / 2

          const path = `M${x1},${y1} L${x2},${y2}`

          return {
            id: edge.id,
            source_node_id: edge.source_node_id,
            target_node_id: edge.target_node_id,
            x1,
            y1,
            x2,
            y2,
            labelX: (x1 + x2) / 2,
            labelY: (y1 + y2) / 2,
            path,
            points: [{ x: x1, y: y1 }, { x: x2, y: y2 }],
            style: 'straight',
            strokeWidth: 1,
            hitX1: x1,
            hitY1: y1,
            hitX2: x2,
            hitY2: y2,
            link_type: edge.link_type,
            color: edge.color,
            label: edge.label,
            storyline_id: edge.storyline_id,
            // This field suppresses the arrowhead, so it must answer the same
            // question the full-routing branch answers: an undirected edge has
            // no arrow at any zoom level
            // (PRODUCT_DESIGN.md > Arrowheads above the LOD threshold)
            isBidirectional: edge.directed === false,
            isShortEdge: Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2) < 50,
            debugInfo: undefined,
          }
        })
        .filter((e): e is NonNullable<typeof e> => e !== null) as EdgeLine[]
    }

    // The style edges are routed in on this recompute: direct lines while a
    // layout moves every node each frame. It is part of both keys,
    // so the end of the motion routes the edges in their style again
    const style = isMoving?.value ? 'direct' : globalEdgeStyle.value

    // Everything below is a pure function of the edge list, the node geometry,
    // and the style inputs keyed here. Same key, same product.
    //
    // Geometry cannot be represented by nodeLayoutVersion alone. The store bumps
    // that on a position write, and neighbourhood mode deliberately never makes
    // one: its positions are an overlay, so leaving restores the canvas exactly.
    // Keyed on the version alone the memo reported a hit and returned edges
    // routed against where the nodes used to be - stubs radiating from the focus
    // node. A running total over the displayed positions costs one pass of
    // arithmetic and no allocation, and it notices a move the store never saw
    // (PRODUCT_DESIGN.md > Re-routing edges during an interaction).
    let geometry = 0
    for (const node of displayNodes.value) {
      geometry += node.canvas_x + node.canvas_y * 31
    }

    // Every edge field an edge line copies is in the key, so an edit to a
    // label, colour, type, direction or storyline is drawn
    // (PRODUCT_DESIGN.md > Re-routing edges during an interaction)
    const fullKey =
      `${edges.length}|${style}|${isHugeGraph.value}|${store.nodeLayoutVersion}|${geometry}|` +
      `${displayNodes.value.length}|` +
      edges
        .map(e =>
          `${e.id}:${e.source_node_id}>${e.target_node_id}:${e.link_type}:${e.directed}:` +
          `${e.storyline_id ?? ''}:${e.color ?? ''}:${e.label ?? ''}`
        )
        .join('\u0001')
    if (
      memoEdgeLines &&
      fullKey === memoKey &&
      memoStyleMap === edgeStyleMap.value &&
      !mustRerouteLive()
    ) {
      return memoEdgeLines
    }

    // Build node map for efficient lookup
    const nodeMap = new Map<string, NodeRect>()
    for (const node of displayNodes.value) {
      // Tag nodes use smaller dimensions for edge routing (fit-content sizing)
      const isTagNode = node.node_type === 'tag'
      const tagWidth = Math.min(node.title.length * 8 + 20, 120) // Estimate based on title length
      const tagHeight = 24
      nodeMap.set(node.id, {
        id: node.id,
        canvas_x: node.canvas_x,
        canvas_y: node.canvas_y,
        width: isTagNode ? tagWidth : (node.width || NODE_DEFAULTS.WIDTH),
        height: isTagNode ? tagHeight : getNodeHeight(node, false),
      })
    }

    // Filter edges to only those with valid source and target nodes
    edges = edges.filter(e => nodeMap.has(e.source_node_id) && nodeMap.has(e.target_node_id))

    // Deduplicate edges - respect directed flag
    // For directed edges: keep exact duplicates only (same source, target, link_type)
    // For undirected edges: treat A->B and B->A as same
    const seenEdgeKeys = new Set<string>()
    edges = edges.filter(e => {
      if (e.storyline_id) return true
      let key: string
      if (e.directed !== false) {
        // Directed: exact source->target->type key
        key = `${e.source_node_id}:${e.target_node_id}:${e.link_type}`
      } else {
        // Undirected: canonical form (sorted IDs + type)
        const ids = [e.source_node_id, e.target_node_id].sort()
        key = `${ids[0]}:${ids[1]}:${e.link_type}`
      }
      if (seenEdgeKeys.has(key)) return false
      seenEdgeKeys.add(key)
      return true
    })

    // Pre-compute bidirectional edge set for O(1) lookup
    // Only consider edges bidirectional if they have the SAME link_type
    // Different link_types (e.g., "subClassOf" vs "relatedTo") should both show arrows
    const seenDirectionalPairs = new Map<string, string>() // key -> link_type
    const bidirectionalEdges = new Set<string>()
    for (const e of edges) {
      const forwardKey = `${e.source_node_id}:${e.target_node_id}`
      const reverseKey = `${e.target_node_id}:${e.source_node_id}`
      const linkType = e.link_type || ''
      // Check if we've already seen the reverse direction WITH SAME link_type
      if (seenDirectionalPairs.get(reverseKey) === linkType) {
        bidirectionalEdges.add(forwardKey)
        bidirectionalEdges.add(reverseKey)
      }
      seenDirectionalPairs.set(forwardKey, linkType)
    }

    // Convert edges to EdgeDef format for routing
    const edgeDefs = edges.map(e => ({
      id: e.id,
      source_node_id: e.source_node_id,
      target_node_id: e.target_node_id,
    }))

    const nodeRects = displayNodes.value.map(n => ({
      id: n.id,
      canvas_x: n.canvas_x,
      canvas_y: n.canvas_y,
      width: n.width || NODE_DEFAULTS.WIDTH,
      height: getNodeHeight(n, false),
    }))

    // Compute port assignments
    const edgeInfos: Array<{
      edge: { id: string; source_node_id: string; target_node_id: string }
      source: NodeRect
      target: NodeRect
      sourceSide: 'left' | 'right' | 'top' | 'bottom'
      targetSide: 'left' | 'right' | 'top' | 'bottom'
    }> = []

    for (const edge of edgeDefs) {
      const source = nodeMap.get(edge.source_node_id)!
      const target = nodeMap.get(edge.target_node_id)!
      const targetCx = target.canvas_x + (target.width || NODE_DEFAULTS.WIDTH) / 2
      const targetCy = target.canvas_y + (target.height || NODE_DEFAULTS.HEIGHT) / 2
      const sourceCx = source.canvas_x + (source.width || NODE_DEFAULTS.WIDTH) / 2
      const sourceCy = source.canvas_y + (source.height || NODE_DEFAULTS.HEIGHT) / 2

      const sourceSide = getSide(source, targetCx, targetCy)
      const targetSide = getSide(target, sourceCx, sourceCy)

      edgeInfos.push({ edge, source, target, sourceSide, targetSide })
    }

    const { sourceAssignments, targetAssignments } = assignPorts(edgeInfos)

    // Reorder each side's ports so neighbouring ports lead to neighbouring
    // nodes. assignPorts spreads edges in the order it meets them, which leaves
    // them crossing for no reason; this pass existed and nothing called it, so
    // no graph ever benefited (PRODUCT_DESIGN.md > Reducing edge crossings)
    optimizePortAssignments(edgeInfos, sourceAssignments, targetAssignments)

    // Build spatial index and route edges
    // Skip complex routing during drag for performance - use cached or simple lines
    const effectiveStyle: EdgeStyle = style as EdgeStyle
    let routedEdges: Map<
      string,
      {
        svgPath: string
        strokeWidth?: number
        path?: Array<{ x: number; y: number }>
        debugInfo?: unknown
      }
    > | null = null

    // Create a key to detect when routing needs recalculation
    // Include edge IDs and directions so reversing an edge triggers recalculation
    //
    // The same geometry total the memo above carries: the paths held here were
    // routed against the positions of the moment, so a key blind to an overlay
    // move answers a fresh memo with the previous geometry - cards where the
    // store put them, their edges where the overlay had them
    // (PRODUCT_DESIGN.md > Re-routing edges during an interaction).
    const edgeKey = edges.map(e => `${e.id}:${e.source_node_id}>${e.target_node_id}`).join(',')
    const routingKey = `${edges.length}-${style}-${store.nodeLayoutVersion}-${geometry}-${edgeKey}`

    // Re-route when the graph changed, or live while a node is dragged
    if (routingKey !== lastRoutingKey.value || mustRerouteLive()) {
      const spatialIndex = new SpatialIndex()
      spatialIndex.build(nodeMap)
      setRoutingSpatialIndex(spatialIndex)

      try {
        // Mid-drag, with last frame's routes at hand, only the moving edges are searched
        const previous = cachedRoutedEdges.value as Map<string, RoutedEdge> | null
        const live = mustRerouteLive() && previous
          ? { movingNodeIds: movingNodeIds(), previous }
          : undefined
        routedEdges = routeAllEdges(edgeDefs, nodeRects, nodeMap, effectiveStyle, { sourceAssignments, targetAssignments }, live)
        cachedRoutedEdges.value = routedEdges
        if (!mustRerouteLive()) {
          lastRoutingKey.value = routingKey
        }
      } finally {
        setRoutingSpatialIndex(null)
      }
    } else {
      routedEdges = cachedRoutedEdges.value
    }

    // Sort edges to minimize crossings
    const sortedEdges = [...edges].sort((a, b) => {
      const sourceA = nodeMap.get(a.source_node_id)
      const targetA = nodeMap.get(a.target_node_id)
      const sourceB = nodeMap.get(b.source_node_id)
      const targetB = nodeMap.get(b.target_node_id)
      if (!sourceA || !targetA || !sourceB || !targetB) return 0

      const midAx = (sourceA.canvas_x + targetA.canvas_x) / 2
      const midAy = (sourceA.canvas_y + targetA.canvas_y) / 2
      const midBx = (sourceB.canvas_x + targetB.canvas_x) / 2
      const midBy = (sourceB.canvas_y + targetB.canvas_y) / 2

      if (Math.abs(midAy - midBy) > 50) return midAy - midBy
      return midAx - midBx
    })

    // The router's lane pitch, for the same cards it routes around
    const lanePitch = portLanePitch(effectiveStyle, edgeDefs.length, nodeRects)
    const result = sortedEdges
      .map(edge => {
        const source = nodeMap.get(edge.source_node_id)
        const target = nodeMap.get(edge.target_node_id)
        if (!source || !target) return null

        const sw = source.width || NODE_DEFAULTS.WIDTH
        const sh = source.height || NODE_DEFAULTS.HEIGHT
        const tw = target.width || NODE_DEFAULTS.WIDTH
        const th = target.height || NODE_DEFAULTS.HEIGHT

        const sourceCx = source.canvas_x + sw / 2
        const sourceCy = source.canvas_y + sh / 2
        const targetCx = target.canvas_x + tw / 2
        const targetCy = target.canvas_y + th / 2

        const srcAssign = sourceAssignments.get(edge.id)
        const tgtAssign = targetAssignments.get(edge.id)
        const srcOffset = srcAssign ? calculatePortOffset(srcAssign.index, srcAssign.total) : 0
        const tgtOffset = tgtAssign ? calculatePortOffset(tgtAssign.index, tgtAssign.total) : 0

        const sourceRect = nodeMap.get(edge.source_node_id)
        const targetRect = nodeMap.get(edge.target_node_id)
        const sourceSide = sourceRect ? getSide(sourceRect, targetCx, targetCy) : 'right'
        const targetSide = targetRect ? getSide(targetRect, sourceCx, sourceCy) : 'left'

        // Ports on the lane grid for the PCB styles, as the router places them
        const startPort = sourceRect
          ? getPortPoint(sourceRect, sourceSide, srcOffset, lanePitch)
          : { x: sourceCx, y: sourceCy }
        const endPort = targetRect
          ? getPortPoint(targetRect, targetSide, tgtOffset, lanePitch)
          : { x: targetCx, y: targetCy }

        const STANDOFF_DIST = 120
        const ANGLE_OFFSET = 12
        const rawStartStandoff = getStandoff(startPort, sourceSide, STANDOFF_DIST)
        const rawEndStandoff = getStandoff(endPort, targetSide, STANDOFF_DIST)

        const startStandoff = getAngledStandoff(
          startPort,
          rawStartStandoff,
          sourceSide,
          rawEndStandoff,
          ANGLE_OFFSET
        )
        const endStandoff = getAngledStandoff(
          endPort,
          rawEndStandoff,
          targetSide,
          rawStartStandoff,
          ANGLE_OFFSET
        )

        // O(1) lookup using pre-computed set (was O(m) per edge)
        const isBidirectional = bidirectionalEdges.has(
          `${edge.source_node_id}:${edge.target_node_id}`
        )

        // Show arrow only if edge is directed (has arrow) and not bidirectional
        const showArrow = edge.directed !== false && !isBidirectional
        const arrowOffset = showArrow ? 5 : 0

        // Adjust endpoint AWAY from node so arrow is visible
        const endEdge = { ...endPort }
        if (arrowOffset > 0) {
          if (targetSide === 'left') endEdge.x -= arrowOffset      // Move left (away from node)
          else if (targetSide === 'right') endEdge.x += arrowOffset // Move right (away from node)
          else if (targetSide === 'top') endEdge.y -= arrowOffset   // Move up (away from node)
          else if (targetSide === 'bottom') endEdge.y += arrowOffset // Move down (away from node)
        }

        const x1 = startPort.x
        const y1 = startPort.y
        const x2 = endPort.x
        const y2 = endPort.y

        const edgeLength = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)
        const isShortEdge = edgeLength < 50

        const edgeStyle = edgeStyleMap.value[edge.id] || style

        let path: string
        const routed = routedEdges?.get(edge.id)

        if (isHugeGraph.value) {
          path = `M${startPort.x},${startPort.y} L${endEdge.x},${endEdge.y}`
        } else if (routed?.svgPath) {
          // Prefer cached routed paths - this handles both normal rendering and zoom/drag with cache
          path = routed.svgPath
        } else if (mustRerouteLive()) {
          // During drag/zoom without cache, use simple paths that match the edge style
          if (edgeStyle === 'straight') {
            path = `M${startPort.x},${startPort.y} L${endEdge.x},${endEdge.y}`
          } else if (edgeStyle === 'orthogonal') {
            // Simple orthogonal: horizontal then vertical (or vice versa based on direction)
            const midX = (startPort.x + endEdge.x) / 2
            path = `M${startPort.x},${startPort.y} L${midX},${startPort.y} L${midX},${endEdge.y} L${endEdge.x},${endEdge.y}`
          } else if (edgeStyle === 'curved') {
            // Bezier curve
            const cx1 = startStandoff.x
            const cy1 = startPort.y
            const cx2 = endStandoff.x
            const cy2 = endEdge.y
            path = `M${startPort.x},${startPort.y} C${cx1},${cy1} ${cx2},${cy2} ${endEdge.x},${endEdge.y}`
          } else {
            // diagonal/hyperbolic - use standoff points
            path = `M${startPort.x},${startPort.y} L${startStandoff.x},${startStandoff.y} L${endStandoff.x},${endStandoff.y} L${endEdge.x},${endEdge.y}`
          }
        } else {
          path = `M${startPort.x},${startPort.y} L${startStandoff.x},${startStandoff.y} L${endStandoff.x},${endStandoff.y} L${endEdge.x},${endEdge.y}`
        }

        const strokeWidth = routed?.strokeWidth || 1.5

        let labelX: number = (x1 + x2) / 2
        let labelY: number = (y1 + y2) / 2

        // Helper: compute cubic Bezier point at t=0.5
        const bezierMidpoint = (
          p0: { x: number; y: number },
          p1: { x: number; y: number },
          p2: { x: number; y: number },
          p3: { x: number; y: number }
        ) => {
          // B(0.5) = 0.125*P0 + 0.375*P1 + 0.375*P2 + 0.125*P3
          return {
            x: 0.125 * p0.x + 0.375 * p1.x + 0.375 * p2.x + 0.125 * p3.x,
            y: 0.125 * p0.y + 0.375 * p1.y + 0.375 * p2.y + 0.125 * p3.y,
          }
        }

        if (routed?.path && routed.path.length >= 2) {
          // The label sits on the curve, so it must be computed from the four
          // points that define it - not from the path as a polyline, which
          // treats the control points as places the line passes through.
          //
          // `curved` returns exactly those four. `hyperbolic` returns six -
          // port, standoff, cp1, cp2, standoff, port - and the curve is
          // entries 1 to 4. Matching only a length of four meant hyperbolic
          // never took this branch, and its label drifted further from the
          // curve the further the control points reached
          // (PRODUCT_DESIGN.md > Placing an edge label)
          const curvePoints =
            edgeStyle === 'curved' && routed.path.length === 4
              ? routed.path.slice(0, 4)
              : edgeStyle === 'hyperbolic' && routed.path.length === 6
                ? routed.path.slice(1, 5)
                : null

          if (curvePoints) {
            const mid = bezierMidpoint(
              curvePoints[0],
              curvePoints[1],
              curvePoints[2],
              curvePoints[3]
            )
            labelX = mid.x
            labelY = mid.y
          } else {
            // For orthogonal/straight/diagonal paths, find point at half total path length
            const pts = routed.path
            let totalLen = 0
            const segLens: number[] = []
            for (let i = 1; i < pts.length; i++) {
              const segLen = Math.sqrt(
                (pts[i].x - pts[i - 1].x) ** 2 + (pts[i].y - pts[i - 1].y) ** 2
              )
              segLens.push(segLen)
              totalLen += segLen
            }
            const halfLen = totalLen / 2
            let accumulated = 0
            for (let i = 0; i < segLens.length; i++) {
              if (accumulated + segLens[i] >= halfLen) {
                // Midpoint is on this segment
                const remaining = halfLen - accumulated
                const t = segLens[i] > 0 ? remaining / segLens[i] : 0
                labelX = pts[i].x + t * (pts[i + 1].x - pts[i].x)
                labelY = pts[i].y + t * (pts[i + 1].y - pts[i].y)
                break
              }
              accumulated += segLens[i]
            }
            // Fallback if loop didn't set values
            if (labelX === undefined) {
              labelX = (pts[0].x + pts[pts.length - 1].x) / 2
              labelY = (pts[0].y + pts[pts.length - 1].y) / 2
            }
          }
        } else if (mustRerouteLive() || !routed) {
          // Calculate label position based on edge style to match visual path
          if (edgeStyle === 'straight' || isHugeGraph.value) {
            labelX = (startPort.x + endEdge.x) / 2
            labelY = (startPort.y + endEdge.y) / 2
          } else if (edgeStyle === 'orthogonal') {
            // Midpoint of orthogonal path (middle of the vertical segment)
            const midX = (startPort.x + endEdge.x) / 2
            labelX = midX
            labelY = (startPort.y + endEdge.y) / 2
          } else if (edgeStyle === 'curved' || edgeStyle === 'hyperbolic') {
            // Cubic Bezier midpoint at t=0.5
            const cx1 = startStandoff.x
            const cy1 = startPort.y
            const cx2 = endStandoff.x
            const cy2 = endEdge.y
            const mid = bezierMidpoint(startPort, { x: cx1, y: cy1 }, { x: cx2, y: cy2 }, endEdge)
            labelX = mid.x
            labelY = mid.y
          } else {
            // diagonal - midpoint of standoff segment
            labelX = (startStandoff.x + endStandoff.x) / 2
            labelY = (startStandoff.y + endStandoff.y) / 2
          }
        } else {
          labelX = (x1 + x2) / 2
          labelY = (y1 + y2) / 2
        }

        // Offset label perpendicular to edge direction (beside the path, not on top)
        const LABEL_OFFSET = 12
        const dx = x2 - x1
        const dy = y2 - y1
        const len = Math.sqrt(dx * dx + dy * dy) || 1
        // Perpendicular vector (normalized), offset to the "left" of the edge direction
        const perpX = -dy / len
        const perpY = dx / len
        labelX += perpX * LABEL_OFFSET
        labelY += perpY * LABEL_OFFSET

        return {
          id: edge.id,
          source_node_id: edge.source_node_id,
          target_node_id: edge.target_node_id,
          x1,
          y1,
          x2,
          y2,
          labelX,
          labelY,
          path,
          points: routed?.path && edgeStyle !== 'curved' && edgeStyle !== 'hyperbolic' ? routed.path : null,
          style: edgeStyle,
          strokeWidth,
          hitX1: startPort.x,
          hitY1: startPort.y,
          hitX2: endPort.x,
          hitY2: endPort.y,
          link_type: edge.link_type,
          color: edge.color,
          label: edge.label,
          storyline_id: edge.storyline_id,
          isBidirectional: !showArrow, // Hide arrow if non-directional or bidirectional
          isShortEdge,
          debugInfo: routed?.debugInfo,
        }
      })
      .filter((e): e is NonNullable<typeof e> => e !== null) as EdgeLine[]

    // A drag reroutes live with geometry the key cannot see, so its product
    // must not be served to a later recompute
    if (!mustRerouteLive()) {
      memoEdgeLines = result
      memoKey = fullKey
      memoStyleMap = edgeStyleMap.value
    }
    return result
  })

  return {
    edgeLines,
  }
}
