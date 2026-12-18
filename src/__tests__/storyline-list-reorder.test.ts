import { describe, it, expect, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import StorylineNodeList from '../components/StorylineNodeList.vue'
import type { Node } from '../types'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

function node(id: string): Node {
  return { id, title: id, markdown_content: '', color_theme: null } as unknown as Node
}

let mounted: VueWrapper | null = null
const originalElementsFromPoint = document.elementsFromPoint

afterEach(() => {
  mounted?.unmount()
  mounted = null
  document.elementsFromPoint = originalElementsFromPoint
})

/** Two storyline lists on screen at once, as with two expanded panel sections, or a section and the reader's contents. */
function mountTwoLists() {
  const reorders: Record<string, string[][]> = { first: [], second: [] }
  const Host = defineComponent({
    render: () => [
      h(StorylineNodeList, {
        nodes: ['a1', 'a2', 'a3'].map(node),
        storylineId: 'first',
        onReorder: (ids: string[]) => reorders.first.push(ids),
      }),
      h(StorylineNodeList, {
        nodes: ['b1', 'b2', 'b3', 'b4'].map(node),
        storylineId: 'second',
        onReorder: (ids: string[]) => reorders.second.push(ids),
      }),
    ],
  })
  mounted = mount(Host, {
    attachTo: document.body,
    global: { plugins: [i18n], stubs: { Icon: true, NodePicker: true } },
  })
  const lists = mounted.findAll('.node-list')
  return { reorders, first: lists[0], second: lists[1] }
}

/** Press on one element, move over another, release. */
function drag(from: Element, over: Element) {
  document.elementsFromPoint = () => [over]
  from.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientY: 0, bubbles: true }))
  document.dispatchEvent(new PointerEvent('pointermove', { clientY: 40, bubbles: true }))
  document.dispatchEvent(new PointerEvent('pointerup', { clientY: 40, bubbles: true }))
}

describe('reordering one storyline list while another is on screen', () => {
  it('moves the item to the row it was dropped on in its own list', () => {
    const { reorders, second } = mountTwoLists()
    const items = second.findAll('.node-item').map(w => w.element)

    drag(items[0], items[2])

    expect(reorders.second).toEqual([['b2', 'b1', 'b3', 'b4']])
  })

  it('ignores a drop on a row of the other list', () => {
    const { reorders, first, second } = mountTwoLists()

    drag(second.findAll('.node-item')[0].element, first.findAll('.node-item')[1].element)

    expect(reorders.first).toEqual([])
    expect(reorders.second).toEqual([])
  })

  it('moves an item to the end when it is dropped on the slot after the last row', () => {
    const { reorders, second } = mountTwoLists()

    drag(second.findAll('.node-item')[0].element, second.find('.insert-zone-end').element)

    expect(reorders.second).toEqual([['b2', 'b3', 'b4', 'b1']])
  })

  it('records nothing when the last item is dropped after itself', () => {
    const { reorders, second } = mountTwoLists()

    drag(second.findAll('.node-item')[3].element, second.find('.insert-zone-end').element)

    expect(reorders.second).toEqual([])
  })

  it('records nothing when an item is dropped above the row below it, where it already is', () => {
    const { reorders, second } = mountTwoLists()
    const items = second.findAll('.node-item').map(w => w.element)

    drag(items[0], items[1])

    expect(reorders.second).toEqual([])
  })
})
