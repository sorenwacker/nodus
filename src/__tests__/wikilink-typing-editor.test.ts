/**
 * Linking while typing, in the editor every note view uses
 * (PRODUCT_DESIGN.md > Live preview editing > Linking while typing): the
 * typing stays in the note, Enter writes the highlighted link, and a title no
 * node has is created.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { EditorView } from '@codemirror/view'
import en from '../i18n/locales/en.json'

type TestNode = { id: string; title: string; canvas_x: number; canvas_y: number; workspace_id: string | null }
const nodes: TestNode[] = []
const createNode = vi.fn(async (input: { title: string }) => {
  const node = { id: `n${nodes.length}`, canvas_x: 0, canvas_y: 0, workspace_id: 'w1', ...input }
  nodes.push(node as TestNode)
  return node
})

vi.mock('../stores/nodes', () => ({
  useNodesStore: () => ({
    get filteredNodes() {
      return nodes
    },
    getNode: (id: string) => nodes.find(n => n.id === id),
    createNode,
  }),
}))

beforeAll(() => {
  const empty = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] })
  Range.prototype.getClientRects = empty as unknown as () => DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

async function editor(text: string) {
  const NoteTextEditor = (await import('../components/NoteTextEditor.vue')).default
  const wrapper = mount(NoteTextEditor, {
    props: {
      modelValue: text,
      nodeId: 'self',
      hideFrontmatter: false,
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
    },
    global: { plugins: [i18n, createPinia()] },
    attachTo: document.body,
  })
  return wrapper
}

const view = () => EditorView.findFromDOM(document.body.querySelector('.cm-editor') as HTMLElement)!
function type(insert: string) {
  const v = view()
  const head = v.state.selection.main.head
  v.dispatch({ changes: { from: head, insert }, selection: { anchor: head + insert.length }, userEvent: 'input.type' })
}
function press(key: string) {
  view().contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}
const items = () => [...document.body.querySelectorAll('.wikilink-suggest li')].map(li => li.textContent?.trim())
const highlighted = () => document.body.querySelector('.wikilink-suggest li.highlighted')?.textContent?.trim()

describe('linking while typing', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    createNode.mockClear()
    nodes.splice(0, nodes.length,
      { id: 'self', title: 'Current', canvas_x: 0, canvas_y: 0, workspace_id: 'w1' },
      { id: 'b', title: 'Beta', canvas_x: 400, canvas_y: 0, workspace_id: 'w1' },
      { id: 'c', title: 'Bet', canvas_x: 800, canvas_y: 0, workspace_id: 'w1' })
  })

  it('keeps the typing in the note and filters the list by it', async () => {
    const wrapper = await editor('See ')
    view().dispatch({ selection: { anchor: 4 } })
    type('[[')
    await nextTick()
    expect(items()).toEqual(['Bet', 'Beta'])
    type('Beta')
    await nextTick()
    expect(view().state.doc.toString()).toBe('See [[Beta')
    expect(items()).toEqual(['Beta'])
    wrapper.unmount()
  })

  it('writes the highlighted link on Enter, and Down moves the highlight', async () => {
    const wrapper = await editor('')
    type('[[Be')
    await nextTick()
    expect(highlighted()).toBe('Bet')
    press('ArrowDown')
    await nextTick()
    expect(highlighted()).toBe('Beta')
    press('Enter')
    await flushPromises()
    expect(view().state.doc.toString()).toBe('[[Beta]]')
    expect(document.body.querySelector('.wikilink-suggest')).toBeNull()
    wrapper.unmount()
  })

  it('creates a note no node has the title of, beside this one, and links it', async () => {
    const wrapper = await editor('')
    type('[[new note')
    await nextTick()
    expect(items()).toEqual([en.nodePicker.createTitled.replace('{title}', 'new note')])
    press('Enter')
    await flushPromises()
    expect(createNode).toHaveBeenCalledWith(expect.objectContaining({ title: 'new note', workspace_id: 'w1' }))
    const created = createNode.mock.calls[0][0] as unknown as { canvas_x: number; canvas_y: number }
    expect([created.canvas_x, created.canvas_y]).not.toEqual([0, 0])
    expect(view().state.doc.toString()).toBe('[[new note]]')
    wrapper.unmount()
  })

  it('closes on Escape, leaving the text as typed, and stays closed', async () => {
    const wrapper = await editor('')
    type('[[draft')
    await nextTick()
    press('Escape')
    await nextTick()
    expect(document.body.querySelector('.wikilink-suggest')).toBeNull()
    type('s')
    await nextTick()
    expect(document.body.querySelector('.wikilink-suggest')).toBeNull()
    expect(view().state.doc.toString()).toBe('[[drafts')
    expect(wrapper.emitted('keydown')).toBeUndefined()
    wrapper.unmount()
  })

  it('closes when ]] is typed', async () => {
    const wrapper = await editor('')
    type('[[Beta')
    await nextTick()
    type(']]')
    await nextTick()
    expect(document.body.querySelector('.wikilink-suggest')).toBeNull()
    expect(createNode).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('works the same in source mode', async () => {
    localStorage.setItem('nodus_live_preview', 'false')
    const wrapper = await editor('')
    const textarea = wrapper.find('textarea')
    await textarea.setValue('[[Bet')
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(5, 5)
    await textarea.trigger('input')
    expect(items()).toEqual(['Bet', 'Beta'])
    await textarea.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['[[Bet]]'])
    wrapper.unmount()
  })
})
