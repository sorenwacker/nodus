/**
 * Cards mount a few per frame during a gesture, through one chain of frames
 * (PRODUCT_DESIGN.md > Staging what the viewport mounts).
 *
 * Every change of the visible set during a gesture started another chain
 * without cancelling the one pending, so several ran at once, each admitting
 * a frame's budget, and the burst staging spreads came back. A pending frame
 * also outlived the canvas.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { ref, computed, nextTick, effectScope } from 'vue'
import type { Node, Edge } from '../types'
import { MOUNT_BUDGET_PER_FRAME } from '../canvas/utils/stagedMounting'

let pending = new Map<number, FrameRequestCallback>()
let nextHandle = 1

beforeEach(() => {
  setActivePinia(createPinia())
  pending = new Map()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    pending.set(nextHandle, cb)
    return nextHandle++
  })
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => pending.delete(handle))
})
afterEach(() => vi.unstubAllGlobals())

function runFrame() {
  const due = [...pending.values()]
  pending.clear()
  for (const cb of due) cb(0)
}

async function setup() {
  const { useGraphMetrics } = await import('../canvas/composables/rendering/useGraphMetrics')
  const nodes = Array.from({ length: 200 }, (_, i) => ({ id: `n${i}` }) as Node)
  const visible = ref(nodes.slice(0, 100))
  const scope = effectScope()
  const metrics = scope.run(() => useGraphMetrics({
    displayNodes: computed(() => nodes),
    visibleNodes: computed(() => visible.value),
    filteredNodes: computed(() => nodes),
    filteredEdges: computed(() => [] as Edge[]),
    neighborhoodMode: ref(false),
    scale: ref(1),
    workspaceId: computed(() => null),
    gestureActive: ref(true),
  }))!
  return { metrics, visible, nodes, scope }
}

describe('staging the cards a gesture brings into view', () => {
  it('runs one chain of frames however often the visible set changes', async () => {
    const { metrics, visible, nodes } = await setup()

    // A pan: the visible set changes on several frames in a row
    for (let shift = 1; shift <= 4; shift++) {
      visible.value = nodes.slice(shift, 100 + shift)
      await nextTick()
    }
    expect(pending.size).toBe(1)

    const before = metrics.lodCardNodes.value.length
    runFrame()
    await nextTick()
    expect(metrics.lodCardNodes.value.length - before).toBeLessThanOrEqual(MOUNT_BUDGET_PER_FRAME)
  })

  it('cancels its pending frame when the canvas goes away', async () => {
    const { scope } = await setup()
    expect(pending.size).toBe(1)

    scope.stop()

    expect(pending.size).toBe(0)
  })
})
