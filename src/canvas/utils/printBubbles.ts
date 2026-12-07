/**
 * The bubbles a printed page draws when the canvas showed bubble mode
 * (PRODUCT_DESIGN.md > Printing the canvas): the canvas's circles and straight
 * edges, sized for the zoom they were seen at and highlighted as they were.
 */
import { NODE_DEFAULTS } from '../constants'
import { screenFloorRadius, MIN_DRAW_RADIUS_PX, BUBBLE_STYLE, bubbleLook, bubbleEdgeLook, type BubbleLook } from './bubbleRadius'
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
  /** In drawing order: plain, then neighbours, then selected and hovered */
  circles: Array<{ id: string; cx: number; cy: number; fill: string } & BubbleLook>
  lines: Array<StraightEdge & { width: number; opacity: number }>
}

/** What the canvas highlighted: selected and hovered bubbles, their neighbours, the lit edges */
export interface BubbleHighlight {
  selected: ReadonlySet<string>
  hovered: string | null
  neighbours: ReadonlySet<string>
  edges: ReadonlySet<string>
  color: string
}

export function printBubbles(input: {
  nodes: BubbleNode[]
  edges: StraightEdge[]
  radiusOf: (nodeId: string) => number
  zoom: number
  lit: BubbleHighlight
}): PrintBubbles {
  const { nodes, edges, radiusOf, zoom, lit } = input
  const width = edgeWidthAtZoom(zoom)
  const circles = nodes.map(n => ({
    id: n.id,
    cx: n.canvas_x + (n.width || NODE_DEFAULTS.WIDTH) / 2,
    cy: n.canvas_y + (n.height || NODE_DEFAULTS.HEIGHT) / 2,
    fill: n.color_theme || BUBBLE_STYLE.fill,
    ...bubbleLook(screenFloorRadius(radiusOf(n.id), zoom, MIN_DRAW_RADIUS_PX), zoom, {
      selected: lit.selected.has(n.id),
      hovered: lit.hovered === n.id,
      highlighted: lit.neighbours.has(n.id),
    }),
  }))
  return {
    // Stable sort keeps the canvas's order within a layer
    circles: circles.sort((a, b) => a.layer - b.layer),
    lines: edges.map(({ id, x1, y1, x2, y2, color }) => ({
      id, x1, y1, x2, y2,
      ...bubbleEdgeLook(lit.edges.has(id), lit.edges.size > 0, width, color, lit.color),
    })),
  }
}
