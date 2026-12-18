/**
 * The Markdown the app reads beyond CommonMark and GFM, taught to the editor's
 * parser so live preview draws what the renderer renders
 * (PRODUCT_DESIGN.md > Live preview editing).
 *
 * Each pattern is the one the app already uses: wikilinks as
 * `contentParser.wikilinkPattern`, tags as the hashtag extractor, math as
 * `MarkdownRenderService.renderMarkdown`.
 */
import type { BlockContext, InlineContext, Line, MarkdownConfig } from '@lezer/markdown'
import { HASHTAG, wikilinkPattern } from '../contentParser'

const BRACKET = 91 // [
const HASH = 35 // #
const DOLLAR = 36 // $

/** `[[target]]` and `[[target|label]]`, matched where the parser stands */
const WIKILINK = new RegExp(wikilinkPattern().source, 'y')
/** The hashtag extractor's pattern, matched where the parser stands */
const TAG = new RegExp(HASHTAG.source, 'uy')
/** `$$...$$` within one line */
const DISPLAY_MATH_INLINE = /^\$\$[^$]+\$\$/
/** `$...$`, neither delimiter doubled */
const INLINE_MATH = /^\$[^$\n]+\$(?!\$)/

const Wikilink: MarkdownConfig = {
  defineNodes: ['Wikilink', 'WikilinkMark', 'WikilinkTarget', 'WikilinkLabel'],
  parseInline: [
    {
      name: 'Wikilink',
      before: 'Link',
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== BRACKET || cx.char(pos + 1) !== BRACKET) return -1
        WIKILINK.lastIndex = 0
        const m = WIKILINK.exec(cx.slice(pos, cx.end))
        if (!m) return -1
        const end = pos + m[0].length
        const targetEnd = pos + 2 + m[1].length
        const children = [cx.elt('WikilinkMark', pos, pos + 2), cx.elt('WikilinkTarget', pos + 2, targetEnd)]
        if (m[2] !== undefined) {
          children.push(cx.elt('WikilinkMark', targetEnd, targetEnd + 1))
          children.push(cx.elt('WikilinkLabel', targetEnd + 1, end - 2))
        }
        children.push(cx.elt('WikilinkMark', end - 2, end))
        return cx.addElement(cx.elt('Wikilink', pos, end, children))
      },
    },
  ],
}

const Tag: MarkdownConfig = {
  defineNodes: ['Tag'],
  parseInline: [
    {
      name: 'Tag',
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== HASH) return -1
        // From two characters before, so the extractor's rule on what may
        // precede a tag is read the same way here
        const from = Math.max(pos - 2, cx.offset)
        TAG.lastIndex = pos - from
        const m = TAG.exec(cx.slice(from, cx.end))
        return m ? cx.addElement(cx.elt('Tag', pos, pos + m[0].length)) : -1
      },
    },
  ],
}

const MathSyntax: MarkdownConfig = {
  defineNodes: [{ name: 'DisplayMath', block: true }, 'InlineMath'],
  parseInline: [
    {
      name: 'InlineMath',
      parse(cx: InlineContext, next: number, pos: number) {
        if (next !== DOLLAR || cx.char(pos - 1) === DOLLAR) return -1
        const rest = cx.slice(pos, cx.end)
        const display = DISPLAY_MATH_INLINE.exec(rest)
        if (display) return cx.addElement(cx.elt('DisplayMath', pos, pos + display[0].length))
        const m = INLINE_MATH.exec(rest)
        return m ? cx.addElement(cx.elt('InlineMath', pos, pos + m[0].length)) : -1
      },
    },
  ],
  parseBlock: [
    {
      name: 'DisplayMath',
      before: 'FencedCode',
      parse(cx: BlockContext, line: Line) {
        const text = line.text.slice(line.pos)
        if (!text.startsWith('$$')) return false
        const start = cx.lineStart + line.pos
        // One line: `$$ x $$` standing alone is a block; with text after it,
        // it is inline math in a paragraph
        if (text.indexOf('$$', 2) >= 0) {
          if (!text.trimEnd().endsWith('$$')) return false
          cx.addElement(cx.elt('DisplayMath', start, cx.lineStart + line.text.length))
          cx.nextLine()
          return true
        }
        let end = cx.lineStart + line.text.length
        while (cx.nextLine()) {
          end = cx.lineStart + line.text.length
          if (line.text.includes('$$')) {
            cx.addElement(cx.elt('DisplayMath', start, end))
            cx.nextLine()
            return true
          }
        }
        // Unclosed: the rest of the note, which the renderer leaves as text
        cx.addElement(cx.elt('DisplayMath', start, end))
        return true
      },
      // A $$ line ends the paragraph above it, as a code fence does
      endLeaf: (_cx: BlockContext, line: Line) => line.text.slice(line.pos).startsWith('$$'),
    },
  ],
}

export const appSyntax: MarkdownConfig[] = [Wikilink, Tag, MathSyntax]
