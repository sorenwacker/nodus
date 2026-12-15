/**
 * A request to the node agent belongs to the node it was sent from
 * (PRODUCT_DESIGN.md > Saving edits when the open node changes).
 *
 * The panel's agent callbacks read the open node when the agent finished, not
 * when the request was sent. Opening another node while the agent worked wrote
 * the text generated from node A over node B, and renamed B.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import type { NodeAgentContext } from '../canvas/composables/agent/useNodeAgent'

let finishRun: () => Promise<void> = async () => {}

vi.mock('../canvas/composables/agent/useNodeAgent', () => ({
  useNodeAgent: () => ({
    run: (_prompt: string, ctx: NodeAgentContext) =>
      new Promise<void>(resolve => {
        finishRun = async () => {
          await ctx.updateContent('Generated from Alpha')
          await ctx.updateTitle('Alpha, revised')
          resolve()
        }
      }),
    stop: vi.fn(),
  }),
}))

import CanvasPreviewPanel from '../canvas/components/CanvasPreviewPanel.vue'

const NODE_A = { nodeId: 'a', title: 'Alpha', content: '', rawContent: 'Alpha body' }
const NODE_B = { nodeId: 'b', title: 'Beta', content: '', rawContent: 'Beta body' }

let wrapper: VueWrapper

function emittedFor(event: string, nodeId: string): string[] {
  return (wrapper.emitted(event) ?? [])
    .filter(args => args[0] === nodeId)
    .map(args => args[1] as string)
}

async function askAgentOnA() {
  const input = wrapper.find('.preview-ai-input')
  await input.setValue('Rewrite this')
  await input.trigger('keydown', { key: 'Enter' })
}

describe('a node agent request sent from one node', () => {
  beforeEach(() => {
    localStorage.clear()
    const pinia = createPinia()
    setActivePinia(pinia)
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    wrapper = mount(CanvasPreviewPanel, {
      props: { visible: true, ...NODE_A },
      global: {
        plugins: [i18n, pinia],
        stubs: { NodePicker: true, MarkdownContent: true },
      },
    })
  })

  it('writes its result to that node after another node was opened', async () => {
    await askAgentOnA()
    await wrapper.setProps(NODE_B)

    await finishRun()

    expect(emittedFor('contentUpdated', 'a')).toEqual(['Generated from Alpha'])
    expect(emittedFor('saveTitle', 'a')).toEqual(['Alpha, revised'])
    expect(emittedFor('contentUpdated', 'b')).toEqual([])
    expect(emittedFor('saveTitle', 'b')).toEqual([])
  })

  it('leaves the editor of the node opened since then untouched', async () => {
    await askAgentOnA()
    await wrapper.setProps(NODE_B)
    await wrapper.find('h3').trigger('dblclick')

    await finishRun()
    await wrapper.find('.preview-title-input').trigger('keydown', { key: 'Enter' })

    expect(emittedFor('save', 'b')).toEqual([])
  })
})
