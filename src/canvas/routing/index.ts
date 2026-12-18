/**
 * Edge routing module
 * Orchestrates port assignment, path generation, and obstacle avoidance
 */

// Re-export types
export * from './types'

// Re-export utilities
export { pathToSvg } from './svgPath'
export { getSide, getPortPoint, getStandoff, getAngledStandoff, getNodeCenter, CORNER_MARGIN } from './geometry'
export { analyzeEdges, assignPorts, calculatePortOffset, PORT_SPACING, optimizePortAssignments, detectCrossings, type CrossingReport } from './portAssignment'
export { createOrthogonalPath, cleanPath, findOrthogonalPath } from './pathBuilder'

// Export new routing modules
export { GridTracker, DEFAULT_GRID_SIZE, type Direction } from './gridTracker'
export {
  segmentIntersectsNode,
  findObstacles,
  findObstaclesInRegion,
  pathIntersectsObstacles,
  findDetourRoutes,
  findBestDetour,
  routeAroundObstacles,
  getObstacleBounds,
  setRoutingSpatialIndex,
  OBSTACLE_MARGIN,
} from './obstacleAvoider'
export { SpatialIndex, getSpatialIndex, invalidateSpatialIndex } from './spatialIndex'
export { routeDiagonal, validateDiagonalPath, type DiagonalRouteParams, type DiagonalRouteResult } from './diagonalRouter'
export { routeOrthogonal, validateOrthogonalPath, type OrthogonalRouteParams, type OrthogonalRouteResult } from './orthogonalRouter'
export { routeEdgesMaze, MazeRouter, MAZE_CELL, NODE_MARGIN, MAZE_MAX_EDGES, portLanePitch, type MazeEdgeRequest, type MazeRoute, type MazeFailure } from './mazeRouter'

// Internal imports
import type { NodeRect, EdgeDef, RoutedEdge, Point, EdgeStyle, Side, PortAssignment } from './types'
import { getPortPoint, getStandoff } from './geometry'
import { analyzeEdges, assignPorts, calculatePortOffset } from './portAssignment'
import { GridTracker } from './gridTracker'
import { routeDiagonal } from './diagonalRouter'
import { routeOrthogonal } from './orthogonalRouter'
import { routeEdgesMaze, portLanePitch, type MazeEdgeRequest, type MazeFailure } from './mazeRouter'
import { findObstacles, getObstacleBounds, OBSTACLE_MARGIN } from './obstacleAvoider'

// Minimum orthogonal standoff distance from node edge
// Larger standoff = more room for edge routing lanes
const STANDOFF = 80

// Lane width for edge separation (like PCB trace spacing)
const LANE_WIDTH = 12

/**
 * Find obstacles along a straight line
 */
function findObstaclesOnLine(
  start: Point,
  end: Point,
  nodes: NodeRect[],
  excludeIds: Set<string>
): NodeRect[] {
  return findObstacles(start.x, start.y, end.x, end.y, nodes, excludeIds)
}

/**
 * Find obstacles along a cubic bezier curve by sampling points
 */
function findObstaclesOnCurve(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  nodes: NodeRect[],
  excludeIds: Set<string>
): NodeRect[] {
  const obstacles = new Set<NodeRect>()
  const samples = 10

  // Sample points along the bezier curve
  for (let i = 0; i < samples; i++) {
    const t1 = i / samples
    const t2 = (i + 1) / samples

    const pt1 = bezierPoint(p0, p1, p2, p3, t1)
    const pt2 = bezierPoint(p0, p1, p2, p3, t2)

    const segmentObstacles = findObstacles(pt1.x, pt1.y, pt2.x, pt2.y, nodes, excludeIds)
    for (const obs of segmentObstacles) {
      obstacles.add(obs)
    }
  }

  return Array.from(obstacles)
}

/**
 * Calculate point on cubic bezier curve at parameter t
 */
function bezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const mt = 1 - t
  const mt2 = mt * mt
  const mt3 = mt2 * mt
  const t2 = t * t
  const t3 = t2 * t

  return {
    x: mt3 * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t3 * p3.x,
    y: mt3 * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t3 * p3.y,
  }
}

/**
 * Route around obstacles with a diagonal detour for straight edges.
 * Creates a smooth 3-segment path that deflects around obstacles while
 * maintaining a mostly straight appearance.
 */
function routeAroundObstaclesDiagonal(
  start: Point,
  end: Point,
  obstacles: NodeRect[]
): Point[] {
  const bounds = getObstacleBounds(obstacles, 5)  // Minimal margin for bounds
  const dx = end.x - start.x
  const dy = end.y - start.y

  // Calculate midpoint of the line
  const midX = (start.x + end.x) / 2
  const midY = (start.y + end.y) / 2

  // Determine if we need to go around above/below or left/right
  const obsCenterX = (bounds.minX + bounds.maxX) / 2
  const obsCenterY = (bounds.minY + bounds.maxY) / 2

  // Calculate perpendicular direction to the edge
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  const perpX = -dy / len  // Perpendicular vector
  const perpY = dx / len

  // Determine which side of the line the obstacle is on
  const toObsX = obsCenterX - midX
  const toObsY = obsCenterY - midY
  const obsSide = perpX * toObsX + perpY * toObsY

  // Deflect away from obstacle
  const deflectSign = obsSide > 0 ? -1 : 1

  // Calculate minimal deflection distance - just enough to clear the obstacle
  // Use distance from line to obstacle edge, plus small margin
  const obsHalfWidth = (bounds.maxX - bounds.minX) / 2
  const obsHalfHeight = (bounds.maxY - bounds.minY) / 2

  // Distance from midpoint to obstacle center along perpendicular
  const distToObsCenter = Math.abs(perpX * toObsX + perpY * toObsY)

  // How much of obstacle extends toward the line
  const obsExtent = Math.abs(perpX) * obsHalfWidth + Math.abs(perpY) * obsHalfHeight

  // Deflection needed = obstacle extent - current clearance + small margin
  const clearanceNeeded = obsExtent - distToObsCenter + 15
  const deflectDist = Math.max(clearanceNeeded, 20)  // Minimum 20px deflection

  // Create a single waypoint that deflects the path
  const waypointX = midX + perpX * deflectDist * deflectSign
  const waypointY = midY + perpY * deflectDist * deflectSign

  return [start, { x: waypointX, y: waypointY }, end]
}

/**
 * Convert path points to SVG path string
 */
function pathToSvgString(path: Point[]): string {
  if (path.length === 0) return ''
  let svg = `M ${path[0].x} ${path[0].y}`
  for (let i = 1; i < path.length; i++) {
    svg += ` L ${path[i].x} ${path[i].y}`
  }
  return svg
}

/**
 * Arrow visibility offset - adjusts path endpoint so arrow is visible above node
 */
export const ARROW_OFFSET: number = 5

/**
 * Adjust path endpoint to ensure arrow is visible (not hidden behind node)
 * Moves the final point AWAY from the target node based on entry side
 */
export function adjustPathEndpointForArrow(
  path: Point[],
  svgPath: string,
  targetSide: Side
): { path: Point[]; svgPath: string } {
  // Skip adjustment if offset is 0 or path is too short
  if (ARROW_OFFSET === 0 || path.length < 2) return { path, svgPath }

  const lastPoint = path[path.length - 1]
  const adjustedPoint = { ...lastPoint }

  // Move endpoint AWAY from the node (opposite direction of entry)
  switch (targetSide) {
    case 'left':
      adjustedPoint.x -= ARROW_OFFSET
      break
    case 'right':
      adjustedPoint.x += ARROW_OFFSET
      break
    case 'top':
      adjustedPoint.y -= ARROW_OFFSET
      break
    case 'bottom':
      adjustedPoint.y += ARROW_OFFSET
      break
  }

  // Create new path with adjusted endpoint
  const newPath = [...path.slice(0, -1), adjustedPoint]

  // Replace last coordinate pair in SVG path using regex
  // Matches patterns like "100,200" or "100 200" at the end, preserves comma separator
  const newSvgPath = svgPath.replace(
    /(-?[\d.]+)[,\s]+(-?[\d.]+)\s*$/,
    `${adjustedPoint.x},${adjustedPoint.y}`
  )

  return { path: newPath, svgPath: newSvgPath }
}

/**
 * Route all edges with proper port spreading, grid tracking, and obstacle avoidance.
 *
 * @param ports - Port assignments to route from. A caller that derives other
 *   geometry from ports (hit areas, labels) passes the ones it used, so the
 *   drawn line starts and ends at the same points. The canvas passes the
 *   assignments it reordered to reduce crossings
 *   (PRODUCT_DESIGN.md > Reducing edge crossings). Without them the ports
 *   are spread in the order assignPorts meets the edges.
 */
export interface LiveRouting {
  /** Nodes being moved by the current interaction */
  movingNodeIds: ReadonlySet<string>
  /** The routes of the previous frame; edges not attached to a moving node keep theirs */
  previous: Map<string, RoutedEdge>
}

export function routeAllEdges(
  edges: EdgeDef[],
  nodes: NodeRect[],
  nodeMap: Map<string, NodeRect>,
  style: EdgeStyle = 'orthogonal',
  ports?: { sourceAssignments: Map<string, PortAssignment>; targetAssignments: Map<string, PortAssignment> },
  /**
   * While a node is dragged, only the edges attached to it are searched; the
   * rest keep last frame's paths, whose lanes the moving edges then avoid.
   * A full pass at 90 edges costs tens of milliseconds, a frame does not have
   * that, and the untouched edges did not change
   * (PRODUCT_DESIGN.md > Edge Routing (PCB-Style)).
   */
  live?: LiveRouting
): Map<string, RoutedEdge> {
  const result = new Map<string, RoutedEdge>()

  // Analyze edges and determine sides
  const edgeInfos = analyzeEdges(edges, nodeMap)

  // Assign port indices for spreading
  const { sourceAssignments, targetAssignments } = ports ?? assignPorts(edgeInfos)

  // Create grid tracker for edge overlap prevention (PCB-style lane routing)
  // Grid size determines minimum spacing between parallel edges
  const gridTracker = new GridTracker(LANE_WIDTH)

  // Sort edges to minimize crossings
  // Strategy: Group edges by direction (down, up, right, left), then by position
  // This processes edges flowing in similar directions together, reducing crossings
  const sortedInfos = [...edgeInfos].sort((a, b) => {
    const srcAx = a.source.canvas_x + (a.source.width || 200) / 2
    const srcAy = a.source.canvas_y + (a.source.height || 120) / 2
    const tgtAx = a.target.canvas_x + (a.target.width || 200) / 2
    const tgtAy = a.target.canvas_y + (a.target.height || 120) / 2

    const srcBx = b.source.canvas_x + (b.source.width || 200) / 2
    const srcBy = b.source.canvas_y + (b.source.height || 120) / 2
    const tgtBx = b.target.canvas_x + (b.target.width || 200) / 2
    const tgtBy = b.target.canvas_y + (b.target.height || 120) / 2

    // Calculate primary direction for each edge
    const dxA = tgtAx - srcAx
    const dyA = tgtAy - srcAy
    const dxB = tgtBx - srcBx
    const dyB = tgtBy - srcBy

    // Classify into quadrants (0=right, 1=down, 2=left, 3=up)
    const getQuadrant = (dx: number, dy: number) => {
      if (Math.abs(dx) > Math.abs(dy)) {
        return dx > 0 ? 0 : 2  // Right or Left
      } else {
        return dy > 0 ? 1 : 3  // Down or Up
      }
    }

    const quadA = getQuadrant(dxA, dyA)
    const quadB = getQuadrant(dxB, dyB)

    // Sort by quadrant first (process downward edges, then rightward, etc.)
    if (quadA !== quadB) return quadA - quadB

    // Within same quadrant, sort for symmetric fan-out:
    // Process INNER edges first (closer to source center line), OUTER edges last
    // This way inner edges get offset 0, outer edges get larger offsets
    if (quadA === 1 || quadA === 3) {
      // Vertical edges (down/up): sort by distance from source center X
      // Inner edges (target X close to source X) first
      const distA = Math.abs(tgtAx - srcAx)
      const distB = Math.abs(tgtBx - srcBx)
      if (Math.abs(distA - distB) > 30) return distA - distB
      // Tie-breaker: left-to-right for consistent ordering
      return tgtAx - tgtBx
    } else {
      // Horizontal edges (left/right): sort by distance from source center Y
      const distA = Math.abs(tgtAy - srcAy)
      const distB = Math.abs(tgtBy - srcBy)
      if (Math.abs(distA - distB) > 30) return distA - distB
      return tgtAy - tgtBy
    }
  })

  // The PCB styles are routed together on one lane grid, shortest edge first,
  // so every trace knows about the ones already placed. The per-edge routers
  // below remain for graphs beyond the maze router's budget and for the rare
  // edge it cannot reach (PRODUCT_DESIGN.md > Edge Routing (PCB-Style)).
  const lanePitch = portLanePitch(style, edgeInfos.length, nodes)
  let mazeRoutes: Map<string, { path: Point[] }> | null = null
  let mazeFailures: Map<string, MazeFailure> | null = null
  const keepsPrevious = (edge: EdgeDef): RoutedEdge | undefined =>
    live && !live.movingNodeIds.has(edge.source_node_id) && !live.movingNodeIds.has(edge.target_node_id)
      ? live.previous.get(edge.id)
      : undefined
  if (lanePitch) {
    const requests: MazeEdgeRequest[] = []
    const reserved: Point[][] = []
    for (const { edge, source, target, sourceSide, targetSide } of edgeInfos) {
      const kept = keepsPrevious(edge)
      if (kept) { reserved.push(kept.path); continue }
      const srcAssign = sourceAssignments.get(edge.id)
      const tgtAssign = targetAssignments.get(edge.id)
      const srcOffset = srcAssign ? calculatePortOffset(srcAssign.index, srcAssign.total) : 0
      const tgtOffset = tgtAssign ? calculatePortOffset(tgtAssign.index, tgtAssign.total) : 0
      requests.push({
        id: edge.id,
        sourceId: edge.source_node_id,
        targetId: edge.target_node_id,
        sourcePort: getPortPoint(source, sourceSide, srcOffset, lanePitch),
        sourceSide,
        targetPort: getPortPoint(target, targetSide, tgtOffset, lanePitch),
        targetSide,
      })
    }
    ;({ routes: mazeRoutes, failures: mazeFailures } = routeEdgesMaze(requests, nodes, { diagonal: style === 'diagonal' }, reserved))
  }

  // Route each edge
  for (const info of sortedInfos) {
    const { edge, source, target, sourceSide, targetSide } = info

    const kept = lanePitch ? keepsPrevious(edge) : undefined
    if (kept) { result.set(edge.id, kept); continue }

    const srcAssign = sourceAssignments.get(edge.id)
    const tgtAssign = targetAssignments.get(edge.id)

    const srcOffset = srcAssign ? calculatePortOffset(srcAssign.index, srcAssign.total) : 0
    const tgtOffset = tgtAssign ? calculatePortOffset(tgtAssign.index, tgtAssign.total) : 0

    const sourcePort = getPortPoint(source, sourceSide, srcOffset, lanePitch)
    const targetPort = getPortPoint(target, targetSide, tgtOffset, lanePitch)
    const sourceStandoff = getStandoff(sourcePort, sourceSide, STANDOFF)
    const targetStandoff = getStandoff(targetPort, targetSide, STANDOFF)

    // Exclude source and target nodes from obstacle detection
    const excludeIds = new Set([edge.source_node_id, edge.target_node_id])

    let routeResult: { path: Point[]; svgPath: string }

    const mazeRoute = mazeRoutes?.get(edge.id)
    if (mazeRoute) {
      routeResult = { path: mazeRoute.path, svgPath: pathToSvgString(mazeRoute.path) }
    } else if (style === 'direct') {
      // True straight line: center-to-edge, no ports, no obstacle avoidance
      const sw = source.width || 200
      const sh = source.height || 120
      const tw = target.width || 200
      const th = target.height || 120

      const srcCenter = { x: source.canvas_x + sw / 2, y: source.canvas_y + sh / 2 }
      const tgtCenter = { x: target.canvas_x + tw / 2, y: target.canvas_y + th / 2 }

      // Calculate intersection with node boundaries for arrow visibility
      const dx = tgtCenter.x - srcCenter.x
      const dy = tgtCenter.y - srcCenter.y
      const len = Math.sqrt(dx * dx + dy * dy)

      // Normalize direction
      const nx = len > 0 ? dx / len : 0
      const ny = len > 0 ? dy / len : 0

      // Find intersection with target node edge (+ margin for arrow)
      const tgtMargin = 12 // Margin for arrow visibility
      let tgtEdge = tgtCenter
      if (len > 0) {
        // Use parametric line intersection with rectangle
        const tgtHalfW = tw / 2 + tgtMargin
        const tgtHalfH = th / 2 + tgtMargin
        // Time to hit vertical edge
        const tx = nx !== 0 ? tgtHalfW / Math.abs(nx) : Infinity
        // Time to hit horizontal edge
        const ty = ny !== 0 ? tgtHalfH / Math.abs(ny) : Infinity
        const t = Math.min(tx, ty)
        tgtEdge = {
          x: tgtCenter.x - nx * t,
          y: tgtCenter.y - ny * t,
        }
      }

      // Find intersection with source node edge
      const srcMargin = 4
      let srcEdge = srcCenter
      if (len > 0) {
        const srcHalfW = sw / 2 + srcMargin
        const srcHalfH = sh / 2 + srcMargin
        const tx = nx !== 0 ? srcHalfW / Math.abs(nx) : Infinity
        const ty = ny !== 0 ? srcHalfH / Math.abs(ny) : Infinity
        const t = Math.min(tx, ty)
        srcEdge = {
          x: srcCenter.x + nx * t,
          y: srcCenter.y + ny * t,
        }
      }

      const path = [srcEdge, tgtEdge]
      const svgPath = `M ${srcEdge.x} ${srcEdge.y} L ${tgtEdge.x} ${tgtEdge.y}`
      routeResult = { path, svgPath }
    } else if (style === 'straight') {
      // Direct line from port to port with obstacle avoidance
      const obstacles = findObstaclesOnLine(sourcePort, targetPort, nodes, excludeIds)

      if (obstacles.length === 0) {
        // No obstacles - use direct line
        const path = [sourcePort, targetPort]
        const svgPath = `M ${sourcePort.x} ${sourcePort.y} L ${targetPort.x} ${targetPort.y}`
        routeResult = { path, svgPath }
      } else {
        // Route around obstacles with diagonal detour (stays mostly straight)
        const detourPath = routeAroundObstaclesDiagonal(sourcePort, targetPort, obstacles)
        const svgPath = pathToSvgString(detourPath)
        routeResult = { path: detourPath, svgPath }
      }
    } else if (style === 'curved') {
      // Bezier curve with control points based on distance
      const dx = targetPort.x - sourcePort.x
      const dy = targetPort.y - sourcePort.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      const curvature = Math.min(dist * 0.4, 100)

      // Control points extend in the direction of the port's side
      let cp1x = sourcePort.x, cp1y = sourcePort.y
      let cp2x = targetPort.x, cp2y = targetPort.y

      if (sourceSide === 'right') cp1x += curvature
      else if (sourceSide === 'left') cp1x -= curvature
      else if (sourceSide === 'bottom') cp1y += curvature
      else if (sourceSide === 'top') cp1y -= curvature

      if (targetSide === 'right') cp2x += curvature
      else if (targetSide === 'left') cp2x -= curvature
      else if (targetSide === 'bottom') cp2y += curvature
      else if (targetSide === 'top') cp2y -= curvature

      // Check for obstacles along the curve path (sample points along bezier)
      const curveObstacles = findObstaclesOnCurve(
        sourcePort, { x: cp1x, y: cp1y }, { x: cp2x, y: cp2y }, targetPort,
        nodes, excludeIds
      )

      if (curveObstacles.length > 0) {
        // Obstacles found - increase curvature to route around them
        const bounds = getObstacleBounds(curveObstacles, OBSTACLE_MARGIN + 30)
        const midX = (sourcePort.x + targetPort.x) / 2
        const midY = (sourcePort.y + targetPort.y) / 2

        // Determine which direction to curve away from obstacles
        const obsCenterX = (bounds.minX + bounds.maxX) / 2
        const obsCenterY = (bounds.minY + bounds.maxY) / 2

        // Curve perpendicular to the edge direction, away from obstacles
        const perpX = -(targetPort.y - sourcePort.y)
        const perpY = targetPort.x - sourcePort.x
        const perpLen = Math.sqrt(perpX * perpX + perpY * perpY) || 1

        // Determine which side of the edge the obstacle is on
        const obsSide = perpX * (obsCenterX - midX) + perpY * (obsCenterY - midY)
        const detourSign = obsSide > 0 ? -1 : 1

        // Calculate detour distance
        const detourDist = Math.max(curvature * 1.5, 80)

        // Adjust control points to curve away from obstacles
        cp1x = sourcePort.x + (perpX / perpLen) * detourDist * detourSign
        cp1y = sourcePort.y + (perpY / perpLen) * detourDist * detourSign
        if (sourceSide === 'right') cp1x = Math.max(cp1x, sourcePort.x + curvature)
        else if (sourceSide === 'left') cp1x = Math.min(cp1x, sourcePort.x - curvature)
        else if (sourceSide === 'bottom') cp1y = Math.max(cp1y, sourcePort.y + curvature)
        else if (sourceSide === 'top') cp1y = Math.min(cp1y, sourcePort.y - curvature)

        cp2x = targetPort.x + (perpX / perpLen) * detourDist * detourSign
        cp2y = targetPort.y + (perpY / perpLen) * detourDist * detourSign
        if (targetSide === 'right') cp2x = Math.max(cp2x, targetPort.x + curvature)
        else if (targetSide === 'left') cp2x = Math.min(cp2x, targetPort.x - curvature)
        else if (targetSide === 'bottom') cp2y = Math.max(cp2y, targetPort.y + curvature)
        else if (targetSide === 'top') cp2y = Math.min(cp2y, targetPort.y - curvature)
      }

      const path = [sourcePort, { x: cp1x, y: cp1y }, { x: cp2x, y: cp2y }, targetPort]
      const svgPath = `M ${sourcePort.x} ${sourcePort.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${targetPort.x} ${targetPort.y}`
      routeResult = { path, svgPath }
    } else if (style === 'hyperbolic') {
      // Hyperbolic: smooth S-curve with orthogonal exits using standoffs
      // Calculate orthogonal exit direction (from port to standoff)
      const startDirX = sourceStandoff.x - sourcePort.x
      const startDirY = sourceStandoff.y - sourcePort.y
      const startDirLen = Math.sqrt(startDirX * startDirX + startDirY * startDirY) || 1

      const endDirX = targetStandoff.x - targetPort.x
      const endDirY = targetStandoff.y - targetPort.y
      const endDirLen = Math.sqrt(endDirX * endDirX + endDirY * endDirY) || 1

      // Distance between standoffs determines control point extension
      const dist = Math.sqrt(
        (targetStandoff.x - sourceStandoff.x) ** 2 +
        (targetStandoff.y - sourceStandoff.y) ** 2
      )
      let extension = Math.min(dist * 0.7, 180)

      // Control points extend orthogonally from each standoff
      let cp1x = sourceStandoff.x + (startDirX / startDirLen) * extension
      let cp1y = sourceStandoff.y + (startDirY / startDirLen) * extension
      let cp2x = targetStandoff.x + (endDirX / endDirLen) * extension
      let cp2y = targetStandoff.y + (endDirY / endDirLen) * extension

      // Check for obstacles along the curve path
      const curveObstacles = findObstaclesOnCurve(
        sourceStandoff, { x: cp1x, y: cp1y }, { x: cp2x, y: cp2y }, targetStandoff,
        nodes, excludeIds
      )

      if (curveObstacles.length > 0) {
        // Obstacles found - increase extension to route around them
        const bounds = getObstacleBounds(curveObstacles, OBSTACLE_MARGIN + 30)
        const midX = (sourceStandoff.x + targetStandoff.x) / 2
        const midY = (sourceStandoff.y + targetStandoff.y) / 2

        // Determine which direction to curve away from obstacles
        const obsCenterX = (bounds.minX + bounds.maxX) / 2
        const obsCenterY = (bounds.minY + bounds.maxY) / 2

        // Curve perpendicular to the edge direction, away from obstacles
        const perpX = -(targetStandoff.y - sourceStandoff.y)
        const perpY = targetStandoff.x - sourceStandoff.x
        const perpLen = Math.sqrt(perpX * perpX + perpY * perpY) || 1

        // Determine which side of the edge the obstacle is on
        const obsSide = perpX * (obsCenterX - midX) + perpY * (obsCenterY - midY)
        const detourSign = obsSide > 0 ? -1 : 1

        // Increase extension to route around
        extension = Math.max(extension * 1.5, 120)

        // Adjust control points to curve away from obstacles
        const offsetX = (perpX / perpLen) * 60 * detourSign
        const offsetY = (perpY / perpLen) * 60 * detourSign

        cp1x = sourceStandoff.x + (startDirX / startDirLen) * extension + offsetX
        cp1y = sourceStandoff.y + (startDirY / startDirLen) * extension + offsetY
        cp2x = targetStandoff.x + (endDirX / endDirLen) * extension + offsetX
        cp2y = targetStandoff.y + (endDirY / endDirLen) * extension + offsetY
      }

      const path = [sourcePort, sourceStandoff, { x: cp1x, y: cp1y }, { x: cp2x, y: cp2y }, targetStandoff, targetPort]
      const svgPath = `M ${sourcePort.x} ${sourcePort.y} L ${sourceStandoff.x} ${sourceStandoff.y} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${targetStandoff.x} ${targetStandoff.y} L ${targetPort.x} ${targetPort.y}`
      routeResult = { path, svgPath }
    } else if (style === 'diagonal') {
      routeResult = routeDiagonal({
        startPort: sourcePort,
        startStandoff: sourceStandoff,
        endPort: targetPort,
        endStandoff: targetStandoff,
        sourceSide,
        targetSide,
        nodes,
        excludeIds,
        gridTracker,
              })
    } else {
      // orthogonal (default)
      // No channel offset: the raw midpoint already nests a fan correctly
      // (an edge to a farther target has a farther midpoint, so it turns
      // further out). The previous offset `-(srcOffset + tgtOffset) * 3` shifted
      // the outer edges back toward the node, inverting the nesting and making
      // the fan's L-paths cross. Collisions are resolved by the grid tracker.
      const channelOffset = 0

      routeResult = routeOrthogonal({
        startPort: sourcePort,
        startStandoff: sourceStandoff,
        endPort: targetPort,
        endStandoff: targetStandoff,
        sourceSide,
        targetSide,
        nodes,
        excludeIds,
        gridTracker,
        channelOffset,
              })
    }

    // Adjust endpoint for arrow visibility (all edge styles)
    const adjusted = adjustPathEndpointForArrow(routeResult.path, routeResult.svgPath, targetSide)

    result.set(edge.id, {
      id: edge.id,
      path: adjusted.path,
      svgPath: adjusted.svgPath,
      debugInfo: { srcOffset, tgtOffset, srcSide: sourceSide, tgtSide: targetSide, router: mazeRoute ? 'maze' : 'legacy', mazeFailure: mazeFailures?.get(edge.id) },
    })
  }

  return result
}
