/**
 * The reader tracks the section being read with one tracker, which numbers
 * sections the way everything else in the reader does: by position in the
 * storyline, comments included (PRODUCT_DESIGN.md > The section being read).
 *
 * A second tracker on the scroll event counted only the text sections, so
 * with a comment in the storyline it overwrote the observer's index with one
 * shifted by the comments above it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import StorylineReader from '../components/StorylineReader.vue'
import { useNodesStore } from '../stores/nodes'
import { createCommentContent } from '../composables/useCommentMeta'
import type { Node } from '../types'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn().mockResolvedValue([]) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn().mockResolvedValue(() => {}) }))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

type ObserverCallback = (entries: Partial<IntersectionObserverEntry>[]) => void
let observerCallback: ObserverCallback | null = null

class FakeIntersectionObserver {
  constructor(callback: ObserverCallback) {
    observerCallback = callback
  }
  observe() {}
  disconnect() {}
}

function node(id: string, content: string): Node {
  return { id, title: id, node_type: 'note', markdown_content: content } as unknown as Node
}

let wrapper: VueWrapper | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  observerCallback = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the section being read', () => {
  it('stays the observed section when the reader scrolls past a comment', async () => {
    const store = useNodesStore()
    const storyline = [
      node('first', 'First passage.'),
      node('remark', createCommentContent('Check this.', 'note')),
      node('second', 'Second passage.'),
    ]
    vi.spyOn(store, 'getStorylineNodes').mockResolvedValue(storyline)

    wrapper = mount(StorylineReader, {
      props: { storylineId: 's1' },
      attachTo: document.body,
      global: {
        plugins: [i18n],
        provide: { storylineService: {} },
        stubs: {
          StorylineNodeList: true,
          StorylineReaderHeader: true,
          StorylineEntitySidebar: true,
          StorylineReferencesSidebar: true,
          StorylineReaderFooter: true,
          Icon: true,
        },
      },
    })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(200)
    expect(observerCallback).not.toBeNull()

    // The second passage sits at the top of the pane, where both trackers look
    const scroller = wrapper.find('.reader-scroll').element
    for (const section of scroller.querySelectorAll('[data-node-index]')) {
      const index = Number(section.getAttribute('data-node-index'))
      section.getBoundingClientRect = () => ({ top: index === 2 ? 100 : index === 1 ? -200 : -600 }) as DOMRect
    }
    const second = scroller.querySelector('[data-node-index="2"]')!
    observerCallback!([{ target: second, isIntersecting: true }])
    await flushPromises()

    scroller.dispatchEvent(new Event('scroll'))
    await flushPromises()

    const toc = wrapper.findComponent({ name: 'StorylineNodeList' })
    expect(toc.props('activeIndex')).toBe(2)
  })
})
