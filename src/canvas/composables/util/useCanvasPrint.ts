/**
 * Print the canvas as the canvas draws it (PRODUCT_DESIGN.md > Printing the
 * canvas).
 *
 * The printed cards are laid out on a layer of their own with the canvas's
 * card component and content, their edges routed by the canvas's routing in
 * card mode, and the page goes to the system print dialog.
 */
import { computed, nextTick, reactive, ref, type ComputedRef, type Ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { nodesToPrint, edgesToPrint, printPage } from '../../../lib/printPage'
import { useEdgeRouting } from '../edges/useEdgeRouting'
import { useEdgeVisibility } from '../edges/useEdgeVisibility'
import { getNodeBackground } from '../../utils/nodeColors'
import type { Node, Edge } from '../../../types'

export interface UseCanvasPrintContext {
  /** The store as the canvas draws it */
  drawnStore: { filteredNodes: Node[]; filteredEdges: Edge[]; nodeLayoutVersion: number; getNode: (id: string) => Node | undefined }
  globalEdgeStyle: Ref<string>
  edgeStyleMap: Ref<Record<string, string>>
  getNodeHeight: (node: { height?: number; markdown_content: string | null }, respectCollapse?: boolean) => number
  edgeStrokeWidth: ComputedRef<number>
  highlightColor: ComputedRef<string>
  selectedColor: ComputedRef<string>
  colorEdgesBySource?: Ref<boolean>
  hideWikilinkEdges?: Ref<boolean>
  hideStorylineEdges?: Ref<boolean>
  getEdgeColor: (edge: { link_type: string; color?: string | null }) => string
  getEdgeHighlightColor: (colorTheme: string | null) => string
  currentTheme: Ref<string>
  /** How the canvas renders a card's content */
  renderCard: (content: string | null, node: Node) => string
  renderTypstMath: () => Promise<void>
  renderMermaidDiagrams: () => Promise<void>
  /** Says why the page could not be printed */
  reportFailure: (error: string) => void
}

const PAGE_STYLE_ID = 'nodus-print-page'

export function useCanvasPrint(ctx: UseCanvasPrintContext) {
  // Null until something is printed: nothing below is computed before then
  const printedIds = ref<string[] | null>(null)
  const printedNodes = computed(() =>
    printedIds.value ? nodesToPrint(ctx.drawnStore.filteredNodes, printedIds.value) : []
  )
  const printedEdges = computed(() => edgesToPrint(printedNodes.value, ctx.drawnStore.filteredEdges))

  // The canvas's own routing over the printed cards, in card mode whatever
  // the zoom, so the edges run as they do between cards on the canvas
  const printStore = {
    get nodeLayoutVersion() { return ctx.drawnStore.nodeLayoutVersion },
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
    isLODMode: computed(() => false),
    globalEdgeStyle: ctx.globalEdgeStyle,
    edgeStyleMap: ctx.edgeStyleMap,
    getNodeHeight: ctx.getNodeHeight,
  })
  // Drawn as the canvas draws them, with no hover or selection lit
  const { visibleEdgeLines: printEdges } = useEdgeVisibility({
    edgeLines,
    totalEdgeCount: computed(() => printedEdges.value.length),
    visibleNodeIds: computed(() => new Set(printedNodes.value.map(n => n.id))),
    hoveredNodeId: ref(null),
    selectedNodeIds: ref([]),
    selectedEdge: ref(null),
    highlightedEdgeIds: computed(() => new Set<string>()),
    colorEdgesBySource: ctx.colorEdgesBySource,
    hideWikilinkEdges: ctx.hideWikilinkEdges,
    hideStorylineEdges: ctx.hideStorylineEdges,
    edgeStrokeWidth: ctx.edgeStrokeWidth,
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

  /** A card's style on the page: as an expanded, unselected card */
  function cardStyle(node: Node): Record<string, string> {
    const isTag = node.node_type === 'tag'
    const style: Record<string, string> = {
      '--zoom-scale': '1',
      transform: `translate(${node.canvas_x}px, ${node.canvas_y}px)`,
      transformOrigin: '0 0',
      width: isTag ? 'fit-content' : `${node.width || 200}px`,
      height: isTag ? 'fit-content' : `${node.height || 120}px`,
      borderWidth: '2px',
    }
    const background = getNodeBackground(node.color_theme ?? null, ctx.currentTheme.value)
    if (background) {
      style.background = background
      if (isTag) style.borderColor = background
    }
    return style
  }

  function setPageSize(width: number, height: number) {
    let el = document.getElementById(PAGE_STYLE_ID)
    if (!el) {
      el = document.createElement('style')
      el.id = PAGE_STYLE_ID
      document.head.appendChild(el)
    }
    el.textContent = `@page { size: ${width}px ${height}px; margin: 0 }`
  }

  /** Print the given cards, or every drawn card when none is given */
  async function printToPdf(nodeIds: string[]): Promise<void> {
    try {
      printedIds.value = [...nodeIds]
      content.value = Object.fromEntries(printedNodes.value.map(n => [n.id, ctx.renderCard(n.markdown_content, n)]))
      await nextTick()
      await ctx.renderTypstMath()
      await ctx.renderMermaidDiagrams()
      setPageSize(page.value.width, page.value.height)
      await invoke('print_page')
    } catch (e) {
      ctx.reportFailure(e instanceof Error ? e.message : String(e))
    }
  }

  // Reactive, so the template binds the values rather than the refs
  return { printToPdf, printLayer: reactive({ nodes: printedNodes, edges: printEdges, page, cardStyle, renderedContent: content }) }
}
