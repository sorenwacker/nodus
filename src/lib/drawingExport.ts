/**
 * The region and resolution of an exported drawing (PRODUCT_DESIGN.md >
 * Exporting the canvas as PNG or PDF).
 */

export type DrawingFormat = 'png' | 'pdf'

/** Pixels of the PNG per canvas unit */
const PIXELS_PER_UNIT = 2
/** The longest side of a PNG, in pixels */
export const MAX_EXPORT_PIXELS = 8192

type Size = { width: number; height: number }

/** Where the drawing sits in the window during a capture, and its scale */
export interface CaptureFrame {
  x: number
  y: number
  scale: number
  windowWidth: number
  windowHeight: number
}

/** Where the drawing sits when scaled to fit the window, centred, proportions kept */
export function fittedRect(page: Size, viewport: Size): { x: number; y: number; width: number; height: number } {
  const scale = Math.min(viewport.width / page.width, viewport.height / page.height)
  const width = page.width * scale
  const height = page.height * scale
  return { x: (viewport.width - width) / 2, y: (viewport.height - height) / 2, width, height }
}

/** The PNG's width in pixels: two per canvas unit, the longer side at most MAX_EXPORT_PIXELS */
export function exportPixelWidth(page: Size): number {
  const longest = Math.max(page.width, page.height) * PIXELS_PER_UNIT
  return Math.round(page.width * PIXELS_PER_UNIT * Math.min(1, MAX_EXPORT_PIXELS / longest))
}

/** Whether the web view's capture is connected: macOS only (WKWebView) */
export function canExportDrawing(userAgent: string = navigator.userAgent): boolean {
  return userAgent.includes('Macintosh')
}
