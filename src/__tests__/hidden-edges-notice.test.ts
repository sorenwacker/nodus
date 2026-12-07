/**
 * When a threshold hides edges, the canvas says so
 * (PRODUCT_DESIGN.md > Showing edges only around the focus).
 *
 * Above the hover threshold, with nothing hovered or selected, every edge
 * disappeared with no explanation: a workspace that grew past the threshold
 * looked as if its edges had been lost.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { ref, computed } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import { useDisplayStore } from '../stores/display'
import { useEdgeVisibility } from '../canvas/composables/edges/useEdgeVisibility'
import type { EdgeLine } from '../canvas/composables/edges/useEdgeRouting'
import CanvasStatusBar from '../canvas/components/CanvasStatusBar.vue'

function lines(n: number): EdgeLine[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `e${i}`, source_node_id: `a${i}`, target_node_id: `b${i}`,
    x1: 0, y1: 0, x2: 1, y2: 1, labelX: 0, labelY: 0, path: 'M0 0 L1 1', style: 'direct', strokeWidth: 1,
  }) as unknown as EdgeLine)
}

function visibility(count: number, options: { hovered?: string | null; hideAbove?: number; bubbles?: boolean } = {}) {
  const edges = lines(count)
  return useEdgeVisibility({
    edgeLines: computed(() => edges),
    totalEdgeCount: computed(() => count),
    visibleNodeIds: computed(() => new Set<string>()),
    hoveredNodeId: ref(options.hovered ?? null),
    selectedNodeIds: ref([]),
    selectedEdge: ref(null),
    highlightedEdgeIds: computed(() => new Set<string>()),
    edgeHideThreshold: ref(options.hideAbove ?? 0),
    edgeStrokeWidth: computed(() => 1),
    highlightColor: computed(() => '#fff'),
    selectedColor: computed(() => '#fff'),
    getEdgeColor: () => '#888',
    getEdgeHighlightColor: () => '#fff',
    getNode: () => undefined,
    isLODMode: computed(() => options.bubbles ?? false),
  })
}

describe('hidden edges', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useDisplayStore().edgeHoverThreshold = 500
  })

  it('reports edges hidden above the hover threshold with nothing in focus', () => {
    const v = visibility(978)
    expect(v.visibleEdgeLines.value).toHaveLength(0)
    expect(v.hiddenEdges.value).toEqual({ count: 978, threshold: 500, reason: 'hover' })
  })

  it('reports nothing once a note is hovered', () => {
    expect(visibility(978, { hovered: 'a1' }).hiddenEdges.value).toBeNull()
  })

  it('reports nothing below the threshold', () => {
    expect(visibility(300).hiddenEdges.value).toBeNull()
  })

  // Bubble mode draws every edge on its 2D canvas, whatever the thresholds
  it('reports nothing hidden in bubble mode, and counts every edge as drawn', () => {
    const v = visibility(2053, { bubbles: true })
    expect(v.hiddenEdges.value).toBeNull()
    expect(v.drawnEdgeCount.value).toBe(2053)
    expect(visibility(2053, { bubbles: true, hideAbove: 900 }).hiddenEdges.value).toBeNull()
  })

  // The Settings switches choose which kinds of edge exist, in every mode
  it('leaves out the edge kinds Settings hides in bubble mode too', () => {
    const edges = [
      ...lines(3),
      { ...lines(1)[0], id: 'wiki', link_type: 'wikilink' },
      { ...lines(1)[0], id: 'story', storyline_id: 's1' },
    ] as EdgeLine[]
    const v = useEdgeVisibility({
      edgeLines: computed(() => edges),
      totalEdgeCount: computed(() => edges.length),
      visibleNodeIds: computed(() => new Set<string>()),
      hoveredNodeId: ref(null),
      selectedNodeIds: ref([]),
      selectedEdge: ref(null),
      highlightedEdgeIds: computed(() => new Set<string>()),
      hideWikilinkEdges: ref(true),
      hideStorylineEdges: ref(true),
      edgeStrokeWidth: computed(() => 1),
      highlightColor: computed(() => '#fff'),
      selectedColor: computed(() => '#fff'),
      getEdgeColor: () => '#888',
      getEdgeHighlightColor: () => '#fff',
      getNode: () => undefined,
      isLODMode: computed(() => true),
    })
    expect(v.canvasEdges.value.map(e => e.id)).toEqual(['e0', 'e1', 'e2'])
    expect(v.drawnEdgeCount.value).toBe(3)
  })

  it('counts the card-mode edges drawn outside bubble mode', () => {
    expect(visibility(978).drawnEdgeCount.value).toBe(0)
    expect(visibility(300).drawnEdgeCount.value).toBe(300)
  })

  it('reports edges hidden by the hide-all setting', () => {
    expect(visibility(978, { hideAbove: 900 }).hiddenEdges.value).toEqual({ count: 978, threshold: 900, reason: 'limit' })
  })
})

describe('the status bar', () => {
  it('is given the edges the canvas draws, in bubble mode too', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf8')
    expect(canvas).toMatch(/<CanvasStatusBar[\s\S]*?:visible-edge-count="drawnEdgeCount"/)
  })

  it('says how many edges are hidden and how to bring them back', () => {
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    const bar = mount(CanvasStatusBar, {
      props: {
        visibleNodeCount: 10, totalNodeCount: 10, visibleEdgeCount: 0, totalEdgeCount: 978,
        isLayouting: false, isLargeGraph: false, isPdfProcessing: false, pdfStatus: '',
        agentLog: [], showAgentLog: false, llmEnabled: false,
        hiddenEdges: { count: 978, threshold: 500, reason: 'hover' },
      },
      global: { plugins: [i18n, createPinia()] },
    })
    const notice = bar.find('.hidden-edges-notice')
    expect(notice.exists()).toBe(true)
    expect(notice.text()).toContain('978')
    expect(notice.text()).toContain('500')
  })
})
