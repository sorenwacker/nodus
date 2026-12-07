/**
 * Printing the canvas as the canvas draws it (PRODUCT_DESIGN.md > Printing
 * the canvas).
 *
 * An earlier version drew its own picture with Typst: content as plain text in
 * a serif face and every edge a straight line, so the page did not show what
 * the user saw.
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import en from '../i18n/locales/en.json'
import CanvasContextMenu from '../canvas/components/CanvasContextMenu.vue'
import CanvasControls from '../canvas/components/CanvasControls.vue'
import { createPinia } from 'pinia'
import { nodesToPrint, edgesToPrint, printPage, PRINT_MARGIN } from '../lib/printPage'
import type { Node, Edge } from '../types'

const node = (id: string, x: number, y: number, extra: Partial<Node> = {}): Node =>
  ({ id, title: `Title ${id}`, node_type: 'note', markdown_content: `Body of ${id}`, canvas_x: x, canvas_y: y, width: 200, height: 120, color_theme: null, ...extra }) as Node
const edge = (id: string, source: string, target: string): Edge =>
  ({ id, source_node_id: source, target_node_id: target, label: null, color: null, directed: true, link_type: 'related' }) as Edge

const a = node('a', 100, 100)
const b = node('b', 600, 100)
const c = node('c', 100, 500)
const edges = [edge('ab', 'a', 'b'), edge('bc', 'b', 'c'), edge('aa', 'a', 'a')]
const src = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')

describe('what is printed', () => {
  it('is the selection, or every card when nothing is selected', () => {
    expect(nodesToPrint([a, b, c], []).map(n => n.id)).toEqual(['a', 'b', 'c'])
    expect(nodesToPrint([a, b, c], ['b']).map(n => n.id)).toEqual(['b'])
  })

  it('includes only edges with both ends printed, and no edge from a card to itself', () => {
    expect(edgesToPrint([a, b], edges).map(e => e.id)).toEqual(['ab'])
  })

  it('is what the canvas draws, so a collapsed tag stays folded away', () => {
    expect(src('canvas/GraphCanvas.vue')).toMatch(/useCanvasPrint\(\{\s*drawnStore,/)
  })
})

describe('the page', () => {
  it('is the bounding box of the cards plus a margin, one canvas unit to a CSS pixel', () => {
    const page = printPage([a, b, c])
    expect(page).toEqual({
      left: 100 - PRINT_MARGIN,
      top: 100 - PRINT_MARGIN,
      width: 700 + 2 * PRINT_MARGIN,
      height: 520 + 2 * PRINT_MARGIN,
    })
  })

  it('takes its size from the printed cards', () => {
    expect(src('canvas/composables/util/useCanvasPrint.ts')).toMatch(/@page \{ size: \$\{[^}]+\}px \$\{[^}]+\}px; margin: 0 \}/)
  })
})

describe('the printed layer', () => {
  const layer = src('canvas/components/CanvasPrintLayer.vue')
  const print = src('canvas/composables/util/useCanvasPrint.ts')

  it("draws the canvas's own cards with the content the card shows", () => {
    expect(layer).toContain('<CanvasNodeCard')
    expect(layer).toMatch(/:rendered-content="renderedContent\[node\.id\]/)
  })

  it("routes edges with the canvas's own routing, in the mode the canvas showed: between cards, or straight between bubbles", () => {
    expect(print).toMatch(/useEdgeRouting\(\{[\s\S]*?isLODMode: computed\(\(\) => seen\.value\.bubbles\)/)
    expect(print).toMatch(/useEdgeVisibility\(\{/)
    expect(layer).toContain('<CanvasEdgesSVG')
  })

  it('prints every card opaque: no fade-in, which starts transparent, and no compositing layer per card', () => {
    expect(layer).toMatch(/#nodus-print \.node-card \{[^}]*animation: none;[^}]*will-change: auto;/)
  })

  // The page shows what was seen, highlighting included, taken at the click
  it('prints the highlighting seen, not the live one', () => {
    expect(layer).toMatch(/:is-selected="selectedNodeIds\.includes\(node\.id\)"/)
    expect(print).toMatch(/hoveredNodeId: litHovered/)
    expect(layer).not.toMatch(/:is-dragging="(?!false)/)
  })

  it('scales to fit whatever paper the print dialog uses, keeping its proportions', () => {
    expect(layer).toMatch(/<svg[^>]*:viewBox="`0 0 \$\{drawingSize\.width\} \$\{drawingSize\.height\}`"[^>]*preserveAspectRatio="xMidYMid meet"/)
    expect(layer).toMatch(/<foreignObject[^>]*:width="drawingSize\.width"[^>]*:height="drawingSize\.height"/)
    expect(layer).toMatch(/@media print[\s\S]*#nodus-print[\s\S]*width: 100vw;[\s\S]*height: 100vh;/)
  })

  it('is laid out off screen, and alone on the page when printing', () => {
    expect(layer).toMatch(/@media screen[\s\S]*#nodus-print[\s\S]*left: -\d+px/)
    expect(layer).toMatch(/@media print[\s\S]*body > \*:not\(#nodus-print\)[\s\S]*display: none/)
  })

  it('goes to the system print dialog through the webview', () => {
    expect(print).toMatch(/invoke\('print_page'\)/)
    const main = readFileSync(resolve(__dirname, '../../src-tauri/src/main.rs'), 'utf8')
    expect(main).toMatch(/fn print_page\([\s\S]*?\.print\(\)/)
    expect(main).toMatch(/generate_handler!\[[\s\S]*print_page,/)
  })

  it('replaces the Typst page', () => {
    expect(existsSync(resolve(__dirname, '../lib/canvasPrint.ts'))).toBe(false)
  })
})

describe('the printed drawing', () => {
  it('scales by its viewBox and holds the cards as HTML inside it', async () => {
    const { default: CanvasPrintLayer } = await import('../canvas/components/CanvasPrintLayer.vue')
    const wrapper = mount(CanvasPrintLayer, {
      props: {
        nodes: [a, b], edges: [], page: printPage([a, b]), cardStyle: () => ({}), renderedContent: {},
        currentTheme: 'light', edgeStrokeWidth: 2, edgeLabelSize: 12, highlightColor: '#000', showThumbnail: false, thumbnails: {}, captureFrame: null, collapsed: false, nodeBorderWidth: 2, zoom: 1, edgeLabelZoomThreshold: 0,
        selectedNodeIds: [] as string[], highlightedNodeIds: new Set<string>(), highlightAllEdges: false,
      },
      global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } }), createPinia()], stubs: { teleport: true } },
      attachTo: document.body,
    })
    const svg = wrapper.find('svg.print-page').element
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${printPage([a, b]).width} ${printPage([a, b]).height}`)
    const content = wrapper.find('foreignObject .print-content').element
    expect(content.namespaceURI).toBe('http://www.w3.org/1999/xhtml')
    wrapper.unmount()
  })

  it('takes its box from the stylesheet, so the paper or the window it is fitted to wins', async () => {
    // A size written inline from the page outranked the 100vw x 100vh rules:
    // the drawing was never scaled, and printing cut it off at the first
    // sheet while an export captured one window-sized piece of it
    const { default: CanvasPrintLayer } = await import('../canvas/components/CanvasPrintLayer.vue')
    const wrapper = mount(CanvasPrintLayer, {
      props: {
        nodes: [a, b], edges: [], page: printPage([a, b]), cardStyle: () => ({}), renderedContent: {},
        currentTheme: 'light', edgeStrokeWidth: 2, edgeLabelSize: 12, highlightColor: '#000', showThumbnail: false, thumbnails: {}, captureFrame: null, collapsed: false, nodeBorderWidth: 2, zoom: 1, edgeLabelZoomThreshold: 0,
        selectedNodeIds: [] as string[], highlightedNodeIds: new Set<string>(), highlightAllEdges: false,
      },
      global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } }), createPinia()], stubs: { teleport: true } },
      attachTo: document.body,
    })
    const box = wrapper.find('#nodus-print').element as HTMLElement
    expect(box.style.width).toBe('')
    expect(box.style.height).toBe('')
    expect(src('canvas/components/CanvasPrintLayer.vue')).toMatch(/@media screen[\s\S]*#nodus-print \{[^}]*width: 100vw;[^}]*height: 100vh;/)
    wrapper.unmount()
  })
})

describe('the level of detail', () => {
  const layerProps = (collapsed: boolean) => ({
    nodes: [a, b], edges: [], page: printPage([a, b]), cardStyle: () => ({}), renderedContent: {},
    currentTheme: 'light', edgeStrokeWidth: 2, edgeLabelSize: 12, highlightColor: '#000', showThumbnail: false, thumbnails: {}, captureFrame: null,
    collapsed, nodeBorderWidth: 6, zoom: 0.3, edgeLabelZoomThreshold: 0.5,
    selectedNodeIds: [] as string[], highlightedNodeIds: new Set<string>(), highlightAllEdges: false,
  })
  const global = { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } }), createPinia()], stubs: { teleport: true } }

  it("is the canvas's at its current zoom: title-only cards when zoomed out, full cards when zoomed in", async () => {
    const { default: CanvasPrintLayer } = await import('../canvas/components/CanvasPrintLayer.vue')
    const zoomedOut = mount(CanvasPrintLayer, { props: layerProps(true), global, attachTo: document.body })
    expect(zoomedOut.findAll('.node-card.collapsed')).toHaveLength(2)
    expect((zoomedOut.find('.nodes-layer').element as HTMLElement).style.getPropertyValue('--node-border-width')).toBe('6px')
    zoomedOut.unmount()
    const zoomedIn = mount(CanvasPrintLayer, { props: layerProps(false), global, attachTo: document.body })
    expect(zoomedIn.findAll('.node-card.collapsed')).toHaveLength(0)
    zoomedIn.unmount()
  })

  it('is bubbles when the canvas showed bubbles: circles and straight lines, no cards', async () => {
    const { default: CanvasPrintLayer } = await import('../canvas/components/CanvasPrintLayer.vue')
    const bubbles = {
      circles: [
        { id: 'a', cx: 200, cy: 160, r: 20, fill: '#3b82f6', rings: [], stroke: '#fff', strokeWidth: 10, layer: 0 as const },
        { id: 'b', cx: 700, cy: 160, r: 30, fill: '#ff0000', rings: [{ r: 36, fill: 'rgba(59, 130, 246, 0.5)' }], stroke: '#3b82f6', strokeWidth: 15, layer: 2 as const },
      ],
      lines: [{ id: 'ab', x1: 200, y1: 160, x2: 700, y2: 160, color: '#0ff', width: 16.5, opacity: 1 }],
    }
    const wrapper = mount(CanvasPrintLayer, { props: { ...layerProps(true), bubbles }, global, attachTo: document.body })
    // The selected bubble's ring is drawn under it
    expect(wrapper.findAll('.print-bubbles circle').map(c => c.attributes('r'))).toEqual(['20', '36', '30'])
    expect(wrapper.findAll('.print-bubbles circle')[2].attributes()).toMatchObject({ stroke: '#3b82f6', 'stroke-width': '15' })
    const line = wrapper.find('.print-bubbles line')
    expect(line.attributes()).toMatchObject({ stroke: '#0ff', 'stroke-width': '16.5', 'stroke-opacity': '1' })
    expect(wrapper.findAll('.node-card')).toHaveLength(0)
    wrapper.unmount()
  })

  it('marks the cards selected and highlighted when the action was chosen', async () => {
    const { default: CanvasPrintLayer } = await import('../canvas/components/CanvasPrintLayer.vue')
    const wrapper = mount(CanvasPrintLayer, {
      props: { ...layerProps(false), selectedNodeIds: ['a'], highlightedNodeIds: new Set(['b']) },
      global,
      attachTo: document.body,
    })
    const [first, second] = wrapper.findAll('.node-card')
    expect(first.classes()).toContain('selected')
    expect(second.classes()).not.toContain('selected')
    wrapper.unmount()
  })

  it("styles the cards as the canvas does at that zoom, with the highlighting seen", () => {
    const print = src('canvas/composables/util/useCanvasPrint.ts')
    expect(print).toMatch(/useCanvasNodeStyle\(\{[\s\S]*?isSemanticZoomCollapsed: computed\(\(\) => seen\.value\.collapsed\)[\s\S]*?selectedNodeIds: computed\(\(\) => seen\.value\.lit\.selected\)/)
    expect(src('canvas/GraphCanvas.vue')).toMatch(/useCanvasPrint\(\{[^\n]*isSemanticZoomCollapsed, isLODMode, getLODRadius, scale,/)
  })

  it('shows the edge labels the canvas shows at that zoom', () => {
    const layer = src('canvas/components/CanvasPrintLayer.vue')
    expect(layer).toMatch(/<CanvasEdgesSVG[\s\S]*?:zoom="zoom"[\s\S]*?:edge-label-zoom-threshold="edgeLabelZoomThreshold"/)
  })
})

describe('where the action is', () => {
  const i18n = () => createI18n({ legacy: false, locale: 'en', messages: { en } })

  it('is in the context menu of a card', async () => {
    const wrapper = mount(CanvasContextMenu, {
      props: { visible: true, position: { x: 0, y: 0 }, nodeId: 'a', nodeCount: 1, storylineSubmenu: false, workspaceSubmenu: false, entitySubmenu: false, storylines: [], workspaces: [], entities: [], currentWorkspaceId: null },
      global: { plugins: [i18n()] },
    })
    const item = wrapper.findAll('.context-menu-item').find(el => el.text() === en.contextMenu.printToPdf)
    expect(item).toBeDefined()
    await item!.trigger('click')
    expect(wrapper.emitted('print-to-pdf')).toHaveLength(1)
  })

  it('is in the canvas controls', () => {
    expect(src('canvas/components/CanvasControls.vue')).toMatch(/class="print-pdf"[\s\S]*?emit\('printToPdf'\)/)
    expect(CanvasControls).toBeDefined()
  })

  it('is wired to one function in the canvas', () => {
    const canvas = src('canvas/GraphCanvas.vue')
    expect(canvas).toMatch(/@print-to-pdf="printToPdf\(contextMenu\.affectedNodeIds\.value\)"/)
    // The controls print the whole graph: a card selected only to read it
    // made the page hold that one card
    expect(canvas).toMatch(/@print-to-pdf="printToPdf\(\[\]\)"/)
    expect(canvas).not.toMatch(/printToPdf\(store\.selectedNodeIds\)/)
    expect(canvas).toContain('<CanvasPrintLayer')
  })
})
