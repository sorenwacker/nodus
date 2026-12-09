/**
 * Live preview editing: Markdown edited as text and drawn rendered
 * (PRODUCT_DESIGN.md > Live preview editing).
 */
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { syntaxTree } from '@codemirror/language'
import { StateField, type Extension } from '@codemirror/state'
import { EditorView, type DecorationSet } from '@codemirror/view'
import { buildDecorations, livePreviewOptions, toggleTask, type LivePreviewOptions } from './decorations'
import { appSyntax } from './syntax'

export { toggleTask, type LivePreviewOptions }

export const livePreviewDecorations = StateField.define<DecorationSet>({
  create: buildDecorations,
  update(value, tr) {
    if (tr.docChanged || tr.selection || syntaxTree(tr.state) !== syntaxTree(tr.startState)) {
      return buildDecorations(tr.state)
    }
    return value
  },
  provide: f => EditorView.decorations.from(f),
})

/** The parser and the decorations, which need no view */
export function livePreviewState(options: LivePreviewOptions): Extension {
  return [
    livePreviewOptions.of(options),
    markdown({ base: markdownLanguage, extensions: appSyntax }),
    livePreviewDecorations,
  ]
}

export interface LivePreviewHandlers {
  /** Cmd/Ctrl-click on a wikilink */
  openWikilink: (target: string) => void
  /** Cmd/Ctrl-click on a URL */
  openUrl: (url: string) => void
}

/** What a click does: tick a task, follow a link, or open a block's source */
function clickHandling(handlers: LivePreviewHandlers): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      const target = event.target as HTMLElement
      const follow = event.metaKey || event.ctrlKey

      if (target.closest('.cm-lp-task')) {
        const spec = toggleTask(view.state, view.posAtDOM(target))
        if (spec) view.dispatch(spec)
        event.preventDefault()
        return true
      }

      if (follow) {
        const wikilink = target.closest<HTMLElement>('[data-wikilink], a.wikilink')
        const link = target.closest<HTMLElement>('[data-url], a[href]')
        if (wikilink) {
          handlers.openWikilink(wikilink.dataset.wikilink ?? wikilink.dataset.target ?? '')
        } else if (link) {
          handlers.openUrl(link.dataset.url ?? (link as HTMLAnchorElement).href)
        } else {
          return false
        }
        event.preventDefault()
        return true
      }

      // A rendered block or inline math opens its source where it was clicked
      const rendered = target.closest('.cm-lp-block, .cm-lp-inline')
      if (rendered) {
        view.dispatch({ selection: { anchor: view.posAtDOM(rendered) } })
        view.focus()
        event.preventDefault()
        return true
      }
      return false
    },
  })
}

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '15px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.6' },
  '.cm-content': { padding: '16px 24px', caretColor: 'var(--text-main)' },
  '.cm-lp-h1': { fontSize: '1.8em', fontWeight: '700' },
  '.cm-lp-h2': { fontSize: '1.5em', fontWeight: '700' },
  '.cm-lp-h3': { fontSize: '1.25em', fontWeight: '600' },
  '.cm-lp-h4, .cm-lp-h5, .cm-lp-h6': { fontWeight: '600' },
  '.cm-lp-strong': { fontWeight: '700' },
  '.cm-lp-em': { fontStyle: 'italic' },
  '.cm-lp-strike': { textDecoration: 'line-through' },
  '.cm-lp-code': { fontFamily: 'ui-monospace, monospace', background: 'var(--bg-surface-alt)', borderRadius: '3px' },
  '.cm-lp-codeblock': { fontFamily: 'ui-monospace, monospace', background: 'var(--bg-surface-alt)' },
  '.cm-lp-link, .cm-lp-wikilink': { color: 'var(--primary-color)', cursor: 'text' },
  '.cm-lp-missing': { opacity: '0.6', textDecoration: 'underline dashed' },
  '.cm-lp-tag': { color: 'var(--primary-color)' },
  '.cm-lp-quote': { borderLeft: '3px solid var(--border-default)', paddingLeft: '12px', color: 'var(--text-muted)' },
  '.cm-lp-bullet': { display: 'inline-block', width: '1ch' },
  '.cm-lp-task': { margin: '0 6px 0 0', verticalAlign: 'middle', cursor: 'pointer' },
  '.cm-lp-rule': { display: 'inline-block', width: '100%', borderTop: '1px solid var(--border-default)', verticalAlign: 'middle' },
  '.cm-lp-block': { cursor: 'text', padding: '4px 0' },
})

/** The complete editor behaviour, for a view */
export function livePreview(options: LivePreviewOptions & LivePreviewHandlers): Extension {
  return [livePreviewState(options), clickHandling(options), EditorView.lineWrapping, theme]
}

