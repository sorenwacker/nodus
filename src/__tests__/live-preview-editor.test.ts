/**
 * The live preview editor component (PRODUCT_DESIGN.md > Live preview editing):
 * the text it hands back is exactly the text typed, `[[` opens the node
 * picker, and Cmd/Ctrl-click follows a link.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { EditorView } from '@codemirror/view'
import LivePreviewEditor from '../components/LivePreviewEditor.vue'

beforeAll(() => {
  // jsdom measures nothing; CodeMirror asks ranges for their boxes
  const empty = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] })
  Range.prototype.getClientRects = empty as unknown as () => DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
})

function editor(text: string, exists: (t: string) => boolean = () => true) {
  const wrapper = mount(LivePreviewEditor, {
    props: { modelValue: text, wikilinkExists: exists },
    attachTo: document.body,
  })
  const view = EditorView.findFromDOM(wrapper.find('.cm-editor').element as HTMLElement)!
  const type = (insert: string) => {
    const head = view.state.selection.main.head
    view.dispatch({ changes: { from: head, insert }, selection: { anchor: head + insert.length }, userEvent: 'input.type' })
  }
  return { wrapper, view, type }
}

const lastValue = (wrapper: ReturnType<typeof mount>) => {
  const updates = wrapper.emitted('update:modelValue') as string[][] | undefined
  return updates?.[updates.length - 1][0]
}

describe('the live preview editor', () => {
  it('hands back exactly the text, whatever Markdown style it uses', () => {
    const text = '* star\n- dash\n__under__ and _em_\n| a |b|\n|-|-|\n| 1 |2|\n'
    const { wrapper, view, type } = editor(text)
    view.dispatch({ selection: { anchor: text.length } })
    type('x')
    expect(lastValue(wrapper)).toBe(text + 'x')
    wrapper.unmount()
  })

  it('opens the node picker on [[ and puts the chosen title in', () => {
    const { wrapper, view, type } = editor('See ')
    view.dispatch({ selection: { anchor: 4 } })
    type('[')
    expect(wrapper.emitted('wikilink-trigger')).toBeUndefined()
    type('[')
    expect(wrapper.emitted('wikilink-trigger')![0][0]).toMatchObject({ start: 4 })
    type('Be')
    ;(wrapper.vm as unknown as { insertWikilink: (t: string) => void }).insertWikilink('Beta')
    expect(view.state.doc.toString()).toBe('See [[Beta]]')
    expect(view.state.selection.main.head).toBe(12)
    wrapper.unmount()
  })

  it('cancels the picker once the link is closed by hand', () => {
    const { wrapper, view, type } = editor('')
    view.dispatch({ selection: { anchor: 0 } })
    type('[[')
    type('Beta]]')
    expect(wrapper.emitted('wikilink-cancel')).toBeTruthy()
    wrapper.unmount()
  })

  it('follows a wikilink on Cmd/Ctrl-click and leaves a plain click to the cursor', async () => {
    const { wrapper, view } = editor('Read [[Beta]] now\nnext')
    view.dispatch({ selection: { anchor: view.state.doc.length } })
    await nextTick()
    const link = wrapper.find('.cm-lp-wikilink').element
    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(wrapper.emitted('open-wikilink')).toBeUndefined()
    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, metaKey: true }))
    expect(wrapper.emitted('open-wikilink')![0]).toEqual(['Beta'])
    wrapper.unmount()
  })

  it('takes a new text from outside, as when the file changes', async () => {
    const { wrapper, view } = editor('old')
    await wrapper.setProps({ modelValue: 'new text' })
    expect(view.state.doc.toString()).toBe('new text')
    wrapper.unmount()
  })
})
