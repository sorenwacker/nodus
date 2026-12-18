/**
 * Where a new card goes when the caller gave no position
 * (PRODUCT_DESIGN.md > Placing a new card).
 *
 * Beside the card it belongs to, or at the caller's usual point, and never on
 * top of another card.
 */

export interface Point {
  x: number
  y: number
}

export interface Rect extends Point {
  width: number
  height: number
}

/** The size of a card created without one */
export const NEW_CARD_SIZE = { width: 200, height: 120 }

/** The gap the grid layouts leave between cards */
const GAP = 96
/** The space kept clear around every card */
const MARGIN = 24
/** How far out the search goes before giving up on a free spot nearby */
const MAX_RINGS = 200

function isRect(anchor: Point | Rect): anchor is Rect {
  return 'width' in anchor && 'height' in anchor
}

function isFree(spot: Rect, others: Rect[]): boolean {
  return !others.some(
    o =>
      spot.x < o.x + o.width + MARGIN &&
      spot.x + spot.width + MARGIN > o.x &&
      spot.y < o.y + o.height + MARGIN &&
      spot.y + spot.height + MARGIN > o.y
  )
}

/** Right, below, left and above the anchor, `ring` cards out */
function aroundAnchor(anchor: Rect, size: { width: number; height: number }, ring: number): Point[] {
  const stepX = (ring - 1) * (size.width + GAP)
  const stepY = (ring - 1) * (size.height + GAP)
  return [
    { x: anchor.x + anchor.width + GAP + stepX, y: anchor.y },
    { x: anchor.x, y: anchor.y + anchor.height + GAP + stepY },
    { x: anchor.x - GAP - size.width - stepX, y: anchor.y },
    { x: anchor.x, y: anchor.y - GAP - size.height - stepY },
  ]
}

/**
 * The first free position for a card of `size` near `anchor`: beside it when
 * it is a card, at it or beside it when it is a point. `others` are the
 * workspace's cards; none of them moves.
 */
export function placeCard(options: {
  anchor: Point | Rect
  size: { width: number; height: number }
  others: Rect[]
}): Point {
  const { anchor, size, others } = options
  const fits = (p: Point) => isFree({ ...p, ...size }, others)

  if (!isRect(anchor) && fits(anchor)) return { x: anchor.x, y: anchor.y }
  const around: Rect = isRect(anchor) ? anchor : { ...anchor, ...size }

  for (let ring = 1; ring <= MAX_RINGS; ring++) {
    const free = aroundAnchor(around, size, ring).find(fits)
    if (free) return free
  }
  return aroundAnchor(around, size, MAX_RINGS + 1)[0]
}

/** A card as the rectangle it covers */
export function cardRect(node: { canvas_x: number; canvas_y: number; width?: number; height?: number }): Rect {
  return {
    x: node.canvas_x,
    y: node.canvas_y,
    width: node.width || NEW_CARD_SIZE.width,
    height: node.height || NEW_CARD_SIZE.height,
  }
}

/**
 * Places a run of new cards: each at the point it is asked for if that is
 * free, else at the nearest free spot, clear of the workspace's cards and of
 * the cards placed before it. The batch tools laid their cards on a fixed
 * grid from the centre of the view, over whatever was there.
 */
export function cardPlacer(others: Rect[], snap: (value: number) => number = v => v) {
  const taken = [...others]
  return (wanted: Point): Point => {
    const free = placeCard({ anchor: wanted, size: NEW_CARD_SIZE, others: taken })
    const placed = { x: snap(free.x), y: snap(free.y) }
    taken.push({ ...placed, ...NEW_CARD_SIZE })
    return placed
  }
}
