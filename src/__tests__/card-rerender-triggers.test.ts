/**
 * A card renders again whenever what it shows would change
 * (PRODUCT_DESIGN.md > Rendering node content).
 *
 * The only trigger was the number of cards plus the total length of their
 * text. An edit that kept the length - "cat" to "bat", or an agent rewrite of
 * equal length - left the old text on the card, and a resize or a change of
 * font scale, which change how much of a long note fits, did nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, effectScope, nextTick } from 'vue'
import { useContentRenderer } from '../canvas/composables/rendering/useContentRenderer'
import type { Node } from '../types'

const LONG = Array.from({ length: 80 }, (_, i) => `Line ${i} of a long note.`).join('\n\n')

function setup(node: Partial<Node>) {
  const nodes = ref<Node[]>([{ id: 'a', title: 'A', width: 200, height: 120, ...node } as Node])
  const fontScale = ref(1)
  const scope = effectScope()
  const renderer = scope.run(() => {
    const r = useContentRenderer({ getFilteredNodes: () => nodes.value, getFontScale: () => fontScale.value })
    r.setupWatchers()
    return r
  })!
  return { nodes, fontScale, renderer, scope }
}

async function settle() {
  await nextTick()
  vi.advanceTimersByTime(100)
  await nextTick()
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('a card renders again', () => {
  it('after an edit that keeps the length of its text', async () => {
    const { nodes, renderer } = setup({ markdown_content: 'cat' })
    await settle()
    expect(renderer.nodeRenderedContent.value.a).toContain('cat')

    nodes.value = [{ ...nodes.value[0], markdown_content: 'bat' }]
    await settle()

    expect(renderer.nodeRenderedContent.value.a).toContain('bat')
  })

  it('after a resize, to fill the space it gained', async () => {
    const { nodes, renderer } = setup({ markdown_content: LONG })
    await settle()
    const small = renderer.nodeRenderedContent.value.a

    nodes.value = [{ ...nodes.value[0], width: 600, height: 900 }]
    await settle()

    expect(renderer.nodeRenderedContent.value.a.length).toBeGreaterThan(small.length)
  })

  it('after a change of font scale', async () => {
    const { fontScale, renderer } = setup({ markdown_content: LONG, width: 600, height: 900 })
    await settle()
    const normal = renderer.nodeRenderedContent.value.a

    fontScale.value = 2
    await settle()

    expect(renderer.nodeRenderedContent.value.a.length).toBeLessThan(normal.length)
  })
})
