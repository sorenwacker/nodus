/**
 * A note's inline styles format its text and cannot place anything over the
 * window (PRODUCT_DESIGN.md > Inline styles in notes).
 */
import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '../lib/sanitize'

const styleOf = (html: string) => {
  const div = document.createElement('div')
  div.innerHTML = sanitizeHtml(html)
  return (div.firstElementChild as HTMLElement | null)?.getAttribute('style') ?? ''
}

describe('inline styles in rendered notes', () => {
  it('drop the properties that lift an element over the window', () => {
    const style = styleOf(
      '<a href="https://example.org" style="position:fixed;inset:0;top:0;left:0;z-index:99999;opacity:0;transform:none">x</a>'
    )
    expect(style).not.toMatch(/position|inset|top|left|z-index|opacity|transform/)
  })

  it('keep text formatting', () => {
    const style = styleOf('<span style="color: red; font-weight: bold; text-decoration: underline">x</span>')
    expect(style).toMatch(/color:\s*red/)
    expect(style).toMatch(/font-weight:\s*bold/)
    expect(style).toMatch(/text-decoration(-line)?:\s*underline/)
  })

  it('drop a background that loads an image', () => {
    expect(styleOf('<span style="background: url(https://example.org/track.png)">x</span>')).not.toMatch(/url/)
  })
})
