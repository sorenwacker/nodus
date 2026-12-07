/**
 * A bubble's highlighting is one set of rules, which the canvas and the printed
 * page both draw with (PRODUCT_DESIGN.md > Printing the canvas): the page shows
 * the highlighting seen on the canvas, so the two must not drift apart.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { bubbleLook, bubbleEdgeLook, BUBBLE_STYLE } from '../canvas/utils/bubbleRadius'

const plain = { selected: false, hovered: false, highlighted: false }

describe('a bubble', () => {
  it('is drawn plain, with a thin outline, when nothing marks it', () => {
    expect(bubbleLook(10, 0.5, plain)).toEqual({ rings: [], r: 10, stroke: BUBBLE_STYLE.outline, strokeWidth: 4, layer: 0 })
  })

  it('is enlarged, ringed and outlined in blue when selected, above the others', () => {
    expect(bubbleLook(10, 0.5, { ...plain, selected: true })).toEqual({
      rings: [{ r: 16, fill: 'rgba(59, 130, 246, 0.5)' }],
      r: 10.8,
      stroke: '#3b82f6',
      strokeWidth: 6,
      layer: 2,
    })
  })

  it('has a double ring when it neighbours a selected or hovered bubble', () => {
    expect(bubbleLook(10, 0.5, { ...plain, highlighted: true })).toEqual({
      rings: [{ r: 18, fill: 'rgba(59, 130, 246, 0.3)' }, { r: 15, fill: 'rgba(59, 130, 246, 0.5)' }],
      r: 10.8,
      stroke: '#60a5fa',
      strokeWidth: 6,
      layer: 1,
    })
  })

  it('has a faint ring when hovered, at its own size', () => {
    expect(bubbleLook(10, 0.5, { ...plain, hovered: true })).toEqual({
      rings: [{ r: 16, fill: 'rgba(59, 130, 246, 0.3)' }],
      r: 10,
      stroke: '#60a5fa',
      strokeWidth: 6,
      layer: 2,
    })
  })

  it('is enlarged most while dragged', () => {
    expect(bubbleLook(10, 1, { ...plain, dragging: true }).r).toBeCloseTo(11.5)
  })
})

describe('an edge between bubbles', () => {
  it('is drawn faint while nothing is lit', () => {
    expect(bubbleEdgeLook(false, false, 2, '#111', '#0ff')).toEqual({ color: '#111', width: 2, opacity: BUBBLE_STYLE.edgeOpacity })
  })

  it('is drawn wide in the highlight colour when lit', () => {
    expect(bubbleEdgeLook(true, true, 2, '#111', '#0ff')).toEqual({ color: '#0ff', width: 4.4, opacity: 1 })
  })

  it('recedes while another is lit', () => {
    expect(bubbleEdgeLook(false, true, 2, '#111', '#0ff')).toEqual({ color: '#111', width: 2, opacity: 0.12 })
  })
})

describe('the canvas', () => {
  it('draws its bubbles by the shared rules, not rules of its own', () => {
    const canvas = readFileSync(resolve(__dirname, '../canvas/components/CanvasLODCanvas.vue'), 'utf8')
    expect(canvas).toMatch(/bubbleLook\(/)
    expect(canvas).toMatch(/bubbleEdgeLook\(/)
    expect(canvas).not.toMatch(/rgba\(59, 130, 246/)
    expect(canvas).not.toMatch(/'#60a5fa'/)
  })
})
