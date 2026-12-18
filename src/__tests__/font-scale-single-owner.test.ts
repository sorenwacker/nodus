/**
 * The font scale has one owner, the display store
 * (PRODUCT_DESIGN.md > Font scale).
 *
 * The canvas kept a second copy for Cmd+ and Cmd-, and the Cmd+0 handler and
 * the settings panel wrote storage themselves. The keys changed that copy and
 * storage but not the store, so the card previews and the printed page, which
 * read the store, kept the old scale; and the keys clamped to 0.7-1.5 while
 * the slider allows 0.5-2, so Cmd+ at a slider value of 2 made text smaller.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { useDisplayStore, FONT_SCALE_MIN, FONT_SCALE_MAX } from '../stores/display'
import { uiStorage } from '../lib/storage'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.style.removeProperty('--font-scale')
  setActivePinia(createPinia())
})

const css = () => document.documentElement.style.getPropertyValue('--font-scale')

describe('the display store', () => {
  it('steps the scale by a tenth, and every reader sees the same value', () => {
    const display = useDisplayStore()
    display.increaseFontScale()
    display.increaseFontScale()
    display.increaseFontScale()

    expect(display.fontScale).toBe(1.3)
    expect(uiStorage.getFontScale()).toBe(1.3)
    expect(css()).toBe('1.3')
  })

  it('keeps the scale in the range the settings slider offers', () => {
    const display = useDisplayStore()
    expect([FONT_SCALE_MIN, FONT_SCALE_MAX]).toEqual([0.5, 2])

    display.setFontScale(2)
    display.increaseFontScale()
    expect(display.fontScale).toBe(2)

    display.setFontScale(0.5)
    display.decreaseFontScale()
    expect(display.fontScale).toBe(0.5)
  })

  it('resets the scale to 1', () => {
    const display = useDisplayStore()
    display.setFontScale(1.7)
    display.resetFontScale()

    expect(display.fontScale).toBe(1)
    expect(uiStorage.getFontScale()).toBe(1)
    expect(css()).toBe('1')
  })
})

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path)
    return /\.(ts|vue)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : []
  })
}

describe('outside the display store', () => {
  const root = join(__dirname, '..')

  it('nothing writes the font scale to storage or holds a copy of it', () => {
    const offenders = sources(root)
      .filter(path => relative(root, path) !== join('stores', 'display.ts'))
      .filter(path => {
        const source = readFileSync(path, 'utf8')
        return /uiStorage\.setFontScale|ref\(uiStorage\.getFontScale\(\)\)|fontScale\.value\s*=[^=]/.test(source)
      })
      .map(path => relative(root, path))

    expect(offenders).toEqual([])
  })
})
