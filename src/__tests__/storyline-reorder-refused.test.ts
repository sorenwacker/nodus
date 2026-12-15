/**
 * A storyline reorder the backend refused leaves the storyline as stored
 * (PRODUCT_DESIGN.md > A write the backend refused).
 *
 * The store kept the order it showed whatever the backend answered, so a
 * refused reorder looked applied, its chain edges were rebuilt in that order,
 * and the next load brought the stored order back.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useStorylinesStore } from '../stores/storylines'

const { invokeMock, tauri } = vi.hoisted(() => ({ invokeMock: vi.fn(), tauri: { present: true } }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: invokeMock,
  isTauri: () => tauri.present,
}))

describe('a storyline reorder the backend refused', () => {
  let createEdge: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setActivePinia(createPinia())
    createEdge = vi.fn().mockResolvedValue(undefined)
    invokeMock.mockReset().mockImplementation(async (command: string) => {
      if (command === 'reorder_storyline_nodes') throw new Error('UNIQUE constraint failed')
    })
    const store = useStorylinesStore()
    store.setDependencies({
      getCurrentWorkspaceId: () => null,
      getEdges: () => [],
      getNodes: () => [],
      createEdge: createEdge as never,
      deleteEdge: vi.fn().mockResolvedValue(undefined) as never,
    })
    store.storylines = [{ id: 's1', title: 'Argument', created_at: 0, updated_at: 0 }] as never
    store.storylineNodes = new Map([['s1', ['a', 'b', 'c']]])
  })

  it('keeps the stored order in the desktop app', async () => {
    tauri.present = true
    const store = useStorylinesStore()

    await store.reorderStorylineNodes('s1', ['c', 'b', 'a'])

    expect(store.storylineNodes.get('s1')).toEqual(['a', 'b', 'c'])
    expect(createEdge).not.toHaveBeenCalled()
  })

  it('keeps the new order in the browser build, which has no backend', async () => {
    tauri.present = false
    const store = useStorylinesStore()

    await store.reorderStorylineNodes('s1', ['c', 'b', 'a'])

    expect(store.storylineNodes.get('s1')).toEqual(['c', 'b', 'a'])
  })
})
