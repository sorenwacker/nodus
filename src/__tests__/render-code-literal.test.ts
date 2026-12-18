/**
 * Code is literal text in rendered Markdown: no math and no wikilinks inside a
 * fenced block or an inline code span (PRODUCT_DESIGN.md > Code is literal).
 *
 * Math was cut out before Markdown was parsed and wikilinks were converted
 * after, both over the whole text, so `echo $HOME/$USER` in a code span became
 * a Typst formula and `[[x]]` in a code block a link. The tag extractor already
 * left code alone; both now read code the same way.
 */
import { describe, it, expect } from 'vitest'
import { renderMarkdown } from '../services/MarkdownRenderService'
import { splitCode } from '../lib/contentParser'

describe('rendering code', () => {
  it('leaves dollar signs in an inline code span alone', () => {
    const html = renderMarkdown('Run `echo $HOME/$USER` now')
    expect(html).not.toContain('typst')
    expect(html).toContain('<code>echo $HOME/$USER</code>')
  })

  it('leaves dollar signs in a fenced block alone', () => {
    const html = renderMarkdown('```sh\nprice=$5 and $$x$$\n```')
    expect(html).not.toContain('typst')
    expect(html).toContain('price=$5 and $$x$$')
  })

  it('leaves a wikilink in code alone', () => {
    const html = renderMarkdown('`[[Inline]]`\n\n```\n[[Block]]\n```')
    expect(html).not.toContain('wikilink')
    expect(html).toContain('[[Inline]]')
    expect(html).toContain('[[Block]]')
  })

  it('still renders math and wikilinks beside code', () => {
    const html = renderMarkdown('$x^2$ and `$y$` and [[Page]]', { wikilinkExists: () => true })
    expect(html).toContain('data-math="x^2"')
    expect(html).not.toContain('data-math="y"')
    expect(html).toContain('class="wikilink" data-target="Page"')
  })
})

describe('splitCode', () => {
  it('puts the text back together exactly', () => {
    const text = 'a `b` c\n```js\nx\n```\nd ``e`f`` g\n~~~\nopen'
    expect(splitCode(text).map(s => s.text).join('')).toBe(text)
  })

  it('marks fenced blocks and inline spans as code', () => {
    const code = splitCode('a `b` c\n```\nx\n```\nd').filter(s => s.code).map(s => s.text)
    expect(code).toEqual(['`b`', '```\nx\n```\n'])
  })
})
