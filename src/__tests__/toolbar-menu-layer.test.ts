/**
 * A menu opened from the toolbar lies above every panel on the canvas
 * (PRODUCT_DESIGN.md > Toolbar).
 *
 * Stacking is not computed by jsdom, so this reads the stylesheets: the level
 * the toolbar takes while its menu is open must exceed every level a panel
 * floating over the canvas declares, and stay below the dialogs.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')

/** The stylesheets of the panels that float over the canvas beside the toolbar */
const CANVAS_PANELS = [
  'canvas/styles/canvas-overlays.css',
  'canvas/styles/canvas-panels.css',
  'canvas/components/CanvasPreviewPanel.vue',
  'canvas/components/CanvasAgentLogPanel.vue',
  'components/StorylineReader.vue',
  'components/StorylinePanel.vue',
]

/** Dialogs rendered inside the canvas, which must still cover the toolbar */
const DIALOGS = ['components/ExportDialog.vue', 'components/PdfGraphDialog.vue', 'components/PdfHighlightPicker.vue']

const levels = (css: string) => [...css.matchAll(/z-index:\s*(\d+)/g)].map(m => Number(m[1]))

/**
 * A rule that covers the whole window, such as a modal's backdrop, is a
 * dialog layer, not a panel: it must stay above the toolbar.
 */
function coversWindow(body: string): boolean {
  if (!/position:\s*fixed/.test(body)) return false
  return /inset:\s*0/.test(body) || (/\btop:\s*0/.test(body) && /\bbottom:\s*0/.test(body))
}

/** The levels of the panels in a stylesheet, leaving out full-window layers */
function panelLevels(css: string): number[] {
  return [...css.matchAll(/[^{}]+\{([^{}]*)\}/g)]
    .map(rule => rule[1])
    .filter(body => !coversWindow(body))
    .flatMap(levels)
}

function ruleLevel(css: string, selector: string): number | null {
  const at = css.indexOf(`${selector} {`)
  if (at < 0) return null
  const body = css.slice(at, css.indexOf('}', at))
  const level = body.match(/z-index:\s*(\d+)/)
  return level ? Number(level[1]) : null
}

describe('the toolbar while its workspace menu is open', () => {
  const appCss = read('App.css')
  const open = ruleLevel(appCss, '.toolbar:has(.switcher-panel)')

  it('is raised above every canvas panel', () => {
    expect(open).not.toBeNull()
    const highest = Math.max(...CANVAS_PANELS.flatMap(path => panelLevels(read(path))))
    expect(open!).toBeGreaterThan(highest)
  })

  it('stays below the dialogs', () => {
    const lowest = Math.min(...DIALOGS.flatMap(path => levels(read(path))))
    expect(open!).toBeLessThan(lowest)
  })

  it('is not raised while no menu is open, so full-window canvas layers keep covering it', () => {
    expect(ruleLevel(appCss, '.toolbar')).toBe(100)
  })
})
