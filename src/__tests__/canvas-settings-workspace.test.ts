/**
 * The canvas reads its per-workspace edge settings again when the workspace
 * changes (PRODUCT_DESIGN.md > Edge layers per workspace).
 *
 * The canvas is not recreated on a switch, and it read these settings once,
 * for the workspace open when it was created: every other workspace showed
 * that workspace's values, and colouring edges by source card was saved
 * under that workspace.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { canvasStorage } from '../lib/storage'
import { useCanvasSettings } from '../canvas/composables/util/useCanvasSettings'

function mountWith(workspace: { value: string | null }) {
  let settings!: ReturnType<typeof useCanvasSettings>
  mount(defineComponent({
    setup() {
      settings = useCanvasSettings(() => workspace.value)
      return () => h('div')
    },
  }))
  return settings
}

describe('canvas edge settings', () => {
  beforeEach(() => localStorage.clear())

  it('follows the open workspace', async () => {
    canvasStorage.setColorEdgesBySource(true, 'wa')
    canvasStorage.setEdgeHideThreshold(40, 'wb')
    canvasStorage.setHideWikilinkEdges(true, 'wb')
    const workspace = ref<string | null>('wa')
    const settings = mountWith(workspace)
    expect(settings.colorEdgesBySource.value).toBe(true)

    workspace.value = 'wb'
    await nextTick()

    expect(settings.colorEdgesBySource.value).toBe(false)
    expect(settings.edgeHideThreshold.value).toBe(40)
    expect(settings.hideWikilinkEdges.value).toBe(true)
  })

  it('saves colouring by source card under the open workspace', async () => {
    const workspace = ref<string | null>('wa')
    const settings = mountWith(workspace)
    workspace.value = 'wb'
    await nextTick()

    settings.toggleColorEdgesBySource()

    expect(canvasStorage.getColorEdgesBySource('wb')).toBe(true)
    expect(canvasStorage.getColorEdgesBySource('wa')).toBe(false)
  })
})
