/**
 * Deleting a selection is one undo step that brings back every edge
 * (PRODUCT_DESIGN.md > Recording an undo step).
 *
 * The snapshot took its edges from the canvas's filtered list, so an edge in
 * a hidden layer was not restored by undo, and each deleted node was its own
 * step, recorded before the backend was asked.
 */
import { describe, it, expect, vi } from 'vitest'
import { computed } from 'vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useSelectionActions } from '../canvas/composables/selection/useSelectionActions'
import type { Node, Edge } from '../types'

const nodes = ['a', 'b', 'c'].map(id => ({ id, title: id })) as unknown as Node[]
const shown = { id: 'shown', source_node_id: 'a', target_node_id: 'b' } as Edge
const hidden = { id: 'hidden', source_node_id: 'b', target_node_id: 'c', link_type: 'wikilink' } as Edge

function deleteWith(deleteNodes: (ids: string[]) => Promise<string[]>) {
  const pushDeletionUndo = vi.fn()
  const actions = useSelectionActions({
    store: {
      getNode: (id: string) => nodes.find(n => n.id === id),
      selectedNodeIds: [],
      // The wikilink layer is hidden: the canvas draws only the manual edge
      filteredEdges: [shown],
      graphEdges: [shown, hidden],
      deleteNodes,
    } as never,
    displayNodes: computed(() => nodes),
    pushDeletionUndo,
  })
  return { actions, pushDeletionUndo }
}

describe('deleting a selection', () => {
  it('records one step with every edge of the deleted nodes, hidden layers included', async () => {
    const { actions, pushDeletionUndo } = deleteWith(async ids => ids)

    await actions.deleteSelectedNodes(['a', 'b'])

    expect(pushDeletionUndo).toHaveBeenCalledTimes(1)
    const [deleted, edges] = pushDeletionUndo.mock.calls[0]
    expect(deleted.map((n: Node) => n.id)).toEqual(['a', 'b'])
    expect(edges.map((e: Edge) => e.id).sort()).toEqual(['hidden', 'shown'])
  })

  it('records only the nodes the backend deleted, and nothing for a refusal', async () => {
    const partial = deleteWith(async () => ['a'])
    await partial.actions.deleteSelectedNodes(['a', 'b'])
    expect(partial.pushDeletionUndo.mock.calls[0][0].map((n: Node) => n.id)).toEqual(['a'])

    const refused = deleteWith(async () => { throw new Error('refused') })
    await expect(refused.actions.deleteSelectedNodes(['a'])).rejects.toThrow('refused')
    expect(refused.pushDeletionUndo).not.toHaveBeenCalled()
  })

  it('is recorded by the Delete key with every edge too', () => {
    const app = readFileSync(resolve(process.cwd(), 'src/App.vue'), 'utf8')
    const service = app.slice(app.indexOf('new NodeService({'), app.indexOf('})', app.indexOf('new NodeService({')))
    expect(service).toContain('getEdges: () => store.graphEdges')
  })
})
