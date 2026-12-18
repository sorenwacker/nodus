/**
 * The page's level of detail is the canvas's at the moment Print or Export is
 * chosen (PRODUCT_DESIGN.md > Printing the canvas): a zoom while the page is
 * laid out, captured or saved does not change it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import type { Node, Edge } from '../types'
import { BUBBLE_STYLE } from '../canvas/utils/bubbleRadius'

// What the layer held while the capture ran; it is released once the export ends
const seen: Array<{ collapsed: boolean; zoom: number; bubbles: ReturnType<typeof printBubblesOf> }> = []
function printBubblesOf(print: { printLayer: { bubbles: unknown } }) {
  return print.printLayer.bubbles as { circles: Array<{ id: string; layer: number; rings: unknown[]; stroke: string }>; lines: Array<{ id: string; opacity: number; width: number; color: string }> } | null
}
let duringCapture: () => void = () => {}
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async () => {
    duringCapture()
    seen.push({ ...detail() })
  }),
}))

let detail: () => (typeof seen)[number] = () => ({ collapsed: false, zoom: 0, bubbles: null })

const card = { id: 'a', title: 'A', node_type: 'note', markdown_content: 'Body', canvas_x: 0, canvas_y: 0, width: 200, height: 120, color_theme: null } as Node
const other = { ...card, id: 'b', title: 'B', canvas_x: 1000, color_theme: '#ff0000' } as Node
const link = { id: 'ab', source_node_id: 'a', target_node_id: 'b', label: null, color: null, directed: true, link_type: 'related' } as unknown as Edge

async function setUp(zoomedOut = false, bubbles = false, selectedAtClick: string[] = []) {
  const { useCanvasPrint } = await import('../canvas/composables/util/useCanvasPrint')
  const scale = ref(zoomedOut ? 0.2 : 1)
  const collapsed = ref(zoomedOut)
  // What the canvas highlights: the selected cards, the edges at them and their neighbours
  const selected = ref<string[]>(selectedAtClick)
  const edges = bubbles ? [link] : []
  const touching = () => edges.filter(e => selected.value.includes(e.source_node_id) || selected.value.includes(e.target_node_id))
  const print = useCanvasPrint({
    drawnStore: { filteredNodes: bubbles ? [card, other] : [card], filteredEdges: bubbles ? [link] : [], nodeLayoutVersion: 0, getNode: id => (id === 'b' ? other : card) },
    globalEdgeStyle: ref('orthogonal'),
    edgeStyleMap: ref({}),
    getNodeHeight: () => 120,
    highlightColor: computed(() => '#0ff'),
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
    highlight: {
      selectedNodeIds: computed(() => selected.value),
      hoveredNodeId: ref(null),
      selectedEdge: ref(null),
      highlightedEdgeIds: computed(() => new Set(touching().map(e => e.id))),
      highlightedNodeIds: computed(() => new Set(touching().flatMap(e => [e.source_node_id, e.target_node_id]).filter(id => !selected.value.includes(id)))),
    },
  })
  detail = () => ({ collapsed: print.printLayer.collapsed, zoom: print.printLayer.zoom, bubbles: printBubblesOf(print) })
  // The canvas zooms out past the collapse threshold once the action has started
  duringCapture = () => {
    scale.value = 0.2
    collapsed.value = true
    selected.value = []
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
    expect(seen).toMatchObject([{ collapsed: false, zoom: 1 }])
  })

  it('is the one seen when Export was chosen', async () => {
    const { exportDrawing } = await setUp()
    await exportDrawing([], 'png')
    expect(seen).toMatchObject([{ collapsed: false, zoom: 1 }])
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
    const bubbles = seen[0].bubbles!
    // The 10-unit radius is under 4 screen px at 0.2, so it is raised to 4 / 0.2
    // Outline and line widths are the canvas's at 0.2: 2 / 0.2 and 1.5 / 0.2
    expect(bubbles.circles).toEqual([
      { id: 'a', cx: 100, cy: 60, fill: '#3b82f6', rings: [], r: 20, stroke: BUBBLE_STYLE.outline, strokeWidth: 10, layer: 0 },
      { id: 'b', cx: 1100, cy: 60, fill: '#ff0000', rings: [], r: 30, stroke: BUBBLE_STYLE.outline, strokeWidth: 10, layer: 0 },
    ])
    expect(bubbles.lines).toHaveLength(1)
    expect(bubbles.lines[0]).toMatchObject({ id: 'ab', x1: 100, y1: 60, x2: 1100, y2: 60, color: '#000', opacity: BUBBLE_STYLE.edgeOpacity })
    expect(bubbles.lines[0].width).toBeCloseTo(7.5)
  })

  it('prints cards when the canvas showed cards', async () => {
    const print = await setUp(true, false)
    duringCapture = () => {}
    await print.exportDrawing([], 'png')
    expect(seen[0].bubbles).toBeNull()
  })
})

describe('the highlighting printed', () => {
  beforeEach(() => {
    seen.length = 0
    setActivePinia(createPinia())
  })

  it('is the bubble highlighting seen when Export was chosen: the selected circle ringed, its edge lit, its neighbour marked', async () => {
    const print = await setUp(true, true, ['a'])
    await print.exportDrawing([], 'png')
    const { circles, lines } = seen[0].bubbles!
    const a = circles.find(c => c.id === 'a')!
    const b = circles.find(c => c.id === 'b')!
    expect(a).toMatchObject({ stroke: '#3b82f6', layer: 2 })
    expect(a.rings).toHaveLength(1)
    expect(b).toMatchObject({ stroke: '#60a5fa', layer: 1 })
    expect(b.rings).toHaveLength(2)
    // Drawn in the canvas's order: the selected circle on top
    expect(circles.map(c => c.id)).toEqual(['b', 'a'])
    expect(lines[0]).toMatchObject({ color: '#0ff', opacity: 1 })
  })

  it('is the card highlighting seen when Print was chosen: the selected card and its lit edges', async () => {
    const print = await setUp(false, false, ['a'])
    await print.printToPdf([])
    expect(print.printLayer.selectedNodeIds).toEqual(['a'])
  })

  it('is nothing when nothing was selected', async () => {
    const print = await setUp(true, true)
    duringCapture = () => {}
    await print.exportDrawing([], 'png')
    expect(seen[0].bubbles!.circles.every(c => c.layer === 0 && c.rings.length === 0)).toBe(true)
    expect(seen[0].bubbles!.lines[0].opacity).toBe(BUBBLE_STYLE.edgeOpacity)
  })
})

/**
 * The printed cards are a copy taken when Print or Export is chosen, and an
 * export releases it (PRODUCT_DESIGN.md > Printing the canvas).
 *
 * The layer read the live store and was never released, so after the first
 * print it kept every printed card in the DOM and re-routed their edges on
 * every change to the canvas for the rest of the session.
 */
describe('the cards held for printing', () => {
  beforeEach(() => {
    seen.length = 0
    setActivePinia(createPinia())
  })

  it('are released once an export ends', async () => {
    const print = await setUp(false, true)
    duringCapture = () => {}
    await print.exportDrawing([], 'png')

    expect(seen[0].bubbles).not.toBeNull()
    expect(print.printLayer.nodes).toEqual([])
    expect(print.printLayer.renderedContent).toEqual({})
  })

  it('do not follow the canvas after Print', async () => {
    const { reactive } = await import('vue')
    const { useCanvasPrint } = await import('../canvas/composables/util/useCanvasPrint')
    const live = reactive({ filteredNodes: [card], filteredEdges: [] as Edge[], nodeLayoutVersion: 0, getNode: () => card })
    const print = useCanvasPrint({
      drawnStore: live,
      globalEdgeStyle: ref('orthogonal'), edgeStyleMap: ref({}), getNodeHeight: () => 120,
      highlightColor: computed(() => '#0ff'), selectedColor: computed(() => '#000'),
      getEdgeColor: () => '#000', getEdgeHighlightColor: () => '#000', currentTheme: ref('light'),
      renderCard: c => c ?? '', renderTypstMath: async () => {}, renderMermaidDiagrams: async () => {},
      reportFailure: e => { throw new Error(e) }, reportExportFailure: e => { throw new Error(e) },
      isSemanticZoomCollapsed: computed(() => false), isLODMode: computed(() => false), getLODRadius: () => 10,
      fontScale: computed(() => 1), scale: ref(1), edgeLabelZoomThreshold: computed(() => 0.5),
      highlight: { selectedNodeIds: computed(() => []), hoveredNodeId: ref(null), selectedEdge: ref(null), highlightedEdgeIds: computed(() => new Set<string>()), highlightedNodeIds: computed(() => new Set<string>()) },
    })
    await print.printToPdf([])
    expect(print.printLayer.nodes.map(n => n.canvas_x)).toEqual([0])

    // The user keeps working: the card moves
    live.filteredNodes = [{ ...card, canvas_x: 500 }]
    live.nodeLayoutVersion++

    expect(print.printLayer.nodes.map(n => n.canvas_x)).toEqual([0])
  })
})

