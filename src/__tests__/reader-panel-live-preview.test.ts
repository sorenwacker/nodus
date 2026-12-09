/**
 * The storyline reader and the preview panel edit in live preview too, with
 * the same editor component (PRODUCT_DESIGN.md > Live preview editing, rollout
 * step 3).
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { EditorView } from '@codemirror/view'
import en from '../i18n/locales/en.json'
import NoteTextEditor from '../components/NoteTextEditor.vue'
import CanvasPreviewPanel from '../canvas/components/CanvasPreviewPanel.vue'
import { useNodesStore } from '../stores/nodes'

beforeAll(() => {
  const empty = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] })
  Range.prototype.getClientRects = empty as unknown as () => DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})

const viewIn = (root: Element) => EditorView.findFromDOM(root.querySelector('.cm-editor') as HTMLElement)!
const typeAtEnd = (view: EditorView, insert: string) =>
  view.dispatch({
    changes: { from: view.state.doc.length, insert },
    selection: { anchor: view.state.doc.length + insert.length },
    userEvent: 'input.type',
  })

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
  setActivePinia(createPinia())
})

describe('the note editor', () => {
  it('keeps the frontmatter out of sight and hands it back unchanged', () => {
    const wrapper = mount(NoteTextEditor, {
      props: { modelValue: '---\ntype: note\n---\nBody', spellcheckEnabled: false, placeholder: '' },
      attachTo: document.body,
    })
    const view = viewIn(wrapper.element)
    expect(view.state.doc.toString()).toBe('Body')
    typeAtEnd(view, '!')
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['---\ntype: note\n---\nBody!'])
    wrapper.unmount()
  })
})

describe('a body whose frontmatter was already set aside', () => {
  // The card and the fullscreen editor split the frontmatter off themselves;
  // splitting again hid a body that itself began with a --- block
  it('is shown whole', () => {
    const body = '---\nnot: metadata\n---\ntext'
    const wrapper = mount(NoteTextEditor, {
      props: { modelValue: body, hideFrontmatter: false },
      attachTo: document.body,
    })
    expect(viewIn(wrapper.element).state.doc.toString()).toBe(body)
    wrapper.unmount()
  })
})

describe('the preview panel', () => {
  function panel() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useNodesStore()
    store.nodes = [{ id: 'b', title: 'Beta', node_type: 'note', canvas_x: 0, canvas_y: 0 }] as unknown as typeof store.nodes
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    return mount(CanvasPreviewPanel, {
      props: { visible: true, nodeId: 'a', title: 'Alpha', content: '', rawContent: '---\ndate: 100\n---\nAlpha body' },
      global: { plugins: [i18n, pinia], stubs: { MarkdownContent: true } },
      attachTo: document.body,
    })
  }

  it('edits in live preview and saves exactly what was typed, frontmatter kept', async () => {
    const wrapper = panel()
    await wrapper.find('h3').trigger('dblclick')
    const view = viewIn(wrapper.element)
    expect(view.state.doc.toString()).toBe('Alpha body')
    typeAtEnd(view, ' more')
    await nextTick()
    await wrapper.find('.preview-btn-primary').trigger('click')
    expect(wrapper.emitted('save')!.at(-1)).toEqual(['a', '---\ndate: 100\n---\nAlpha body more'])
    wrapper.unmount()
  })

  it('links while typing, Enter writing the highlighted link', async () => {
    const wrapper = panel()
    await wrapper.find('h3').trigger('dblclick')
    const view = viewIn(wrapper.element)
    typeAtEnd(view, ' [[Be')
    await nextTick()
    expect(document.body.querySelector('.wikilink-suggest li.highlighted')?.textContent?.trim()).toBe('Beta')
    view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await nextTick()
    expect(view.state.doc.toString()).toBe('Alpha body [[Beta]]')
    wrapper.unmount()
  })
})

describe('the storyline reader', () => {
  const reader = readFileSync(join(__dirname, '..', 'components', 'StorylineReader.vue'), 'utf8')

  it('edits a section with the note editor, saving on leaving and keeping its keys', () => {
    const tag = reader.slice(reader.indexOf('<NoteTextEditor'), reader.indexOf('/>', reader.indexOf('<NoteTextEditor')))
    expect(tag).toContain('v-model="editingText"')
    expect(tag).toContain('@save="saveSectionEdit"')
    expect(tag).toContain('@keydown="onEditorKeydown"')
    expect(reader).not.toMatch(/<textarea[^>]*section-editor/)
  })

  it('focuses whichever editor is open', () => {
    expect(reader).toContain("noteEditorIn(document, '.section-editor')?.focus()")
  })
})
