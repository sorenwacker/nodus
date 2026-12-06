/**
 * Which edge layers are drawn is remembered per workspace
 * (PRODUCT_DESIGN.md > Edge layers per workspace).
 *
 * The manual, storyline and wikilink toggles lived in memory only, so they
 * reset on every launch and applied to every workspace alike; the tag layer
 * was saved once for all workspaces, and only by the Settings checkbox.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => []) }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))

async function open(workspaceId: string) {
  const { useWorkspaceStore } = await import('../stores/workspaces')
  const { useNodesStore } = await import('../stores/nodes')
  setActivePinia(createPinia())
  const workspaces = useWorkspaceStore()
  workspaces.currentWorkspaceId = workspaceId
  const store = useNodesStore()
  await nextTick()
  return { store, workspaces }
}

describe('edge layers', () => {
  beforeEach(() => localStorage.clear())

  it('are remembered for each workspace', async () => {
    const { store, workspaces } = await open('A')
    store.showWikilinkEdges = false
    store.showTagEdges = true
    await nextTick()

    workspaces.currentWorkspaceId = 'B'
    await nextTick()
    expect(store.showWikilinkEdges).toBe(true)

    workspaces.currentWorkspaceId = 'A'
    await nextTick()
    expect(store.showWikilinkEdges).toBe(false)
    expect(store.showTagEdges).toBe(true)
  })

  it('hold across a restart', async () => {
    const first = await open('A')
    first.store.showManualEdges = false
    first.store.showStorylineEdges = false
    await nextTick()

    const { store } = await open('A')
    expect(store.showManualEdges).toBe(false)
    expect(store.showStorylineEdges).toBe(false)
    expect(store.showWikilinkEdges).toBe(true)
  })

  it('start, in a workspace with none saved, with the tag layer as the earlier global setting had it', async () => {
    localStorage.setItem('nodus_show_tag_nodes', 'true')
    const { store } = await open('fresh')
    expect(store.showTagEdges).toBe(true)
    expect(store.showManualEdges).toBe(true)
  })
})

describe('the Settings tag checkbox', () => {
  it('switches the open workspace tag layer, the same value the canvas toggle switches', () => {
    const panel = readFileSync(resolve(__dirname, '../components/settings/CanvasSettingsPanel.vue'), 'utf8')
    expect(panel).toMatch(/v-model="store\.showTagEdges"/)
    expect(panel).not.toContain('nodus-tag-nodes-change')
  })
})
