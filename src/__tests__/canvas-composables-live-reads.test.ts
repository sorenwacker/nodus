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
  // A property set to a store array, on its own line or inside a one-line
  // call: `key: store.nodes` followed by a comma, a brace or the line's end.
  // A getter (`return store.nodes`) or a call (`store.nodes.map(`) is fine
  const BY_VALUE = /\b[a-zA-Z]+: store\.(filteredNodes|selectedNodeIds|workspaces|nodes|edges|filteredEdges|graphEdges|frames|storylines)\s*(?=[,}]|$)/gm

  it('passes no store array by value', () => {
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')
    expect(canvas.match(BY_VALUE) ?? []).toEqual([])
  })

  it('recognises a by-value pass on its own line and inside a one-line call', () => {
    const own = '  useX({\n    filteredNodes: store.filteredNodes,\n  })'
    const inline = 'useX({ scale, workspaces: store.workspaces, getNode })'
    const last = 'useX({ nodes: store.nodes })'
    const fine = 'useX({ get nodes() { return store.nodes }, n: store.nodes.length, sel: computed(() => store.selectedNodeIds) })'
    expect(own.match(BY_VALUE)).toHaveLength(1)
    expect(inline.match(BY_VALUE)).toHaveLength(1)
    expect(last.match(BY_VALUE)).toHaveLength(1)
    expect(fine.match(BY_VALUE)).toBeNull()
  })
})
