/**
 * Which Markdown live preview draws rendered, and where it shows the source
 * (PRODUCT_DESIGN.md > Live preview editing).
 *
 * A construct's syntax is hidden except on the lines the cursor or a selection
 * is on; a rendered block shows its source while the cursor is inside it. The
 * decorations are computed from the editor state alone and never change the
 * text.
 */
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { Facet, type EditorState, type Range, type TransactionSpec } from '@codemirror/state'
import { Decoration, type DecorationSet } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { BulletWidget, RenderedWidget, RuleWidget, TaskWidget } from './widgets'

export interface LivePreviewOptions {
  /** Whether a wikilink's target names a node; a missing one is drawn as such */
  wikilinkExists: (target: string) => boolean
}

export const livePreviewOptions = Facet.define<LivePreviewOptions, LivePreviewOptions>({
  combine: values => values[0] ?? { wikilinkExists: () => true },
})

/** How long building may parse; a note is parsed whole well within it */
const PARSE_BUDGET_MS = 200

const INLINE_STYLES: Record<string, { class: string; mark: string }> = {
  Emphasis: { class: 'cm-lp-em', mark: 'EmphasisMark' },
  StrongEmphasis: { class: 'cm-lp-strong', mark: 'EmphasisMark' },
  Strikethrough: { class: 'cm-lp-strike', mark: 'StrikethroughMark' },
  InlineCode: { class: 'cm-lp-code', mark: 'CodeMark' },
}

const hidden = Decoration.replace({})

/** The numbers of the lines the cursor or a selection is on */
function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>()
  for (const range of state.selection.ranges) {
    const last = state.doc.lineAt(range.to).number
    for (let n = state.doc.lineAt(range.from).number; n <= last; n++) lines.add(n)
  }
  return lines
}

export function buildDecorations(state: EditorState): DecorationSet {
  const { wikilinkExists } = state.facet(livePreviewOptions)
  const tree = ensureSyntaxTree(state, state.doc.length, PARSE_BUDGET_MS) ?? syntaxTree(state)
  const active = activeLines(state)
  const decorations: Range<Decoration>[] = []

  const lineOf = (pos: number) => state.doc.lineAt(pos)
  const onActiveLine = (from: number, to: number) => {
    for (let n = lineOf(from).number; n <= lineOf(to).number; n++) if (active.has(n)) return true
    return false
  }
  const touchesSelection = (from: number, to: number) =>
    state.selection.ranges.some(r => r.from <= to && r.to >= from)
  const text = (from: number, to: number) => state.sliceDoc(from, to)
  const hide = (from: number, to: number) => {
    if (to > from) decorations.push(hidden.range(from, to))
  }
  const mark = (from: number, to: number, cls: string, attributes?: Record<string, string>) => {
    if (to > from) decorations.push(Decoration.mark({ class: cls, attributes }).range(from, to))
  }
  // Links are anchors in the classes rendered content uses, so a click handler
  // written for the preview reads them too. A URL is kept in data-url rather
  // than href, so no click can navigate the window away
  const anchor = (from: number, to: number, cls: string, attributes: Record<string, string>) => {
    if (to > from) decorations.push(Decoration.mark({ tagName: 'a', class: cls, attributes }).range(from, to))
  }
  const line = (pos: number, cls: string) => decorations.push(Decoration.line({ class: cls }).range(lineOf(pos).from))
  /** A mark and the space that separates it from the text it introduces */
  const withSpace = (to: number) => (text(to, to + 1) === ' ' ? to + 1 : to)
  const block = (node: SyntaxNode) => {
    // A block widget replaces whole lines
    const from = lineOf(node.from).from
    const to = lineOf(node.to).to
    if (touchesSelection(from, to)) return false
    const widget = new RenderedWidget(text(from, to), true, wikilinkExists)
    decorations.push(Decoration.replace({ widget, block: true }).range(from, to))
    return true
  }

  tree.iterate({
    enter(ref) {
      const node = ref.node
      const name = node.name

      const heading = /^ATXHeading(\d)$/.exec(name)
      if (heading) {
        line(node.from, `cm-lp-h${heading[1]}`)
        if (!onActiveLine(node.from, node.to)) {
          node.getChildren('HeaderMark').forEach((m, i) => (i === 0 ? hide(m.from, withSpace(m.to)) : hide(m.from, m.to)))
        }
        return
      }

      const style = INLINE_STYLES[name]
      if (style) {
        mark(node.from, node.to, style.class)
        if (!onActiveLine(node.from, node.to)) node.getChildren(style.mark).forEach(m => hide(m.from, m.to))
        return
      }

      switch (name) {
        case 'Wikilink': {
          const target = node.getChild('WikilinkTarget')
          if (!target) return false
          const label = node.getChild('WikilinkLabel') ?? target
          const name = text(target.from, target.to).trim()
          const cls = wikilinkExists(name) ? 'cm-lp-wikilink wikilink' : 'cm-lp-wikilink wikilink missing'
          anchor(label.from, label.to, cls, { 'data-target': name })
          if (!onActiveLine(node.from, node.to)) {
            hide(node.from, label.from)
            hide(label.to, node.to)
          }
          return false
        }
        case 'Link': {
          const marks = node.getChildren('LinkMark')
          const url = node.getChild('URL')
          if (marks.length < 2 || !url) return
          anchor(marks[0].to, marks[1].from, 'cm-lp-link', { 'data-url': text(url.from, url.to) })
          if (!onActiveLine(node.from, node.to)) {
            hide(node.from, marks[0].to)
            hide(marks[1].from, node.to)
          }
          return false
        }
        case 'URL': {
          // A bare or angle-bracketed URL; one inside a link is handled there
          const parent = node.parent?.name
          if (parent === 'Link' || parent === 'Image') return
          anchor(node.from, node.to, 'cm-lp-link', { 'data-url': text(node.from, node.to) })
          return
        }
        case 'Autolink':
          if (!onActiveLine(node.from, node.to)) node.getChildren('LinkMark').forEach(m => hide(m.from, m.to))
          return
        case 'Image':
        case 'InlineMath':
          if (!onActiveLine(node.from, node.to)) {
            decorations.push(Decoration.replace({ widget: new RenderedWidget(text(node.from, node.to), false, wikilinkExists) }).range(node.from, node.to))
          }
          return false
        case 'DisplayMath':
          // On a line of its own it is a block; within a paragraph it is inline
          if (node.parent?.name === 'Document') return block(node) ? false : undefined
          if (!onActiveLine(node.from, node.to)) {
            decorations.push(Decoration.replace({ widget: new RenderedWidget(text(node.from, node.to), false, wikilinkExists) }).range(node.from, node.to))
          }
          return false
        case 'Table':
          return block(node) ? false : undefined
        case 'FencedCode': {
          const info = node.getChild('CodeInfo')
          if (info && text(info.from, info.to).trim() === 'mermaid' && block(node)) return false
          for (let pos = node.from; pos <= node.to; pos = lineOf(pos).to + 1) line(pos, 'cm-lp-codeblock')
          return false
        }
        case 'Tag':
          mark(node.from, node.to, 'cm-lp-tag')
          return
        case 'Blockquote':
          for (let pos = node.from; pos <= node.to; pos = lineOf(pos).to + 1) line(pos, 'cm-lp-quote')
          return
        case 'QuoteMark':
          if (!onActiveLine(node.from, node.to)) hide(node.from, withSpace(node.to))
          return
        case 'ListMark': {
          if (onActiveLine(node.from, node.to)) return
          const item = node.parent
          if (item?.getChild('Task')) hide(node.from, withSpace(node.to))
          else if (item?.parent?.name === 'BulletList') {
            decorations.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to))
          }
          return
        }
        case 'TaskMarker':
          if (!onActiveLine(node.from, node.to)) {
            const checked = /x/i.test(text(node.from, node.to))
            decorations.push(Decoration.replace({ widget: new TaskWidget(checked) }).range(node.from, node.to))
          }
          return
        case 'HorizontalRule':
          if (!onActiveLine(node.from, node.to)) {
            decorations.push(Decoration.replace({ widget: new RuleWidget() }).range(node.from, node.to))
          }
          return
      }
    },
  })

  return Decoration.set(decorations, true)
}

/** The edit that ticks or unticks the task whose marker starts at `from` */
export function toggleTask(state: EditorState, from: number): TransactionSpec | null {
  const marker = state.sliceDoc(from, from + 3)
  if (!/^\[[ xX]\]$/.test(marker)) return null
  return { changes: { from, to: from + 3, insert: marker === '[ ]' ? '[x]' : '[ ]' } }
}
