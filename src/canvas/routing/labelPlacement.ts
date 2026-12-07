/**
 * Edge label placement (PRODUCT_DESIGN.md > Placing an edge label).
 *
 * Each label keeps its first choice when that is free, and otherwise moves
 * along its own edge to the first point whose box overlaps no label already
 * placed and no card. Labels keep their size on screen, so the boxes are
 * measured at the size the label is drawn at the current zoom.
 */
import type { Point } from './types'

export interface LabelRequest {
  id: string
  text: string
  /** The label's first choice */
  x: number
  y: number
  /** The edge as a polyline; null for a curve, which offers only its first choice */
  points: Point[] | null
}

export interface LabelObstacle {
  canvas_x: number
  canvas_y: number
  width?: number
  height?: number
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Average glyph advance of the label face, as a share of the font size */
const GLYPH_WIDTH = 0.58
/** Room between a label and the line it sits beside, in font sizes */
const CLEARANCE = 0.25
/** Points tried along each segment, as fractions of it, middle first */
const ALONG = [0.5, 0.3, 0.7, 0.15, 0.85]
/** Cell size of the lookup grid, in canvas units */
const CELL = 128

/**
 * The size a label is drawn at, in canvas units, at a zoom: labels keep their
 * size on screen, within the zoom range the edge layer clamps to.
 */
export function labelSizeAtZoom(size: number, zoom: number): number {
  return size / Math.min(Math.max(zoom, 0.2), 3)
}

/** The height of one row of labels at a font size, in canvas units */
export function labelRowHeight(fontSize: number): number {
  return 1.05 * fontSize
}

/** The width of a label at a font size, in canvas units */
export function labelWidth(text: string, fontSize: number): number {
  return text.length * GLYPH_WIDTH * fontSize
}

/**
 * The box of a label drawn centred on x with its baseline 2 units above y,
 * as the edge layer draws it.
 */
export function labelBox(text: string, x: number, y: number, fontSize: number): Box {
  const width = labelWidth(text, fontSize)
  const baseline = y - 2
  return { left: x - width / 2, right: x + width / 2, top: baseline - 0.8 * fontSize, bottom: baseline + 0.25 * fontSize }
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

/** Boxes bucketed by grid cell, so a candidate is checked only against its neighbours */
class BoxGrid {
  private cells = new Map<string, Box[]>()

  add(box: Box) {
    for (const key of this.keys(box)) {
      const list = this.cells.get(key)
      if (list) list.push(box)
      else this.cells.set(key, [box])
    }
  }

  /** Total area the box shares with the boxes in the grid */
  overlap(box: Box): number {
    const seen = new Set<Box>()
    let area = 0
    for (const key of this.keys(box)) {
      for (const other of this.cells.get(key) ?? []) {
        if (seen.has(other)) continue
        seen.add(other)
        area += overlapArea(box, other)
      }
    }
    return area
  }

  private *keys(box: Box) {
    for (let cx = Math.floor(box.left / CELL); cx <= Math.floor(box.right / CELL); cx++) {
      for (let cy = Math.floor(box.top / CELL); cy <= Math.floor(box.bottom / CELL); cy++) yield `${cx},${cy}`
    }
  }
}

function pathLength(points: Point[] | null): number {
  if (!points) return 0
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y)
  return length
}

/**
 * The positions a label may take: its first choice, then points along its
 * segments, longest segments first. On a horizontal segment the label sits
 * just above the line; on any other just to its right.
 */
function candidates(request: LabelRequest, fontSize: number): Point[] {
  const spots: Point[] = [{ x: request.x, y: request.y }]
  const points = request.points
  if (!points || points.length < 2) return spots
  const halfWidth = labelWidth(request.text, fontSize) / 2
  const segments = points.slice(1).map((end, i) => ({ start: points[i], end }))
  segments.sort((a, b) => segmentLength(b) - segmentLength(a))
  for (const fraction of ALONG) {
    for (const { start, end } of segments) {
      const x = start.x + (end.x - start.x) * fraction
      const y = start.y + (end.y - start.y) * fraction
      const horizontal = Math.abs(end.y - start.y) < 0.5
      spots.push(horizontal
        ? { x, y: y - CLEARANCE * fontSize }
        : { x: x + halfWidth + CLEARANCE * fontSize, y: y + 0.3 * fontSize })
    }
  }
  return spots
}

function segmentLength({ start, end }: { start: Point; end: Point }): number {
  return Math.abs(end.x - start.x) + Math.abs(end.y - start.y)
}

/**
 * Where each label is drawn, by edge id. Labels are placed shortest path
 * first, since those have the fewest places to go, then by id, so the same
 * graph always gets the same placement.
 */
export function placeEdgeLabels(requests: LabelRequest[], fontSize: number, obstacles: LabelObstacle[]): Map<string, Point> {
  const cards = new BoxGrid()
  for (const c of obstacles) {
    cards.add({ left: c.canvas_x, top: c.canvas_y, right: c.canvas_x + (c.width ?? 200), bottom: c.canvas_y + (c.height ?? 120) })
  }
  const labels = new BoxGrid()
  const placed = new Map<string, Point>()
  const ordered = [...requests].sort((a, b) => pathLength(a.points) - pathLength(b.points) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const request of ordered) {
    let best: { spot: Point; box: Box; cost: number } | null = null
    for (const spot of candidates(request, fontSize)) {
      const box = labelBox(request.text, spot.x, spot.y, fontSize)
      const cost = labels.overlap(box) + cards.overlap(box)
      if (!best || cost < best.cost) best = { spot, box, cost }
      if (cost === 0) break
    }
    placed.set(request.id, best!.spot)
    labels.add(best!.box)
  }
  return placed
}
