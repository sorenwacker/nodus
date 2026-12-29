/**
 * The "What Nodus can do" card shows its first list whole in every locale
 * (PRODUCT_DESIGN.md > Starter Content). jsdom does no layout, so the height
 * is estimated from the text with a model of the card's typography. The model
 * was calibrated against the note rendered with node-content.css in Chromium at
 * widths 560, 700 and 800 in all five locales: it never estimated lower than
 * the rendered height and was at most 9% higher.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { getStarterNodeConfigs, getStarterTemplates } from '../lib/templates'
import type { SupportedLocale } from '../i18n'

const LOCALES: SupportedLocale[] = ['en', 'de', 'fr', 'es', 'it']
const BODY_PX = 13
const LINE_HEIGHT = 1.5
/** Average advance of a character at 13px, bold names included */
const CHAR_PX = 6.6
const HEADER_PX = 33
const SIDE_PADDING_PX = 12
const LIST_INDENT_PX = 18
const BORDER_PX = 2

function plainLength(line: string): number {
  return line.replace(/^- /, '').replace(/\*\*|`|\[\[|\]\]/g, '').length
}

/** Lines of the note up to the second level-two heading */
function firstList(markdown: string): string[] {
  const lines = markdown.split('\n')
  const headings = lines.flatMap((line, i) => (line.startsWith('## ') ? [i] : []))
  expect(headings.length).toBeGreaterThanOrEqual(2)
  return lines.slice(0, headings[1])
}

function estimatedHeight(lines: string[], width: number): number {
  const lineHeight = BODY_PX * LINE_HEIGHT
  const textWidth = width - BORDER_PX - 2 * SIDE_PADDING_PX
  const wrapped = (length: number, available: number) => Math.ceil((length * CHAR_PX) / available)
  let height = HEADER_PX + 8
  for (const line of lines) {
    if (!line.trim()) continue
    if (line.startsWith('# ')) height += 16 * LINE_HEIGHT + 8
    else if (line.startsWith('## ')) height += 14 * LINE_HEIGHT + 6
    else if (line.startsWith('- ')) height += wrapped(plainLength(line), textWidth - LIST_INDENT_PX) * lineHeight + 2
    else height += wrapped(plainLength(line), textWidth) * lineHeight + 8
  }
  return height + 8
}

describe('the feature overview card', () => {
  const config = getStarterNodeConfigs().find(c => c.key === 'featureOverview')!

  it('keeps the typography the height model was calibrated on', () => {
    const css = readFileSync(resolve(__dirname, '../canvas/styles/node-content.css'), 'utf8')
    const rule = css.match(/\.node-content \{[^}]*\}/)![0]
    expect(rule).toContain(`font-size: calc(${BODY_PX}px`)
    expect(rule).toContain(`line-height: ${LINE_HEIGHT};`)
    expect(rule).toContain(`calc(${SIDE_PADDING_PX}px * var(--zoom-scale, 1))`)
  })

  it.each(LOCALES)('shows the whole first list in %s', locale => {
    const lines = firstList(getStarterTemplates(locale).featureOverview)
    expect(estimatedHeight(lines, config.width)).toBeLessThanOrEqual(config.height)
  })

  it('ends 100px left of the tutorial notes', () => {
    const tutorial = getStarterNodeConfigs().find(c => c.key === 'gettingStarted')!
    expect(config.canvas_x + config.width).toBe(tutorial.canvas_x - 100)
  })
})
