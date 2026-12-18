/**
 * The zoom buttons zoom about the centre of the viewport
 * (PRODUCT_DESIGN.md > How far out zoom goes).
 *
 * They changed the scale alone, which zooms about the canvas origin, the top
 * left corner of the viewport at zero offset: the part of the graph being
 * looked at slid off towards a corner with each click, while the wheel and
 * the touchpad keep the point under the pointer in place.
 */
import { describe, it, expect } from 'vitest'
import { useViewState } from '../canvas/composables/viewport/useViewState'

const RECT = { left: 0, top: 0, width: 1200, height: 800 } as DOMRect

/** The canvas point drawn at the centre of the viewport */
function centre(vs: ReturnType<typeof useViewState>) {
  return {
    x: (RECT.width / 2 - vs.offsetX.value) / vs.scale.value,
    y: (RECT.height / 2 - vs.offsetY.value) / vs.scale.value,
  }
}

function panned() {
  const vs = useViewState({ getCanvasRect: () => RECT, getContentSpan: () => ({ width: 4000, height: 3000 }) })
  vs.scale.value = 0.6
  vs.offsetX.value = -350
  vs.offsetY.value = 120
  return vs
}

describe('the zoom buttons', () => {
  it('keep the point at the centre of the viewport in place when zooming in', () => {
    const vs = panned()
    const before = centre(vs)
    vs.zoomIn()

    expect(vs.scale.value).toBeCloseTo(0.75)
    expect(centre(vs).x).toBeCloseTo(before.x)
    expect(centre(vs).y).toBeCloseTo(before.y)
  })

  it('keep the point at the centre of the viewport in place when zooming out', () => {
    const vs = panned()
    const before = centre(vs)
    vs.zoomOut()

    expect(vs.scale.value).toBeCloseTo(0.48)
    expect(centre(vs).x).toBeCloseTo(before.x)
    expect(centre(vs).y).toBeCloseTo(before.y)
  })
})
