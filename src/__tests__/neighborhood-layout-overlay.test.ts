/**
 * While neighbourhood mode is open, the layout controls act on the subgraph on
 * screen rather than the whole canvas, and the result is an overlay: no position
 * is written to the store and no undo entry is pushed, because an overlay
 * position was never stored (PRODUCT_DESIGN.md > Neighborhood Mode).
 */
import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useLayout, type LayoutOverlay } from '../canvas/composables/layout/useLayout'
import type { Node } from '../types'

function node(id: string, x = 0, y = 0): Node {
  return {
    id,
    title: id,
    markdown_content: '',
    canvas_x: x,
    canvas_y: y,
    width: 200,
    height: 120,
  } as unknown as Node
}

type TestEdge = { id: string; source_node_id: string; target_node_id: string }

const SMALL_GRAPH = {
  nodes: [node('hub'), node('a'), node('b'), node('outside', 9999, 9999)],
  edges: [
    { id: 'e1', source_node_id: 'a', target_node_id: 'hub' },
    { id: 'e2', source_node_id: 'b', target_node_id: 'hub' },
  ],
}

/** A star of `size` leaves around one hub, more than a run animates */
function largeGraph(size: number) {
  const leaves = Array.from({ length: size }, (_, i) => node(`n${i}`, i, i))
  return {
    nodes: [node('hub'), ...leaves],
    edges: leaves.map(l => ({ id: `e-${l.id}`, source_node_id: l.id, target_node_id: 'hub' })),
  }
}

function setup(
  overlay: LayoutOverlay | null,
  { nodes, edges }: { nodes: Node[]; edges: TestEdge[] } = SMALL_GRAPH,
) {
  const updateNodePosition = vi.fn()
  const pushUndo = vi.fn()

  const layout = useLayout({
    store: {
      getNodes: () => nodes,
      getFilteredNodes: () => nodes,
      getFilteredEdges: () => edges,
      getSelectedNodeIds: () => [],
      getNode: (id: string) => nodes.find(n => n.id === id),
      updateNodePosition,
      setNodePositionsInMemory: vi.fn(),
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
  })

  return { layout, updateNodePosition, pushUndo }
}

describe('layout while an overlay is open', () => {
  it('hands positions to the overlay instead of the store', async () => {
    const applied: Map<string, { x: number; y: number }>[] = []
    const overlay: LayoutOverlay = {
      nodeIds: new Set(['hub', 'a', 'b']),
      centerId: 'hub',
      apply: p => {
        applied.push(p)
      },
    }
    const { layout, updateNodePosition, pushUndo } = setup(overlay)

    await layout.autoLayout('grid')

    expect(applied.length).toBe(1)
    expect(updateNodePosition).not.toHaveBeenCalled()
    expect(pushUndo).not.toHaveBeenCalled()
  })

  it('lays out only the nodes the overlay names', async () => {
    const applied: Map<string, { x: number; y: number }>[] = []
    const overlay: LayoutOverlay = {
      nodeIds: new Set(['hub', 'a', 'b']),
      centerId: 'hub',
      apply: p => {
        applied.push(p)
      },
    }
    const { layout } = setup(overlay)

    await layout.autoLayout('grid')

    expect([...applied[0].keys()]).not.toContain('outside')
  })

  it.each(['grid', 'horizontal', 'vertical', 'force', 'hierarchical', 'radial'] as const)(
    'arranges every node of the overlay with the %s layout',
    async layoutType => {
      // The controls act on the subgraph on screen. A run that places the
      // focus node alone leaves the mode's own arrangement untouched, which
      // reads as the control doing nothing
      // (PRODUCT_DESIGN.md > Neighborhood Mode).
      const applied: Map<string, { x: number; y: number }>[] = []
      const overlay: LayoutOverlay = {
        nodeIds: new Set(['hub', 'a', 'b']),
        centerId: 'hub',
        apply: p => {
          applied.push(p)
        },
      }
      const { layout } = setup(overlay)

      await layout.autoLayout(layoutType)

      expect(applied.length).toBeGreaterThan(0)
      const placed = new Set(applied.flatMap(p => [...p.keys()]))
      expect([...placed].sort()).toEqual(['a', 'b', 'hub'])
    }
  )

  it.each(['grid', 'hierarchical'] as const)(
    'hands a %s run over more nodes than it animates to the overlay, not the store',
    async layoutType => {
      // Above 500 nodes a run writes in batches instead of animating. That
      // path wrote to the store, so a large neighbourhood moved and saved the
      // stored positions of its nodes, with no undo entry, and left the
      // overlay as it was
      const graph = largeGraph(600)
      const placed = new Set<string>()
      const overlay: LayoutOverlay = {
        nodeIds: new Set(graph.nodes.map(n => n.id)),
        centerId: 'hub',
        apply: p => {
          for (const id of p.keys()) placed.add(id)
        },
      }
      const { layout, updateNodePosition } = setup(overlay, graph)

      await layout.autoLayout(layoutType)

      expect(updateNodePosition).not.toHaveBeenCalled()
      expect(placed.size).toBe(graph.nodes.length)
    },
  )

  it('writes to the store when no overlay is open', async () => {
    const { layout, pushUndo } = setup(null)
    await layout.autoLayout('grid')
    expect(pushUndo).toHaveBeenCalled()
  })
})
