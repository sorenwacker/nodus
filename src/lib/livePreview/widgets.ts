/**
 * What live preview draws in place of Markdown syntax
 * (PRODUCT_DESIGN.md > Live preview editing).
 *
 * Blocks and inline math are drawn by the same renderer as the preview, so a
 * note looks the same whichever way it is shown. Each widget has a `name` the
 * tests and the click handling identify it by.
 */
import { WidgetType } from '@codemirror/view'
import { renderMarkdown, renderPendingContent } from '../../services/MarkdownRenderService'

export class BulletWidget extends WidgetType {
  readonly name = 'bullet'

  eq() {
    return true
  }

  toDOM() {
    const el = document.createElement('span')
    el.className = 'cm-lp-bullet'
    el.textContent = '•'
    return el
  }
}

export class TaskWidget extends WidgetType {
  readonly name = 'task'

  constructor(readonly checked: boolean) {
    super()
  }

  eq(other: TaskWidget) {
    return other.checked === this.checked
  }

  toDOM() {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'cm-lp-task'
    box.checked = this.checked
    return box
  }

  // The click is handled by the editor, which edits the marker
  ignoreEvent() {
    return false
  }
}

export class RuleWidget extends WidgetType {
  readonly name = 'rule'

  eq() {
    return true
  }

  toDOM() {
    const el = document.createElement('span')
    el.className = 'cm-lp-rule'
    return el
  }
}

/** A block, or inline math, drawn by the preview's renderer */
export class RenderedWidget extends WidgetType {
  readonly name = 'rendered'

  constructor(
    readonly source: string,
    readonly block: boolean,
    readonly wikilinkExists: (target: string) => boolean
  ) {
    super()
  }

  eq(other: RenderedWidget) {
    return other.source === this.source && other.block === this.block
  }

  toDOM() {
    const el = document.createElement(this.block ? 'div' : 'span')
    el.className = this.block ? 'cm-lp-block node-content' : 'cm-lp-inline'
    // Safe: renderMarkdown returns sanitizeHtml() output
    const html = renderMarkdown(this.source, { wikilinkExists: this.wikilinkExists })
    el.innerHTML = this.block ? html : unwrapParagraph(html)
    // Math and diagrams are filled in once the element is in the document
    requestAnimationFrame(() => void renderPendingContent(el))
    return el
  }

  // Clicks reach the editor, which moves the cursor into the source
  ignoreEvent() {
    return false
  }
}

/** Inline content rendered on its own comes wrapped in a paragraph */
function unwrapParagraph(html: string): string {
  const m = /^\s*<p>([\s\S]*)<\/p>\s*$/.exec(html)
  return m ? m[1] : html
}
