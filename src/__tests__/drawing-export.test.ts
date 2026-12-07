/**
 * Exporting the canvas as PNG or PDF (PRODUCT_DESIGN.md > Exporting the
 * canvas as PNG or PDF): the print layer's drawing, captured by the web view
 * and saved without the print dialog.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import en from '../i18n/locales/en.json'
import CanvasContextMenu from '../canvas/components/CanvasContextMenu.vue'
import { fittedRect, exportPixelWidth, canExportDrawing, MAX_EXPORT_PIXELS } from '../lib/drawingExport'

const src = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'

describe('the captured region', () => {
  it('is the drawing scaled to fit the window, centred, keeping its proportions', () => {
    expect(fittedRect({ width: 1000, height: 500 }, { width: 1200, height: 900 })).toEqual({ x: 0, y: 150, width: 1200, height: 600 })
    expect(fittedRect({ width: 500, height: 1000 }, { width: 1200, height: 900 })).toEqual({ x: 375, y: 0, width: 450, height: 900 })
  })
})

describe('the PNG', () => {
  it('has two pixels per canvas unit', () => {
    expect(exportPixelWidth({ width: 1000, height: 600 })).toBe(2000)
  })

  it('is reduced so its longer side is at most 8192 pixels', () => {
    expect(MAX_EXPORT_PIXELS).toBe(8192)
    expect(exportPixelWidth({ width: 8192, height: 1000 })).toBe(8192)
    expect(exportPixelWidth({ width: 2000, height: 8192 })).toBe(2000)
  })
})

describe('where it is offered', () => {
  it('is macOS only', () => {
    expect(canExportDrawing(MAC)).toBe(true)
    expect(canExportDrawing('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15')).toBe(false)
    expect(canExportDrawing('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/120.0')).toBe(false)
  })

  describe('in the context menu of a card', () => {
    afterEach(() => vi.restoreAllMocks())
    const open = () =>
      mount(CanvasContextMenu, {
        props: { visible: true, position: { x: 0, y: 0 }, nodeId: 'a', nodeCount: 1, storylineSubmenu: false, workspaceSubmenu: false, entitySubmenu: false, storylines: [], workspaces: [], entities: [], currentWorkspaceId: null },
        global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })] },
      })
    const item = (wrapper: ReturnType<typeof open>, label: string) => wrapper.findAll('.context-menu-item').find(el => el.text() === label)

    it('exports the cards the menu acts on, as PNG or as PDF', async () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC)
      const wrapper = open()
      await item(wrapper, en.contextMenu.exportPng)!.trigger('click')
      await item(wrapper, en.contextMenu.exportPdf)!.trigger('click')
      expect(wrapper.emitted('export-drawing')).toEqual([['png'], ['pdf']])
    })

    it('is not shown where the capture is not connected', () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux x86_64)')
      const wrapper = open()
      expect(item(wrapper, en.contextMenu.exportPng)).toBeUndefined()
      expect(item(wrapper, en.contextMenu.exportPdf)).toBeUndefined()
    })
  })

  it('is in the canvas controls, beside Print to PDF', () => {
    const controls = src('canvas/components/CanvasControls.vue')
    expect(controls).toMatch(/v-if="canExport"[^>]*class="export-png"[\s\S]*?emit\('exportDrawing', 'png'\)/)
    expect(controls).toMatch(/v-if="canExport"[^>]*class="export-pdf"[\s\S]*?emit\('exportDrawing', 'pdf'\)/)
  })

  // The controls export the whole graph: a card selected only to read it
  // made the PNG hold that one card
  it('is wired to one function in the canvas, for the menu cards or the whole graph', () => {
    const canvas = src('canvas/GraphCanvas.vue')
    expect(canvas).toMatch(/@export-drawing="exportDrawing\(contextMenu\.affectedNodeIds\.value, \$event\)"/)
    expect(canvas).toMatch(/@export-drawing="exportDrawing\(\[\], \$event\)"/)
    expect(canvas).not.toMatch(/exportDrawing\(store\.selectedNodeIds/)
  })
})

describe('the capture', () => {
  const print = src('canvas/composables/util/useCanvasPrint.ts')
  const layer = src('canvas/components/CanvasPrintLayer.vue')

  it('shows the drawing over the whole window on the canvas background while it is captured and saved', () => {
    expect(layer).toMatch(/:class="\{ capturing: captureFrame !== null \}"/)
    expect(layer).toMatch(/#nodus-print\.capturing \{[^}]*left: 0;[^}]*width: 100vw;[^}]*height: 100vh;[^}]*visibility: visible;/)
    expect(print).toMatch(/captureFrame\.value = \{[\s\S]*invoke\('export_drawing'[\s\S]*finally \{\s*captureFrame\.value = null/)
  })

  it('scales the drawing into the window with a CSS transform, since WebKit leaves the cards unscaled by the SVG viewBox on screen', async () => {
    const { default: CanvasPrintLayer } = await import('../canvas/components/CanvasPrintLayer.vue')
    const { printPage } = await import('../lib/printPage')
    const card = (id: string, x: number, y: number) => ({ id, title: id, node_type: 'note', markdown_content: '', canvas_x: x, canvas_y: y, width: 200, height: 120, color_theme: null }) as never
    const nodes = [card('a', 0, 0), card('b', 1800, 2900)]
    const page = printPage(nodes)
    const props = {
      nodes, edges: [], page, cardStyle: () => ({}), renderedContent: {},
      currentTheme: 'light', edgeStrokeWidth: 2, edgeLabelSize: 12, highlightColor: '#000', showThumbnail: false, thumbnails: {}, collapsed: false, nodeBorderWidth: 2, zoom: 1, edgeLabelZoomThreshold: 0,
        selectedNodeIds: [] as string[], highlightedNodeIds: new Set<string>(), highlightAllEdges: false,
    }
    const global = { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } }), createPinia()], stubs: { teleport: true } }
    const frame = { x: 450, y: 20, scale: 0.25, windowWidth: 1500, windowHeight: 900 }

    const captured = mount(CanvasPrintLayer, { props: { ...props, captureFrame: frame }, global, attachTo: document.body })
    expect(captured.find('svg.print-page').attributes('viewBox')).toBe('0 0 1500 900')
    expect((captured.find('.print-content').element as HTMLElement).style.transform).toBe(
      `translate(450px, 20px) scale(0.25) translate(${-page.left}px, ${-page.top}px)`
    )
    captured.unmount()

    const printed = mount(CanvasPrintLayer, { props: { ...props, captureFrame: null }, global, attachTo: document.body })
    expect(printed.find('svg.print-page').attributes('viewBox')).toBe(`0 0 ${page.width} ${page.height}`)
    printed.unmount()
  })

  it('hands the backend the region, the PNG width and the format; the backend captures and saves', () => {
    expect(print).toMatch(/const rect = fittedRect\(page\.value, \{ width: window\.innerWidth, height: window\.innerHeight \}\)/)
    expect(print).toMatch(/invoke\('export_drawing', \{ rect, pixelWidth: exportPixelWidth\(page\.value\), format \}\)/)
  })

  it("is the web view's own snapshot and PDF capture, saved through the backend's save dialog", () => {
    const capture = readFileSync(resolve(__dirname, '../../src-tauri/src/drawing_capture.rs'), 'utf8')
    expect(capture).toContain('takeSnapshotWithConfiguration_completionHandler')
    expect(capture).toContain('createPDFWithConfiguration_completionHandler')
    expect(capture).toMatch(/save_with_dialog\(/)
    const main = readFileSync(resolve(__dirname, '../../src-tauri/src/main.rs'), 'utf8')
    expect(main).toMatch(/generate_handler!\[[\s\S]*drawing_capture::export_drawing,/)
  })
})
