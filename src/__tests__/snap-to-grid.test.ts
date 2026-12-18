/**
 * Snap to grid and the grid size are one setting per workspace, read by
 * everything that places a card (PRODUCT_DESIGN.md > Snapping to the grid).
 *
 * Settings > Canvas stored both and nothing read them: the canvas snapped to a
 * hard-coded 20 px, and the toolbar toggle lived in memory, off after every
 * restart.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { canvasStorage } from '../lib/storage'
import { useCanvasSettings } from '../canvas/composables/util/useCanvasSettings'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => []) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))

function mountWith(workspace: { value: string | null }) {
  let settings!: ReturnType<typeof useCanvasSettings>
  mount(
    defineComponent({
      setup() {
        settings = useCanvasSettings(() => workspace.value)
        return () => h('div')
      },
    })
  )
  return settings
}

beforeEach(() => localStorage.clear())

describe('the stored grid setting', () => {
  it('is off until turned on, whatever the earlier key holds', () => {
    // Written as on by every save of any canvas setting, never chosen
    localStorage.setItem('nodus_canvas_grid_snap', 'true')
    expect(canvasStorage.getSnapToGrid()).toBe(false)
    canvasStorage.setSnapToGrid(true, 'wa')
    expect(canvasStorage.getSnapToGrid('wa')).toBe(true)
    expect(canvasStorage.getSnapToGrid('wb')).toBe(false)
  })

  it('reads a grid size from 5 to 100 px, and 20 otherwise', () => {
    expect(canvasStorage.getGridSize()).toBe(20)
    for (const [stored, read] of [['50', 50], ['5', 5], ['100', 100], ['0', 20], ['500', 20], ['abc', 20]] as const) {
      localStorage.setItem('nodus_canvas_grid_size', stored)
      expect(canvasStorage.getGridSize(), stored).toBe(read)
    }
  })
})

describe('snapping on the canvas', () => {
  it('uses the stored setting and grid size of the open workspace', async () => {
    canvasStorage.setSnapToGrid(true, 'wa')
    canvasStorage.setGridSize(50, 'wa')
    const workspace = ref<string | null>('wa')
    const settings = mountWith(workspace)

    expect(settings.gridLockEnabled.value).toBe(true)
    expect(settings.snapToGrid(80)).toBe(100)

    workspace.value = 'wb'
    await nextTick()
    expect(settings.gridLockEnabled.value).toBe(false)
    expect(settings.snapToGrid(80)).toBe(80)
  })

  it('keeps the toolbar toggle for the open workspace', () => {
    const settings = mountWith(ref('wa'))
    settings.toggleGridLock()
    expect(canvasStorage.getSnapToGrid('wa')).toBe(true)
    expect(settings.snapToGrid(29)).toBe(20)
    settings.toggleGridLock()
    expect(canvasStorage.getSnapToGrid('wa')).toBe(false)
  })

  it('follows a change made in Settings while the canvas is open', async () => {
    const settings = mountWith(ref('wa'))
    canvasStorage.setSnapToGrid(true, 'wa')
    canvasStorage.setGridSize(25, 'wa')
    window.dispatchEvent(new CustomEvent('nodus-grid-change'))
    await nextTick()

    expect(settings.gridLockEnabled.value).toBe(true)
    expect(settings.snapToGrid(40)).toBe(50)
  })
})

describe('the Settings > Canvas controls', () => {
  it('store the choice for the open workspace and tell the canvas', async () => {
    const { createPinia, setActivePinia } = await import('pinia')
    const { createI18n } = await import('vue-i18n')
    const en = (await import('../i18n/locales/en.json')).default
    setActivePinia(createPinia())
    const { useWorkspaceStore } = await import('../stores/workspaces')
    useWorkspaceStore().currentWorkspaceId = 'wa'
    const CanvasSettingsPanel = (await import('../components/settings/CanvasSettingsPanel.vue')).default
    const heard = vi.fn()
    window.addEventListener('nodus-grid-change', heard)

    const panel = mount(CanvasSettingsPanel, {
      global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { en } })] },
    })
    const snap = panel.find('input[type="checkbox"]')
    expect((snap.element as HTMLInputElement).checked).toBe(false)
    await snap.setValue(true)
    await panel.find('input[type="number"]').setValue(40)
    await nextTick()

    expect(canvasStorage.getSnapToGrid('wa')).toBe(true)
    expect(canvasStorage.getGridSize('wa')).toBe(40)
    expect(heard).toHaveBeenCalled()
    window.removeEventListener('nodus-grid-change', heard)
  })
})

describe('the canvas controls', () => {
  it('toggle snapping through the setting, not a copy of it', () => {
    const source = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')
    expect(source).toMatch(/@toggle-grid-lock="toggleGridLock"/)
  })
})
