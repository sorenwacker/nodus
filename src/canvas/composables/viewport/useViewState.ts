/**
 * View state composable
 * Manages canvas scale, offset, persistence, and centering
 */
import { ref, computed, onUnmounted } from 'vue'
import { ZOOM_LIMITS } from '../../constants'

const VIEW_STORAGE_KEY = 'nodus-canvas-view'

export interface ViewState {
  scale: number
  offsetX: number
  offsetY: number
}

export interface UseViewStateOptions {
  /** Get canvas element bounding rect */
  getCanvasRect: () => DOMRect | null
  /** Get the span of the current content, for the dynamic zoom-out floor */
  getContentSpan?: () => { width: number; height: number } | null
  /** Default scale if no saved state */
  defaultScale?: number
}

export function useViewState(options: UseViewStateOptions) {
  const { getCanvasRect, getContentSpan, defaultScale = 1 } = options

  // Load saved view state from localStorage
  function loadViewState(): ViewState | null {
    try {
      const stored = localStorage.getItem(VIEW_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (
          typeof parsed.scale === 'number' &&
          typeof parsed.offsetX === 'number' &&
          typeof parsed.offsetY === 'number'
        ) {
          return parsed
        }
      }
    } catch {
      /* ignore */
    }
    return null
  }

  const savedView = loadViewState()
  const scale = ref(savedView?.scale ?? defaultScale)
  const offsetX = ref(savedView?.offsetX ?? 0)
  const offsetY = ref(savedView?.offsetY ?? 0)
  const isZooming = ref(false)

  let zoomTimeout: number | null = null
  let viewSaveTimeout: number | null = null

  // Save view state to localStorage
  function saveViewState() {
    try {
      localStorage.setItem(
        VIEW_STORAGE_KEY,
        JSON.stringify({
          scale: scale.value,
          offsetX: offsetX.value,
          offsetY: offsetY.value,
        })
      )
    } catch {
      /* ignore */
    }
  }

  // Debounced save
  function scheduleSaveViewState() {
    if (viewSaveTimeout) clearTimeout(viewSaveTimeout)
    viewSaveTimeout = window.setTimeout(saveViewState, 500)
  }

  // Center the grid so origin (0,0) is in the middle of the viewport
  function centerGrid() {
    const rect = getCanvasRect()
    if (rect) {
      offsetX.value = rect.width / 2
      offsetY.value = rect.height / 2
    }
  }

  /**
   * The deepest zoom-out the user may reach, from the content itself.
   *
   * A fixed floor serves every workspace the same, and the same number that
   * lets a 69,000px layout fit lets an 11,000px one shrink to a smudge and
   * the pointer travel two hundred canvas px per mouse px - the view ends up
   * megapixels from the graph with nothing on screen to navigate back by.
   * The floor is therefore set well below the fit scale - the view reaches
   * about four times the graph's own extent - and always below the semantic
   * zoom collapse threshold. Capping it at 0.5 put the furthest the view
   * could travel at exactly the scale where cards collapse to titles, so
   * that overview could not be reached at all and zoom-out appeared to stop
   * for no reason (PRODUCT_DESIGN.md > How far out zoom goes).
   * ZOOM_LIMITS.MIN remains the absolute bound (content unknown, or vast),
   * which is what keeps the smudge from returning.
   */
  function minZoom(): number {
    const span = getContentSpan?.()
    const rect = getCanvasRect()
    if (!span || !rect || span.width <= 0 || span.height <= 0) return ZOOM_LIMITS.MIN
    const fit = Math.min(rect.width / (span.width + 100), rect.height / (span.height + 100))
    return Math.min(0.1, Math.max(ZOOM_LIMITS.MIN, fit * 0.25))
  }

  /**
   * Zoom by a factor about the centre of the viewport, as the wheel zooms
   * about the pointer. Changing the scale alone zoomed about the canvas
   * origin, so what was being looked at slid towards a corner with each click
   * (PRODUCT_DESIGN.md > How far out zoom goes).
   */
  function zoomAboutCentre(factor: number) {
    const next = Math.min(Math.max(scale.value * factor, minZoom()), ZOOM_LIMITS.MAX)
    const rect = getCanvasRect()
    if (rect) {
      const change = next / scale.value
      const cx = rect.width / 2
      const cy = rect.height / 2
      offsetX.value = cx - (cx - offsetX.value) * change
      offsetY.value = cy - (cy - offsetY.value) * change
    }
    scale.value = next
    scheduleSaveViewState()
  }

  function zoomIn() {
    zoomAboutCentre(1.25)
  }

  function zoomOut() {
    zoomAboutCentre(0.8)
  }

  // Set zooming flag with auto-clear
  function startZooming() {
    isZooming.value = true
    if (zoomTimeout) clearTimeout(zoomTimeout)
    zoomTimeout = window.setTimeout(() => {
      isZooming.value = false
    }, 150)
  }

  /** Dot spacing of the background grid, in screen px. Matches `background-size`
   *  on `.canvas-grid` (canvas-viewport.css). */
  const GRID_SIZE = 24

  // The single pan-and-zoom transform. Both the content layer and the node card
  // layer carry it, so a pan frame patches two styles rather than restyling
  // every node and edge (PRODUCT_DESIGN.md > Canvas rendering). 2D on purpose:
  // a 3D transform reintroduces z-axis artefacts when zoomed in.
  const transform = computed(
    () => `translate(${offsetX.value}px, ${offsetY.value}px) scale(${scale.value})`
  )

  // The grid is screen-space and periodic, so it only ever has to move within
  // one cell: translating by the offset modulo GRID_SIZE shows the same dots as
  // translating by the whole offset, and keeps the layer's transform bounded.
  // This replaces a `background-position` binding, which invalidated paint for
  // the entire viewport on every pan frame - the one surface that cannot be
  // composited away (canvas-viewport.css > .canvas-grid).
  const gridTransform = computed(() => {
    const x = ((offsetX.value % GRID_SIZE) + GRID_SIZE) % GRID_SIZE
    const y = ((offsetY.value % GRID_SIZE) + GRID_SIZE) % GRID_SIZE
    return `translate(${x}px, ${y}px)`
  })

  // Screen to canvas coordinate conversion
  function screenToCanvas(screenX: number, screenY: number) {
    const rect = getCanvasRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (screenX - rect.left - offsetX.value) / scale.value,
      y: (screenY - rect.top - offsetY.value) / scale.value,
    }
  }

  // Canvas to screen coordinate conversion
  function canvasToScreen(canvasX: number, canvasY: number) {
    const rect = getCanvasRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: canvasX * scale.value + offsetX.value + rect.left,
      y: canvasY * scale.value + offsetY.value + rect.top,
    }
  }

  // Get viewport center in canvas coordinates
  function getViewportCenter() {
    const rect = getCanvasRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (rect.width / 2 - offsetX.value) / scale.value,
      y: (rect.height / 2 - offsetY.value) / scale.value,
    }
  }

  // Cleanup on unmount
  onUnmounted(() => {
    if (zoomTimeout) clearTimeout(zoomTimeout)
    if (viewSaveTimeout) clearTimeout(viewSaveTimeout)
  })

  return {
    // State
    scale,
    offsetX,
    offsetY,
    isZooming,
    hasSavedView: savedView !== null,

    // Derived transforms
    transform,
    gridTransform,

    // Methods
    saveViewState,
    scheduleSaveViewState,
    centerGrid,
    zoomIn,
    zoomOut,
    minZoom,
    startZooming,
    screenToCanvas,
    canvasToScreen,
    getViewportCenter,
  }
}

export type UseViewStateReturn = ReturnType<typeof useViewState>
