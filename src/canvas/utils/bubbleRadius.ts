/**
 * Screen-size floors for bubble-mode circles
 * (PRODUCT_DESIGN.md > Circle size in bubble mode).
 *
 * A circle's radius is in canvas units, so zooming out shrinks it with the
 * view. The floors keep every node visible and pressable on screen.
 */

/** Smallest radius, in screen pixels, a circle is drawn at. */
export const MIN_DRAW_RADIUS_PX = 4

/** Smallest radius, in screen pixels, a node may be pressed at. */
export const MIN_HIT_RADIUS_PX = 9

/** The canvas radius, raised so it is never below `minPx` on screen. */
export function screenFloorRadius(radius: number, scale: number, minPx: number): number {
  return Math.max(radius, minPx / scale)
}

/**
 * How a circle and its edges are painted, shared by the canvas and the printed
 * page so the two draw the same bubbles (PRODUCT_DESIGN.md > Printing the canvas).
 */
export const BUBBLE_STYLE = {
  /** A node with no colour of its own */
  fill: '#3b82f6',
  outline: 'rgba(255, 255, 255, 0.3)',
  /** Outline width in screen pixels */
  outlinePx: 2,
  /** Opacity of an edge while none is lit */
  edgeOpacity: 0.35,
} as const

/** The highlight blue of a selected bubble, and the lighter one of a hovered or neighbouring bubble */
const SELECTED_BLUE = '#3b82f6'
const LIT_BLUE = '#60a5fa'
const ringFill = (alpha: number) => `rgba(59, 130, 246, ${alpha})`

export interface BubbleState {
  selected: boolean
  hovered: boolean
  /** A neighbour of a selected or hovered bubble */
  highlighted: boolean
  dragging?: boolean
}

export interface BubbleLook {
  /** Rings under the circle, outermost first, in canvas units */
  rings: Array<{ r: number; fill: string }>
  r: number
  stroke: string
  strokeWidth: number
  /** Drawing order: plain 0, neighbours 1, selected and hovered 2 on top */
  layer: 0 | 1 | 2
}

/**
 * How a bubble of radius `r` is painted at zoom `scale`, on the canvas and the
 * printed page alike (PRODUCT_DESIGN.md > Printing the canvas).
 */
export function bubbleLook(r: number, scale: number, s: BubbleState): BubbleLook {
  const rings: BubbleLook['rings'] = []
  if (s.highlighted && !s.selected) rings.push({ r: r + 8, fill: ringFill(0.3) }, { r: r + 5, fill: ringFill(0.5) })
  if (s.selected || s.hovered) rings.push({ r: r + 6, fill: ringFill(s.selected ? 0.5 : 0.3) })
  const marked = s.selected || s.hovered || s.highlighted
  return {
    rings,
    r: r * (s.dragging ? 1.15 : s.selected || s.highlighted ? 1.08 : 1),
    stroke: s.selected ? SELECTED_BLUE : marked ? LIT_BLUE : BUBBLE_STYLE.outline,
    strokeWidth: (marked ? 3 : BUBBLE_STYLE.outlinePx) / scale,
    layer: s.selected || s.hovered ? 2 : s.highlighted ? 1 : 0,
  }
}

/**
 * How an edge between bubbles is painted: a lit edge wide in the highlight
 * colour, and while one is lit the rest recede, since the highlight colour
 * alone does not stand out from the teal mesh.
 */
export function bubbleEdgeLook(isLit: boolean, anyLit: boolean, width: number, color: string, highlightColor: string) {
  return {
    color: isLit ? highlightColor : color,
    width: isLit ? width * 2.2 : width,
    opacity: isLit ? 1 : anyLit ? 0.12 : BUBBLE_STYLE.edgeOpacity,
  }
}
