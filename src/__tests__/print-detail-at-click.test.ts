/**
 * The page's level of detail is the canvas's at the moment Print or Export is
 * chosen (PRODUCT_DESIGN.md > Printing the canvas): a zoom while the page is
 * laid out, captured or saved does not change it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import type { Node, Edge } from '../types'

const seen: Array<{ collapsed: boolean; zoom: number }> = []
let duringCapture: () => void = () => {}
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async () => {
    duringCapture()
    seen.push({ ...detail() })
  }),
}))

let detail: () => { collapsed: boolean; zoom: number } = () => ({ collapsed: false, zoom: 0 })

const card = { id: 'a', title: 'A', node_type: 'note', markdown_content: 'Body', canvas_x: 0, canvas_y: 0, width: 200, height: 120, color_theme: null } as Node
const other = { ...card, id: 'b', title: 'B', canvas_x: 1000, color_theme: '#ff0000' } as Node
const link = { id: 'ab', source_node_id: 'a', target_node_id: 'b', label: null, color: null, directed: true, link_type: 'related' } as unknown as Edge

async function setUp(zoomedOut = false, bubbles = false) {
  const { useCanvasPrint } = await import('../canvas/composables/util/useCanvasPrint')
  const scale = ref(zoomedOut ? 0.2 : 1)
  const collapsed = ref(zoomedOut)
  const print = useCanvasPrint({
    drawnStore: { filteredNodes: bubbles ? [card, other] : [card], filteredEdges: bubbles ? [link] : [], nodeLayoutVersion: 0, getNode: id => (id === 'b' ? other : card) },
    globalEdgeStyle: ref('orthogonal'),
    edgeStyleMap: ref({}),
    getNodeHeight: () => 120,
    highlightColor: computed(() => '#000'),
    selectedColor: computed(() => '#000'),
    getEdgeColor: () => '#000',
    getEdgeHighlightColor: () => '#000',
    currentTheme: ref('light'),
    renderCard: c => c ?? '',
    renderTypstMath: async () => {},
    renderMermaidDiagrams: async () => {},
    reportFailure: e => { throw new Error(e) },
    reportExportFailure: e => { throw new Error(e) },
    isSemanticZoomCollapsed: computed(() => collapsed.value),
    isLODMode: computed(() => bubbles),
    getLODRadius: id => (id === 'b' ? 30 : 10),
    fontScale: computed(() => 1),
    scale,
    edgeLabelZoomThreshold: computed(() => 0.5),
  })
  detail = () => ({ collapsed: print.printLayer.collapsed, zoom: print.printLayer.zoom })
  // The canvas zooms out past the collapse threshold once the action has started
  duringCapture = () => {
    scale.value = 0.2
    collapsed.value = true
  }
  return print
}

describe('the lines printed', () => {
  beforeEach(() => {
    seen.length = 0
    setActivePinia(createPinia())
  })

  it('are as thick as at 100 % zoom, not widened for a zoomed-out screen', async () => {
    const print = await setUp(true)
    duringCapture = () => {}
    await print.exportDrawing([], 'png')
    expect(print.printLayer.nodeBorderWidth).toBe(2)
    expect(print.printLayer.edgeStrokeWidth).toBe(1.5)
  })

  it('are not handed to the page by the canvas, whose widths follow its zoom', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf8')
    expect(canvas).not.toMatch(/<CanvasPrintLayer[^>]*:edge-stroke-width/)
  })
})

describe('the level of detail printed', () => {
  beforeEach(() => {
    seen.length = 0
    setActivePinia(createPinia())
  })

  it('is the one seen when Print was chosen', async () => {
    const { printToPdf } = await setUp()
    await printToPdf([])
    expect(seen).toEqual([{ collapsed: false, zoom: 1 }])
  })

  it('is the one seen when Export was chosen', async () => {
    const { exportDrawing } = await setUp()
    await exportDrawing([], 'png')
    expect(seen).toEqual([{ collapsed: false, zoom: 1 }])
  })
})

describe('bubble mode', () => {
  beforeEach(() => {
    seen.length = 0
    setActivePinia(createPinia())
  })

  it('prints bubbles when the canvas showed bubbles: circles sized as on screen, straight edges between centres', async () => {
    const print = await setUp(true, true)
    duringCapture = () => {}
    await print.exportDrawing([], 'png')
    const bubbles = print.printLayer.bubbles!
    // The 10-unit radius is under 4 screen px at 0.2, so it is raised to 4 / 0.2
    expect(bubbles.circles).toEqual([
      { id: 'a', cx: 100, cy: 60, r: 20, fill: '#3b82f6' },
      { id: 'b', cx: 1100, cy: 60, r: 30, fill: '#ff0000' },
    ])
    expect(bubbles.lines).toEqual([{ id: 'ab', x1: 100, y1: 60, x2: 1100, y2: 60, color: '#000' }])
    expect(bubbles.lineWidth).toBeCloseTo(7.5)
    expect(bubbles.outlineWidth).toBeCloseTo(10)
  })

  it('prints cards when the canvas showed cards', async () => {
    const print = await setUp(true, false)
    duringCapture = () => {}
    await print.exportDrawing([], 'png')
    expect(print.printLayer.bubbles).toBeNull()
  })
})
