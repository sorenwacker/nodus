/**
 * Collapsing a tag on the canvas: remembered per workspace, undone by
 * selecting a hidden note, drawn by every drawing path, and never editable
 * through a stand-in edge (PRODUCT_DESIGN.md > Collapsing a tag).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref, nextTick } from 'vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useCollapsedTags, useDrawnStore } from '../canvas/composables/layout/useCollapsedTags'
import { useEdgeManipulation } from '../canvas/composables/edges/useEdgeManipulation'
import type { Edge, Node } from '../types'

const node = (id: string, node_type = 'note'): Node => ({ id, title: id, node_type }) as Node
const tagged = (source: string, target: string): Edge =>
  ({ id: `${source}>${target}`, source_node_id: source, target_node_id: target, link_type: 'tagged', label: null }) as Edge

function setup(workspace = 'ws1') {
  const nodes = [node('#t', 'tag'), node('a'), node('b')]
  const edges = [tagged('a', '#t'), tagged('b', '#t')]
  const workspaceId = ref<string | null>(workspace)
  const selected = ref<string[]>([])
  const collapsedTags = useCollapsedTags({
    getWorkspaceId: () => workspaceId.value,
    getDrawnNodes: () => nodes,
    getDrawnEdges: () => edges,
    getGraphNodes: () => nodes,
    getGraphEdges: () => edges,
    getSelectedNodeIds: () => selected.value,
  })
  return { collapsedTags, workspaceId, selected }
}

describe('collapsing a tag on the canvas', () => {
  beforeEach(() => localStorage.clear())

  it('hides its notes until it is expanded', () => {
    const { collapsedTags } = setup()
    collapsedTags.toggle('#t')
    expect(collapsedTags.isCollapsed('#t')).toBe(true)
    expect(collapsedTags.view.value.nodes.map(n => n.id)).toEqual(['#t'])
    collapsedTags.toggle('#t')
    expect(collapsedTags.view.value.nodes.map(n => n.id)).toEqual(['#t', 'a', 'b'])
  })

  it('is remembered for the workspace across a restart', () => {
    setup('ws1').collapsedTags.toggle('#t')
    expect(setup('ws1').collapsedTags.isCollapsed('#t')).toBe(true)
    expect(setup('ws2').collapsedTags.isCollapsed('#t')).toBe(false)
  })

  it('follows the workspace that is open', async () => {
    const { collapsedTags, workspaceId } = setup('ws1')
    collapsedTags.toggle('#t')
    workspaceId.value = 'ws2'
    await nextTick()
    expect(collapsedTags.isCollapsed('#t')).toBe(false)
    workspaceId.value = 'ws1'
    await nextTick()
    expect(collapsedTags.isCollapsed('#t')).toBe(true)
  })

  it('expands when a hidden note is selected, whatever selected it', async () => {
    const { collapsedTags, selected } = setup()
    collapsedTags.toggle('#t')
    selected.value = ['a']
    await nextTick()
    expect(collapsedTags.isCollapsed('#t')).toBe(false)
  })
})

describe('a stand-in edge', () => {
  it('cannot be selected for editing', () => {
    const store = {
      getNode: vi.fn(), getEdges: () => [], getFilteredEdges: () => [], getFilteredNodes: () => [],
      createNode: vi.fn(), createEdge: vi.fn(), deleteEdge: vi.fn(), updateEdgeDirected: vi.fn(),
      updateEdgeLabel: vi.fn(), selectNode: vi.fn(),
    }
    const { selectedEdge, onEdgeClick } = useEdgeManipulation({ store, screenToCanvas: (x, y) => ({ x, y }) })
    onEdgeClick(new MouseEvent('click'), 'collapsed:#t:x')
    expect(selectedEdge.value).toBeNull()
    onEdgeClick(new MouseEvent('click'), 'e1')
    expect(selectedEdge.value).toBe('e1')
  })
})

describe('the canvas', () => {
  const source = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')

  it('derives what it draws in one place, from the collapsed view', () => {
    expect(source).toMatch(/const \{ collapsedTags, drawnStore, tagCollapseFor \} = useDrawnStore\(store\)/)
  })

  it('routes, lays out and simulates the drawn set, not the store lists', () => {
    expect(source).toMatch(/useEdgeRouting\(\{\s*store: drawnStore,/)
    expect(source).toMatch(/useLivePhysics\(\{[^}]*getNodes: \(\) => drawnStore\.filteredNodes, getEdges: \(\) => drawnStore\.filteredEdges/)
    const layout = source.slice(source.indexOf('const layout = useLayout('))
    expect(layout.slice(0, 300)).toContain('getFilteredNodes: () => [...drawnStore.filteredNodes]')
    const neighborhood = source.slice(source.indexOf('const neighborhood = useNeighborhoodMode('))
    expect(neighborhood.slice(0, 200)).toContain('getFilteredNodes: () => [...drawnStore.filteredNodes]')
  })

  it('offers Collapse and Expand on tag nodes', () => {
    expect(source).toMatch(/:tag-collapse="tagCollapseFor\(contextMenuNodeId\)"/)
    expect(source).toMatch(/@toggle-collapse="contextMenuNodeId && collapsedTags\.toggle\(contextMenuNodeId\)"/)
  })
})

describe('the drawn store', () => {
  beforeEach(() => localStorage.clear())

  function store() {
    const nodes = [node('#t', 'tag'), node('a'), node('x')]
    const edges = [tagged('a', '#t')]
    return {
      filteredNodes: nodes, filteredEdges: edges, graphNodes: nodes, graphEdges: edges,
      currentWorkspaceId: 'ws1', selectedNodeIds: [] as string[],
      getNode: (id: string) => nodes.find(n => n.id === id),
      getFilteredNodes: () => nodes,
      deleteNode: vi.fn(),
    }
  }

  it('lists the drawn cards and passes everything else through to the store', () => {
    const s = store()
    const { drawnStore, collapsedTags } = useDrawnStore(s)
    collapsedTags.toggle('#t')
    expect(drawnStore.filteredNodes.map(n => n.id)).toEqual(['#t', 'x'])
    expect(drawnStore.getFilteredNodes().map(n => n.id)).toEqual(['#t', 'x'])
    expect(s.filteredNodes.map(n => n.id)).toEqual(['#t', 'a', 'x'])
    expect(drawnStore.deleteNode).toBe(s.deleteNode)
  })

  it('offers collapse or expand on a tag node, and nothing on a note', () => {
    const { tagCollapseFor, collapsedTags } = useDrawnStore(store())
    expect(tagCollapseFor('a')).toBeNull()
    expect(tagCollapseFor(null)).toBeNull()
    expect(tagCollapseFor('#t')).toBe('collapse')
    collapsedTags.toggle('#t')
    expect(tagCollapseFor('#t')).toBe('expand')
  })
})
