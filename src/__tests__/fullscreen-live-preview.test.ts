/**
 * The fullscreen editor edits in live preview, with no switch between reading
 * and editing; source mode is the split view (PRODUCT_DESIGN.md > Live preview
 * editing).
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { mount, DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createPinia } from 'pinia'
import { nextTick } from 'vue'
import { EditorView } from '@codemirror/view'
import en from '../i18n/locales/en.json'

const nodes = new Map<string, { id: string; title: string; markdown_content: string }>()
const updateNodeContent = vi.fn(async (id: string, content: string) => {
  const node = nodes.get(id)
  if (node) node.markdown_content = content
})

vi.mock('../stores/nodes', () => ({
  useNodesStore: () => ({
    getNode: (id: string) => nodes.get(id),
    get filteredNodes() {
      return [...nodes.values()]
    },
    updateNodeContent,
    updateNodeTitle: vi.fn(),
  }),
}))

vi.mock('../lib/tauri', () => ({ openExternal: vi.fn() }))

vi.mock('../services/MarkdownRenderService', () => ({
  renderMarkdown: (text: string) => `<p>${text}</p>`,
  renderPendingContent: vi.fn(async () => {}),
}))

beforeAll(() => {
  const empty = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] })
  Range.prototype.getClientRects = empty as unknown as () => DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
let wrapper: VueWrapper | null = null

async function open(nodeId: string) {
  const FullscreenNodeModal = (await import('../components/FullscreenNodeModal.vue')).default
  wrapper = mount(FullscreenNodeModal, {
    props: { visible: true, nodeId },
    global: { plugins: [i18n, createPinia()] },
  })
  await nextTick()
  return wrapper
}

const inBody = (selector: string) => document.body.querySelector(selector)
const editorView = () => EditorView.findFromDOM(inBody('.cm-editor') as HTMLElement)!

describe('the fullscreen editor', () => {
  beforeEach(() => {
    localStorage.clear()
    nodes.clear()
    updateNodeContent.mockClear()
    nodes.set('a', { id: 'a', title: 'Alpha', markdown_content: '---\ntype: note\n---\n* one\n__two__\n' })
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
  })

  it('opens in live preview, editing without a reading mode', async () => {
    await open('a')
    expect(inBody('.live-preview-editor')).not.toBeNull()
    expect(inBody('textarea.fullscreen-editor')).toBeNull()
    expect(editorView().state.doc.toString()).toBe('* one\n__two__\n')
  })

  it('opens in source mode, the split view, when Settings chooses it', async () => {
    localStorage.setItem('nodus_live_preview', 'false')
    await open('a')
    expect(inBody('textarea.fullscreen-editor')).not.toBeNull()
    expect(inBody('.fullscreen-preview')).not.toBeNull()
  })

  it('switches between live preview and source', async () => {
    await open('a')
    await new DOMWrapper(inBody('button.mode-toggle')!).trigger('click')
    expect(inBody('textarea.fullscreen-editor')).not.toBeNull()
    await new DOMWrapper(inBody('button.mode-toggle')!).trigger('click')
    expect(inBody('.live-preview-editor')).not.toBeNull()
  })

  it('saves exactly what was typed, with the frontmatter it kept aside', async () => {
    vi.useFakeTimers()
    try {
      await open('a')
      const view = editorView()
      view.dispatch({ changes: { from: view.state.doc.length, insert: 'three' }, userEvent: 'input.type' })
      await vi.advanceTimersByTimeAsync(600)
      expect(updateNodeContent).toHaveBeenCalledWith('a', '---\ntype: note\n---\n* one\n__two__\nthree')
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens a wikilink on Cmd/Ctrl-click', async () => {
    nodes.set('a', { id: 'a', title: 'Alpha', markdown_content: 'See [[Beta]]\nnext' })
    const modal = await open('a')
    const view = editorView()
    view.dispatch({ selection: { anchor: view.state.doc.length } })
    await nextTick()
    inBody('.cm-lp-wikilink')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, ctrlKey: true }))
    expect(modal.emitted('navigate-to-node')![0]).toEqual(['Beta'])
  })

  it('links while typing: the typing stays in the note and Enter writes the link', async () => {
    nodes.set('b', { id: 'b', title: 'Beta', markdown_content: '' })
    nodes.set('a', { id: 'a', title: 'Alpha', markdown_content: 'See ' })
    await open('a')
    const view = editorView()
    view.dispatch({ changes: { from: 4, insert: '[[Be' }, selection: { anchor: 8 }, userEvent: 'input.type' })
    await nextTick()
    expect(inBody('.wikilink-suggest li.highlighted')?.textContent?.trim()).toBe('Beta')
    view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await nextTick()
    expect(view.state.doc.toString()).toBe('See [[Beta]]')
    expect(wrapper!.emitted('close')).toBeUndefined()
  })
})
