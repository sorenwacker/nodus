/**
 * The open card editor, whichever kind it is: live preview or a textarea
 * (PRODUCT_DESIGN.md > Live preview editing, rollout step 2).
 *
 * The canvas focuses the editor, selects search matches in it and scrolls it.
 * Each of those reached for a textarea; they go through this instead, so they
 * work for both.
 */
import { EditorView } from '@codemirror/view'

export interface CardEditor {
  focus(): void
  /** Focus with the cursor after the last character */
  focusEnd(): void
  /** Select a range and scroll it into view */
  select(from: number, to: number): void
}

function liveEditor(view: EditorView): CardEditor {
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

function textareaEditor(textarea: HTMLTextAreaElement): CardEditor {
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

/** The card editor within `root`, or null when no card is being edited */
export function cardEditorIn(root: ParentNode): CardEditor | null {
  const element = root.querySelector('.inline-editor')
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
