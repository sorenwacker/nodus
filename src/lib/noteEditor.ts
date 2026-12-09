/**
 * An open note editor, whichever kind it is: live preview or a textarea
 * (PRODUCT_DESIGN.md > Live preview editing).
 *
 * The canvas and the reader focus the editor, select search matches in it and
 * scroll it. Each of those reached for a textarea; they go through this
 * instead, so they work for both.
 */
import { EditorView } from '@codemirror/view'

export interface NoteEditor {
  focus(): void
  /** Focus with the cursor after the last character */
  focusEnd(): void
  /** Select a range and scroll it into view */
  select(from: number, to: number): void
}

function liveEditor(view: EditorView): NoteEditor {
  return {
    focus: () => view.focus(),
    focusEnd() {
      view.dispatch({ selection: { anchor: view.state.doc.length } })
      view.focus()
    },
    select(from, to) {
      view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true })
      view.focus()
    },
  }
}

function textareaEditor(textarea: HTMLTextAreaElement): NoteEditor {
  return {
    focus: () => textarea.focus(),
    focusEnd() {
      textarea.focus()
      textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    },
    select(from, to) {
      textarea.focus()
      textarea.setSelectionRange(from, to)
      const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20
      const linesBefore = textarea.value.substring(0, from).split('\n').length - 1
      textarea.scrollTop = linesBefore * lineHeight - textarea.clientHeight / 2
    },
  }
}

/** The editor matching `selector` within `root`, or null when none is open */
export function noteEditorIn(root: ParentNode, selector = '.inline-editor'): NoteEditor | null {
  const element = root.querySelector(selector)
  if (!element) return null
  if (element instanceof HTMLTextAreaElement) return textareaEditor(element)
  const dom = element.querySelector<HTMLElement>('.cm-editor')
  const view = dom ? EditorView.findFromDOM(dom) : null
  return view ? liveEditor(view) : null
}

/** The element a wheel over `target` scrolls before the canvas pans */
export function scrollContainerOf(target: HTMLElement): HTMLElement | null {
  return (
    target.closest<HTMLElement>('.node-content') ??
    target.closest<HTMLElement>('.inline-editor .cm-scroller') ??
    target.closest<HTMLElement>('textarea.inline-editor')
  )
}
