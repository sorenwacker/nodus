/**
 * Live preview draws the Markdown rendered and shows a line's syntax only where
 * the cursor or a selection is (PRODUCT_DESIGN.md > Live preview editing).
 *
 * The decorations are a function of the editor state alone, so they are read
 * here without a view.
 */
import { describe, it, expect } from 'vitest'
import { EditorState, EditorSelection } from '@codemirror/state'
import type { Decoration } from '@codemirror/view'
import { livePreviewState, livePreviewDecorations, toggleTask } from '../lib/livePreview'

interface Drawn {
  from: number
  to: number
  /** hide | widget:<name> | block:<name> | mark:<class> | line:<class> */
  kind: string
  attrs?: Record<string, string>
}

function state(doc: string, cursor: number, exists: (t: string) => boolean = () => true) {
  return EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: livePreviewState({ wikilinkExists: exists }),
  })
}

function drawn(s: EditorState): Drawn[] {
  const out: Drawn[] = []
  s.field(livePreviewDecorations).between(0, s.doc.length, (from, to, deco: Decoration) => {
    const spec = deco.spec as { widget?: { name: string }; block?: boolean; class?: string; attributes?: Record<string, string> }
    if (spec.widget) out.push({ from, to, kind: `${spec.block ? 'block' : 'widget'}:${spec.widget.name}` })
    else if (from === to && spec.class) out.push({ from, to, kind: `line:${spec.class}` })
    else if (spec.class) out.push({ from, to, kind: `mark:${spec.class}`, attrs: spec.attributes })
    else out.push({ from, to, kind: 'hide' })
  })
  return out
}

const hidden = (s: EditorState) => drawn(s).filter(d => d.kind === 'hide').map(d => s.sliceDoc(d.from, d.to))
const has = (s: EditorState, kind: string) => drawn(s).some(d => d.kind === kind)

describe('live preview', () => {
  it('hides a heading mark away from the cursor and shows it on the cursor line', () => {
    const doc = '# Title\n\nbody'
    expect(hidden(state(doc, doc.length))).toEqual(['# '])
    expect(hidden(state(doc, 3))).toEqual([])
    expect(has(state(doc, 3), 'line:cm-lp-h1')).toBe(true)
  })

  it('hides emphasis marks and styles what they enclose', () => {
    const doc = '**bold** and *em*\nnext'
    const s = state(doc, doc.length)
    expect(hidden(s)).toEqual(['**', '**', '*', '*'])
    expect(drawn(s).find(d => d.kind === 'mark:cm-lp-strong')).toMatchObject({ from: 0, to: 8 })
    expect(has(s, 'mark:cm-lp-em')).toBe(true)
  })

  it('shows the source of every line a selection spans', () => {
    const doc = '**a**\n**b**\n**c**'
    const s = EditorState.create({
      doc,
      selection: EditorSelection.range(0, 8),
      extensions: livePreviewState({ wikilinkExists: () => true }),
    })
    expect(hidden(s)).toEqual(['**', '**'])
  })

  it('draws a wikilink as its label, linked to its target', () => {
    const doc = 'See [[Beta|the beta]] now\nnext'
    const s = state(doc, doc.length)
    expect(hidden(s)).toEqual(['[[Beta|', ']]'])
    const link = drawn(s).find(d => d.kind === 'mark:cm-lp-wikilink wikilink')!
    expect(s.sliceDoc(link.from, link.to)).toBe('the beta')
    expect(link.attrs).toEqual({ 'data-target': 'Beta' })
  })

  it('marks a wikilink whose target does not exist', () => {
    const doc = '[[Nowhere]]\nnext'
    expect(has(state(doc, doc.length, () => false), 'mark:cm-lp-wikilink wikilink missing')).toBe(true)
  })

  it('draws a Markdown link as its text, linked to its URL', () => {
    const doc = '[site](https://example.org)\nnext'
    const s = state(doc, doc.length)
    expect(hidden(s)).toEqual(['[', '](https://example.org)'])
    expect(drawn(s).find(d => d.kind === 'mark:cm-lp-link')!.attrs).toEqual({ 'data-url': 'https://example.org' })
  })

  it('draws a bullet and a task checkbox in place of their marks', () => {
    const doc = '- item\n- [ ] todo\nnext'
    const s = state(doc, doc.length)
    expect(drawn(s).filter(d => d.kind === 'widget:bullet')).toHaveLength(1)
    const box = drawn(s).find(d => d.kind === 'widget:task')!
    expect(s.sliceDoc(box.from, box.to)).toBe('[ ]')
    expect(hidden(s)).toEqual(['- '])
  })

  it('toggles a task by editing its marker', () => {
    const doc = '- [ ] todo\nnext'
    const s = state(doc, doc.length)
    const box = drawn(s).find(d => d.kind === 'widget:task')!
    const once = s.update(toggleTask(s, box.from)!).state
    expect(once.doc.toString()).toBe('- [x] todo\nnext')
    expect(once.update(toggleTask(once, box.from)!).state.doc.toString()).toBe('- [ ] todo\nnext')
  })

  it('marks tags as the tag extractor reads them', () => {
    const doc = 'an #idea here\nnext'
    const tag = drawn(state(doc, doc.length)).find(d => d.kind === 'mark:cm-lp-tag')!
    expect(doc.slice(tag.from, tag.to)).toBe('#idea')
  })

  it('renders a Mermaid block until the cursor enters it', () => {
    const doc = 'intro\n```mermaid\ngraph TD; A-->B\n```\nafter'
    expect(drawn(state(doc, 0)).find(d => d.kind === 'block:rendered')).toMatchObject({ from: 6, to: 36 })
    expect(has(state(doc, 20), 'block:rendered')).toBe(false)
  })

  it('renders display math across lines and inline math in a line', () => {
    const doc = 'intro\n$$\nx^2\n$$\nand $y$ here'
    const s = state(doc, 0)
    expect(drawn(s).find(d => d.kind === 'block:rendered')).toMatchObject({ from: 6, to: 15 })
    const inline = drawn(s).find(d => d.kind === 'widget:rendered')!
    expect(doc.slice(inline.from, inline.to)).toBe('$y$')
  })

  it('renders a table until the cursor enters it', () => {
    const doc = 'intro\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nafter'
    expect(has(state(doc, 0), 'block:rendered')).toBe(true)
    expect(has(state(doc, 12), 'block:rendered')).toBe(false)
  })

  it('never changes the text it draws', () => {
    const doc = '* star\n- dash\n__under__ *em*\n| a |b|\n|-|-|\n| 1 |2|'
    expect(state(doc, 0).doc.toString()).toBe(doc)
  })
})
