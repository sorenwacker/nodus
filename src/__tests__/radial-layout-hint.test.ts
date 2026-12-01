/**
 * The radial layout centres on one selected node. Without exactly one, it moves
 * nothing and says why, instead of doing nothing without a word
 * (PRODUCT_DESIGN.md > Layout of a selection).
 */
import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useLayout, type LayoutOverlay } from '../canvas/composables/layout/useLayout'
import type { Node } from '../types'

function node(id: string): Node {
  return { id, title: id, markdown_content: '', canvas_x: 0, canvas_y: 0, width: 200, height: 120 } as unknown as Node
}

function setup(selected: string[], overlay: LayoutOverlay | null = null) {
  const nodes = [node('hub'), node('a'), node('b')]
  const edges = [
    { id: 'e1', source_node_id: 'a', target_node_id: 'hub' },
    { id: 'e2', source_node_id: 'b', target_node_id: 'hub' },
  ]
  const updateNodePosition = vi.fn()
  const setNodePositionsInMemory = vi.fn()
  const pushUndo = vi.fn()
  const onRadialNeedsCentre = vi.fn()

  const layout = useLayout({
    store: {
      getNodes: () => nodes,
      getFilteredNodes: () => nodes,
      getFilteredEdges: () => edges,
      getSelectedNodeIds: () => selected,
      getNode: (id: string) => nodes.find(n => n.id === id),
      updateNodePosition,
      setNodePositionsInMemory,
      layoutNodes: vi.fn(async () => {}),
    },
    viewState: {
      scale: ref(1),
      offsetX: ref(0),
      offsetY: ref(0),
      canvasRect: () => ({ width: 1600, height: 900 }) as DOMRect,
    },
    pushUndo,
    getOverlay: () => overlay,
    onRadialNeedsCentre,
  })

  return { layout, updateNodePosition, setNodePositionsInMemory, pushUndo, onRadialNeedsCentre }
}

describe('radial layout without one centre node', () => {
  it('asks for a node when none is selected, and moves nothing', async () => {
    const s = setup([])

    await s.layout.autoLayout('radial')

    expect(s.onRadialNeedsCentre).toHaveBeenCalledTimes(1)
    expect(s.pushUndo).not.toHaveBeenCalled()
    expect(s.updateNodePosition).not.toHaveBeenCalled()
    expect(s.setNodePositionsInMemory).not.toHaveBeenCalled()
  })

  it('asks for one node when several are selected', async () => {
    const s = setup(['hub', 'a'])

    await s.layout.autoLayout('radial')

    expect(s.onRadialNeedsCentre).toHaveBeenCalledTimes(1)
    expect(s.pushUndo).not.toHaveBeenCalled()
  })

  it('stays quiet when one node is selected', async () => {
    const s = setup(['hub'])

    await s.layout.autoLayout('radial')

    expect(s.onRadialNeedsCentre).not.toHaveBeenCalled()
    expect(s.pushUndo).toHaveBeenCalled()
  })

  it('stays quiet in neighbourhood mode, where the focus node is the centre', async () => {
    const overlay: LayoutOverlay = { nodeIds: new Set(['hub', 'a', 'b']), centerId: 'hub', apply: vi.fn() }
    const s = setup([], overlay)

    await s.layout.autoLayout('radial')

    expect(s.onRadialNeedsCentre).not.toHaveBeenCalled()
    expect(overlay.apply).toHaveBeenCalled()
  })

  it('is told by the canvas, which shows the hint as a toast', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')
    expect(canvas).toMatch(/onRadialNeedsCentre:\s*\(\)\s*=>\s*showToast\?\.\(t\('canvas\.radialNeedsCentre'\),\s*'info'\)/)
  })
})
