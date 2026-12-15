/**
 * Resizing several selected cards saves the new size of every one of them.
 *
 * During the drag the other selected cards took the new size in the store
 * itself, as a live preview. At the end the store's size update found each of
 * them already at that size, skipped the write as a change of nothing, and
 * after a restart every card but the dragged one was back at its old size.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useNodesStore } from '../stores/nodes'
import { useNodeResizing } from '../canvas/composables/nodes/useNodeResizing'
import type { Node } from '../types'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  invoke: invokeMock,
  isTauri: () => true,
}))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn().mockResolvedValue(() => {}) }))

function card(id: string, x: number): Node {
  return { id, title: id, node_type: 'note', canvas_x: x, canvas_y: 0, width: 200, height: 120 } as Node
}

function pointer(clientX: number, clientY: number): PointerEvent {
  return { clientX, clientY, stopPropagation() {}, preventDefault() {} } as unknown as PointerEvent
}

describe('resizing several selected cards', () => {
  beforeEach(() => {
    invokeMock.mockReset().mockResolvedValue(undefined)
    setActivePinia(createPinia())
  })

  it('saves the new size of each selected card', async () => {
    const store = useNodesStore()
    store.nodes = [card('a', 0), card('b', 400)]
    store.selectedNodeIds = ['a', 'b']
    const resizing = useNodeResizing({
      store,
      scale: ref(1),
      gridLockEnabled: ref(false),
      snapToGrid: v => v,
      neighborhoodMode: ref(false),
      focusNodeId: ref(null),
      layoutNeighborhood: () => {},
      pushOverlappingNodesAway: () => {},
      setLastDragEndTime: () => {},
    })

    resizing.onResizePointerDown(pointer(0, 0), 'a', 'se')
    resizing.onResizeMove(pointer(100, 50))
    resizing.stopResize()
    await Promise.resolve()

    const saved = invokeMock.mock.calls
      .filter(([command]) => command === 'update_node_size')
      .map(([, args]) => args)
    expect(saved).toEqual(
      expect.arrayContaining([
        { id: 'a', width: 300, height: 170 },
        { id: 'b', width: 300, height: 170 },
      ]),
    )
  })
})
