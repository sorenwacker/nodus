/**
 * The card on the canvas edits in live preview, in place, and keeps the keys
 * and behaviour of its textarea (PRODUCT_DESIGN.md > Live preview editing,
 * rollout step 2).
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { EditorView } from '@codemirror/view'
import NoteTextEditor from '../components/NoteTextEditor.vue'
import { noteEditorIn, scrollContainerOf } from '../lib/noteEditor'

beforeAll(() => {
  const empty = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] })
  Range.prototype.getClientRects = empty as unknown as () => DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})

function card(text: string) {
  return mount(NoteTextEditor, {
    props: { modelValue: text, spellcheckEnabled: false, placeholder: '' },
    attrs: { class: 'inline-editor' },
    attachTo: document.body,
    global: { plugins: [createPinia()] },
  })
}

const viewIn = (root: Element) => EditorView.findFromDOM(root.querySelector('.cm-editor') as HTMLElement)!

describe('the card editor', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  it('edits in live preview, handing back exactly the text', () => {
    const wrapper = card('* one\n__two__')
    expect(wrapper.find('.inline-editor .cm-editor').exists()).toBe(true)
    const view = viewIn(wrapper.element)
    view.dispatch({ changes: { from: view.state.doc.length, insert: '!' }, userEvent: 'input.type' })
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual(['* one\n__two__!'])
    wrapper.unmount()
  })

  it('is a textarea when Settings chooses source mode', () => {
    localStorage.setItem('nodus_live_preview', 'false')
    const wrapper = card('text')
    expect(wrapper.find('textarea.inline-editor').exists()).toBe(true)
    wrapper.unmount()
  })

  it('saves when focus leaves the card, not when it moves within the editor', () => {
    const wrapper = card('text')
    const content = wrapper.find('.cm-content').element
    const inside = wrapper.find('.cm-editor').element
    content.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: inside }))
    expect(wrapper.emitted('save')).toBeUndefined()
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    content.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }))
    expect(wrapper.emitted('save')).toHaveLength(1)
    wrapper.unmount()
  })

  it('passes its keys to the canvas, and Cmd/Ctrl+Enter adds no line before the save', () => {
    const wrapper = card('text')
    const view = viewIn(wrapper.element)
    view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    view.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, metaKey: true, bubbles: true }))
    expect((wrapper.emitted('keydown') as KeyboardEvent[][]).map(([e]) => e.key)).toEqual(['Escape', 'Enter'])
    expect(view.state.doc.toString()).toBe('text')
    wrapper.unmount()
  })
})

describe('reaching the card editor', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  it('puts the cursor at the end and selects a range in live preview', () => {
    const wrapper = card('hello world')
    const editor = noteEditorIn(document)!
    const view = viewIn(wrapper.element)
    editor.focusEnd()
    expect(view.state.selection.main.head).toBe(11)
    editor.select(6, 11)
    expect([view.state.selection.main.from, view.state.selection.main.to]).toEqual([6, 11])
    wrapper.unmount()
  })

  it('does the same in a textarea', () => {
    localStorage.setItem('nodus_live_preview', 'false')
    const wrapper = card('hello world')
    const textarea = wrapper.find('textarea').element as HTMLTextAreaElement
    const editor = noteEditorIn(document)!
    editor.focusEnd()
    expect(textarea.selectionStart).toBe(11)
    editor.select(0, 5)
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([0, 5])
    wrapper.unmount()
  })

  it('scrolls the live preview text with the wheel, where its scroller is', () => {
    const wrapper = card('text')
    const line = wrapper.find('.cm-line').element as HTMLElement
    expect(scrollContainerOf(line)).toBe(wrapper.find('.cm-scroller').element)
    wrapper.unmount()
  })
})
