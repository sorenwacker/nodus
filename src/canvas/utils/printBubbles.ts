/**
 * The bubbles a printed page draws when the canvas showed bubble mode
 * (PRODUCT_DESIGN.md > Printing the canvas): the canvas's circles and straight
 * edges, sized for the zoom they were seen at.
 */
import { NODE_DEFAULTS } from '../constants'
import { screenFloorRadius, MIN_DRAW_RADIUS_PX, BUBBLE_STYLE } from './bubbleRadius'
import { edgeWidthAtZoom } from '../composables/edges/useEdgeStyling'

interface BubbleNode {
  id: string
  canvas_x: number
  canvas_y: number
  width?: number
  height?: number
  color_theme?: string | null
}

interface StraightEdge {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
}

export interface PrintBubbles {
  circles: Array<{ id: string; cx: number; cy: number; r: number; fill: string }>
  lines: StraightEdge[]
  lineWidth: number
  outlineWidth: number
}

export function printBubbles(input: {
  nodes: BubbleNode[]
  edges: StraightEdge[]
  radiusOf: (nodeId: string) => number
  zoom: number
}): PrintBubbles {
  const { nodes, edges, radiusOf, zoom } = input
  return {
    circles: nodes.map(n => ({
      id: n.id,
      cx: n.canvas_x + (n.width || NODE_DEFAULTS.WIDTH) / 2,
      cy: n.canvas_y + (n.height || NODE_DEFAULTS.HEIGHT) / 2,
      r: screenFloorRadius(radiusOf(n.id), zoom, MIN_DRAW_RADIUS_PX),
      fill: n.color_theme || BUBBLE_STYLE.fill,
    })),
    lines: edges.map(({ id, x1, y1, x2, y2, color }) => ({ id, x1, y1, x2, y2, color })),
    lineWidth: edgeWidthAtZoom(zoom),
    outlineWidth: BUBBLE_STYLE.outlinePx / zoom,
  }
}
