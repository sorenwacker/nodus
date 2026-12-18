/**
 * The canvas hands its composables store arrays as getters, never as the
 * array the store held at setup (PRODUCT_DESIGN.md > Reads that stay live).
 *
 * Entity linking received `store.filteredNodes` by value, so a node created,
 * imported or loaded after the canvas was set up got no entity badges and a
 * deleted one kept its entry. Storylines received the selection and the
 * workspace list the same way. The store replaces these arrays rather than
 * changing them, so a copy is frozen at the moment it was taken.
 */
import { describe, it, expect } from 'vitest'
import { ref, computed } from 'vue'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { useCanvasEntityLinking } from '../canvas/composables/nodes/useCanvasEntityLinking'
import type { Node } from '../types'

const note = (id: string) => ({ id, title: id, node_type: 'note' }) as Node
const person = { id: 'p', title: 'Ada', node_type: 'person' } as Node

describe('entity badges on the canvas', () => {
  it('follow the nodes the store has now', () => {
    const nodes = ref<Node[]>([note('a')])
    const filtered = computed(() => [...nodes.value])
    const linking = useCanvasEntityLinking({
      store: {
        get filteredNodes() { return filtered.value },
        getLinkedEntities: () => [person],
        selectNode: () => {},
        createEntityNode: async () => person,
        linkToEntity: async () => undefined,
        getNode: () => undefined,
      },
      contextMenu: { affectedNodeIds: computed(() => []), close: () => {} },
    })
    expect(linking.getLinkedEntities('b')).toEqual([])

    nodes.value = [note('a'), note('b')]

    expect(linking.getLinkedEntities('b')).toEqual([person])
  })
})

describe('the canvas wiring', () => {
  it('passes no store array by value', () => {
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')
    const byValue = canvas.match(
      /^\s+[a-zA-Z]+: store\.(filteredNodes|selectedNodeIds|workspaces|nodes|edges|filteredEdges|graphEdges|frames|storylines),?\s*$/gm
    )
    expect(byValue ?? []).toEqual([])
  })
})
