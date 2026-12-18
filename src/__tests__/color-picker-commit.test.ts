/**
 * Choosing a custom colour is one change and one undo step
 * (PRODUCT_DESIGN.md > Recording an undo step).
 *
 * The picker reported every intermediate colour while the user dragged
 * inside it, and each report wrote the colour of every selected card and
 * recorded an undo step: one choice left dozens of steps and writes.
 */
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CanvasColorBar from '../canvas/components/CanvasColorBar.vue'

describe('the custom colour picker', () => {
  it('applies the colour once, when the picker closes on it', async () => {
    const i18n = createI18n({ legacy: false, locale: 'en', missingWarn: false, fallbackWarn: false })
    const bar = mount(CanvasColorBar, {
      props: { colors: [], colorsInUse: [], selectedNodeIds: ['a'], isCollapsed: false, getNodeColor: () => null },
      global: { plugins: [i18n] },
    })
    const picker = bar.find('input[type="color"]')

    // Dragging inside the picker: one input event per colour passed
    const element = picker.element as HTMLInputElement
    for (const color of ['#110000', '#220000', '#330000']) {
      element.value = color
      await picker.trigger('input')
    }
    expect(bar.emitted('update-node-color')).toBeUndefined()

    await picker.trigger('change')
    expect(bar.emitted('update-node-color')).toEqual([['#330000']])
  })
})
