/**
 * Print the canvas as the canvas draws it, or export that drawing as PNG or
 * PDF (PRODUCT_DESIGN.md > Printing the canvas; Exporting the canvas as PNG or
 * PDF).
 *
 * The printed cards are laid out on a layer of their own with the canvas's
 * card component and content, their edges routed by the canvas's routing in
 * card mode. The page goes to the system print dialog, or the web view
 * captures it and the backend saves it.
 */
import { computed, nextTick, reactive, ref, type ComputedRef, type Ref, shallowRef } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { nodesToPrint, edgesToPrint, printPage } from '../../../lib/printPage'
import { fittedRect, exportPixelWidth, type CaptureFrame, type DrawingFormat } from '../../../lib/drawingExport'
import { useEdgeRouting } from '../edges/useEdgeRouting'
import { useEdgeVisibility } from '../edges/useEdgeVisibility'
import { useCanvasNodeStyle } from '../nodes/useCanvasNodeStyle'
import { BORDER_SCREEN_PX } from '../viewport/useStyleScale'
import { edgeWidthAtZoom } from '../edges/useEdgeStyling'
import { printBubbles } from '../../utils/printBubbles'
import type { Node, Edge } from '../../../types'

export interface UseCanvasPrintContext {
  /** The store as the canvas draws it */
  drawnStore: { filteredNodes: Node[]; filteredEdges: Edge[]; nodeLayoutVersion: number; getNode: (id: string) => Node | undefined }
  globalEdgeStyle: Ref<string>
  edgeStyleMap: Ref<Record<string, string>>
  getNodeHeight: (node: { height?: number; markdown_content: string | null }, respectCollapse?: boolean) => number
  highlightColor: ComputedRef<string>
  selectedColor: ComputedRef<string>
  colorEdgesBySource?: Ref<boolean>
  hideWikilinkEdges?: Ref<boolean>
  hideStorylineEdges?: Ref<boolean>
  getEdgeColor: (edge: { link_type: string; color?: string | null }) => string
  getEdgeHighlightColor: (colorTheme: string | null) => string
  currentTheme: Ref<string>
  /** The canvas's level of detail and the zoom it follows, so the page shows what is seen */
  isSemanticZoomCollapsed: ComputedRef<boolean>
  /** Whether the canvas draws bubbles, and a bubble's radius */
  isLODMode: ComputedRef<boolean>
  getLODRadius: (nodeId: string) => number
  fontScale: ComputedRef<number>
  scale: Ref<number>
  edgeLabelZoomThreshold: ComputedRef<number>
  /** What the canvas highlights, printed as seen */
  highlight: {
    selectedNodeIds: ComputedRef<string[]>
    hoveredNodeId: Ref<string | null>
    selectedEdge: Ref<string | null>
    highlightedEdgeIds: ComputedRef<Set<string>>
    highlightedNodeIds: ComputedRef<Set<string>>
    highlightAllEdges?: Ref<boolean>
  }
  /** How the canvas renders a card's content */
  renderCard: (content: string | null, node: Node) => string
  renderTypstMath: () => Promise<void>
  renderMermaidDiagrams: () => Promise<void>
  /** Says why the page could not be printed */
  reportFailure: (error: string) => void
  /** Says why the drawing could not be exported */
  reportExportFailure: (error: string) => void
}

const PAGE_STYLE_ID = 'nodus-print-page'

export function useCanvasPrint(ctx: UseCanvasPrintContext) {
  // A copy of the cards and edges taken when Print or Export is chosen, null
  // otherwise: nothing below is computed without one. The layer read the live
  // store and was never released, so after the first print it kept every
  // printed card in the DOM and re-routed their edges on every change to the
  // canvas for the rest of the session (PRODUCT_DESIGN.md > Printing the canvas)
  const printed = shallowRef<{ nodes: Node[]; edges: Edge[]; version: number } | null>(null)
  const printedNodes = computed(() => printed.value?.nodes ?? [])
  const printedEdges = computed(() => printed.value?.edges ?? [])

  // Lines at their 100 % zoom widths: the canvas widens them as it zooms out
  // to keep them thin on screen, which on a full-size page made them several
  // times too thick (PRODUCT_DESIGN.md > Printing the canvas)
  const nodeBorderWidth = computed(() => BORDER_SCREEN_PX)
  const edgeStrokeWidth = computed(() => edgeWidthAtZoom(1))

  // The canvas's level of detail and highlighting when Print or Export was
  // chosen, kept for the whole action: a zoom or a click while the page is
  // laid out or saved does not change it
  const nothingLit = { selected: [] as string[], hovered: null as string | null, edge: null as string | null, edges: new Set<string>(), nodes: new Set<string>(), all: false }
  const seen = ref({ collapsed: false, bubbles: false, zoom: 1, lit: nothingLit })
  const litHovered = ref<string | null>(null)
  const litEdge = ref<string | null>(null)
  const litAll = ref(false)
  function takeDetailFromCanvas() {
    const h = ctx.highlight
    const lit = {
      selected: [...h.selectedNodeIds.value],
      hovered: h.hoveredNodeId.value,
      edge: h.selectedEdge.value,
      edges: new Set(h.highlightedEdgeIds.value),
      nodes: new Set(h.highlightedNodeIds.value),
      all: h.highlightAllEdges?.value ?? false,
    }
    seen.value = { collapsed: ctx.isSemanticZoomCollapsed.value, bubbles: ctx.isLODMode.value, zoom: ctx.scale.value, lit }
    litHovered.value = lit.hovered
    litEdge.value = lit.edge
    litAll.value = lit.all
  }

  // The canvas's own routing over the printed cards, so the edges run as they
  // do on the canvas: between cards, or straight between bubbles
  const printStore = {
    get nodeLayoutVersion() { return printed.value?.version ?? 0 },
    get nodes() { return printedNodes.value },
    get edges() { return printedEdges.value },
    get filteredEdges() { return printedEdges.value },
  }
  const { edgeLines } = useEdgeRouting({
    store: printStore,
    displayNodes: printedNodes,
    neighborhoodMode: ref(false),
    focusNodeId: ref(null),
    isMassiveGraph: computed(() => false),
    isHugeGraph: computed(() => false),
    isLODMode: computed(() => seen.value.bubbles),
    globalEdgeStyle: ctx.globalEdgeStyle,
    edgeStyleMap: ctx.edgeStyleMap,
    getNodeHeight: ctx.getNodeHeight,
  })
  // Drawn as the canvas draws them, lit as they were
  const { visibleEdgeLines: printEdges, canvasEdges } = useEdgeVisibility({
    edgeLines,
    totalEdgeCount: computed(() => printedEdges.value.length),
    visibleNodeIds: computed(() => new Set(printedNodes.value.map(n => n.id))),
    hoveredNodeId: litHovered,
    selectedNodeIds: computed(() => seen.value.lit.selected),
    selectedEdge: litEdge,
    highlightedEdgeIds: computed(() => seen.value.lit.edges),
    highlightAllEdges: litAll,
    colorEdgesBySource: ctx.colorEdgesBySource,
    hideWikilinkEdges: ctx.hideWikilinkEdges,
    hideStorylineEdges: ctx.hideStorylineEdges,
    edgeStrokeWidth,
    highlightColor: ctx.highlightColor,
    selectedColor: ctx.selectedColor,
    getEdgeColor: ctx.getEdgeColor,
    getEdgeHighlightColor: ctx.getEdgeHighlightColor,
    getNode: ctx.drawnStore.getNode,
  })

  const page = computed(() => printPage(printedNodes.value))
  // Rendered here rather than read from the canvas, which renders only the
  // cards near the screen
  const content = ref<Record<string, string>>({})

  // Bubble mode prints the canvas's bubbles, sized for the zoom they were seen
  // at and highlighted as they were
  const bubbles = computed(() => {
    if (!seen.value.bubbles) return null
    const { selected, hovered, nodes, edges } = seen.value.lit
    const lit = { selected: new Set(selected), hovered, neighbours: nodes, edges, color: ctx.highlightColor.value }
    return printBubbles({ nodes: printedNodes.value, edges: canvasEdges.value, radiusOf: ctx.getLODRadius, zoom: seen.value.zoom, lit })
  })

  // A card's style on the page: the canvas's at that zoom, collapsed to its
  // title when the canvas was, highlighted as it was, and not being resized
  const { getNodeStyle: cardStyle } = useCanvasNodeStyle({
    fontScale: ctx.fontScale,
    resizingNode: ref(null),
    resizePreview: ref({ x: 0, y: 0, width: 0, height: 0 }),
    nodeZOrder: ref(new Map()),
    nodeBorderWidth,
    isSemanticZoomCollapsed: computed(() => seen.value.collapsed),
    selectedNodeIds: computed(() => seen.value.lit.selected),
    highlightedNodeIds: computed(() => seen.value.lit.nodes),
    currentTheme: ctx.currentTheme,
  })

  function setPageSize(width: number, height: number) {
    let el = document.getElementById(PAGE_STYLE_ID)
    if (!el) {
      el = document.createElement('style')
      el.id = PAGE_STYLE_ID
      document.head.appendChild(el)
    }
    el.textContent = `@page { size: ${width}px ${height}px; margin: 0 }`
  }

  /** Lay out the given cards, or every drawn card when none is given, with their content */
  async function layOut(nodeIds: string[]): Promise<void> {
    takeDetailFromCanvas()
    const nodes = nodesToPrint(ctx.drawnStore.filteredNodes, nodeIds).map(n => ({ ...n }))
    printed.value = { nodes, edges: edgesToPrint(nodes, ctx.drawnStore.filteredEdges), version: ctx.drawnStore.nodeLayoutVersion }
    content.value = Object.fromEntries(printedNodes.value.map(n => [n.id, ctx.renderCard(n.markdown_content, n)]))
    await nextTick()
    await ctx.renderTypstMath()
    await ctx.renderMermaidDiagrams()
  }

  /** Print the given cards, or every drawn card when none is given */
  async function printToPdf(nodeIds: string[]): Promise<void> {
    try {
      await layOut(nodeIds)
      setPageSize(page.value.width, page.value.height)
      await invoke('print_page')
    } catch (e) {
      ctx.reportFailure(e instanceof Error ? e.message : String(e))
    }
  }

  // The layer is over the window from the capture until the save dialog closes
  const captureFrame = ref<CaptureFrame | null>(null)

  /** Save the given cards, or every drawn card, as a PNG or a PDF the web view captures */
  async function exportDrawing(nodeIds: string[], format: DrawingFormat): Promise<void> {
    try {
      await layOut(nodeIds)
      const rect = fittedRect(page.value, { width: window.innerWidth, height: window.innerHeight })
      captureFrame.value = { x: rect.x, y: rect.y, scale: rect.width / page.value.width, windowWidth: window.innerWidth, windowHeight: window.innerHeight }
      await nextTick()
      await invoke('export_drawing', { rect, pixelWidth: exportPixelWidth(page.value), format })
    } catch (e) {
      ctx.reportExportFailure(e instanceof Error ? e.message : String(e))
    } finally {
      captureFrame.value = null
      // The capture is done once export_drawing returns. A print is not
      // released: the macOS print sheet returns at once and lays the page out
      // afterwards, so its copy stays until the next Print or Export
      printed.value = null
      content.value = {}
    }
  }

  // Reactive, so the template binds the values rather than the refs
  return {
    printToPdf,
    exportDrawing,
    printLayer: reactive({
      nodes: printedNodes,
      edges: printEdges,
      page,
      cardStyle,
      renderedContent: content,
      captureFrame,
      collapsed: computed(() => seen.value.collapsed),
      nodeBorderWidth,
      edgeStrokeWidth,
      bubbles,
      zoom: computed(() => seen.value.zoom),
      edgeLabelZoomThreshold: ctx.edgeLabelZoomThreshold,
      selectedNodeIds: computed(() => seen.value.lit.selected),
      highlightedNodeIds: computed(() => seen.value.lit.nodes),
      highlightAllEdges: litAll,
    }),
  }
}
