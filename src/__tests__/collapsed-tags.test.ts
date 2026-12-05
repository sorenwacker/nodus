/**
 * A collapsed tag folds its notes away and stands for them on the canvas
 * (PRODUCT_DESIGN.md > Collapsing a tag).
 *
 * A workspace of a few hundred notes showed every one of them, or one
 * neighbourhood at a time; nothing folded a group away while keeping its
 * connections visible.
 */
import { describe, it, expect } from 'vitest'
import { collapsedView, isStandInEdge, pruneCollapsed } from '../lib/collapsedTags'
import type { Edge, Node } from '../types'

const node = (id: string, node_type = 'note'): Node =>
  ({ id, title: id, node_type, canvas_x: 0, canvas_y: 0, width: 200, height: 120 }) as Node
let n = 0
const edge = (source: string, target: string, link_type = 'related'): Edge =>
  ({ id: `e${n++}`, source_node_id: source, target_node_id: target, link_type, label: null }) as Edge

// Tag #a holds notes a1 and a2; #b holds b1 and a2; x and y are untagged
const tagA = node('#a', 'tag')
const tagB = node('#b', 'tag')
const notes = ['a1', 'a2', 'b1', 'x', 'y'].map(id => node(id))
const nodes = [tagA, tagB, ...notes]
const tagged = [edge('a1', '#a', 'tagged'), edge('a2', '#a', 'tagged'), edge('a2', '#b', 'tagged'), edge('b1', '#b', 'tagged')]
const links = [edge('a1', 'x'), edge('a2', 'x'), edge('a1', 'a2'), edge('x', 'y'), edge('b1', 'y')]
const edges = [...tagged, ...links]

function view(collapsed: string[], drawn = { nodes, edges }) {
  return collapsedView({
    drawnNodes: drawn.nodes,
    drawnEdges: drawn.edges,
    graphNodes: nodes,
    graphEdges: edges,
    collapsed,
  })
}

describe('a collapsed tag', () => {
  it('hides the notes that carry it and keeps its tag node', () => {
    const ids = view(['#a']).nodes.map(n => n.id)
    expect(ids).not.toContain('a1')
    expect(ids).not.toContain('a2')
    expect(ids).toContain('#a')
    expect(ids).toEqual(expect.arrayContaining(['b1', 'x', 'y']))
  })

  it('shows on its tag node how many notes it holds', () => {
    expect(view(['#a']).counts.get('#a')).toBe(2)
    expect(view(['#a']).nodes.find(n => n.id === '#a')!.title).toBe('#a (2)')
  })

  it('draws one edge per outside card, labelled with the edges it stands for', () => {
    const standIns = view(['#a']).edges.filter(e => isStandInEdge(e.id))
    const toX = standIns.find(e => [e.source_node_id, e.target_node_id].includes('x'))!
    expect([toX.source_node_id, toX.target_node_id].sort()).toEqual(['#a', 'x'])
    expect(toX.label).toBe('2')
  })

  it('does not draw edges between its hidden notes, nor their tagged edges to it', () => {
    const drawn = view(['#a']).edges
    const touchesHidden = drawn.filter(e => ['a1', 'a2'].includes(e.source_node_id) || ['a1', 'a2'].includes(e.target_node_id))
    expect(touchesHidden).toEqual([])
    expect(drawn.some(e => isStandInEdge(e.id) && e.source_node_id === e.target_node_id)).toBe(false)
  })

  it('keeps every edge between drawn cards as it is', () => {
    const drawn = view(['#a']).edges
    expect(drawn).toContainEqual(links[3])
    expect(drawn).toContainEqual(links[4])
  })
})

describe('a note with two collapsed tags', () => {
  it('is hidden by the tag collapsed first, and counts only there', () => {
    const v = view(['#a', '#b'])
    expect(v.hiddenBy.get('a2')).toBe('#a')
    expect(v.counts.get('#a')).toBe(2)
    expect(v.counts.get('#b')).toBe(1)
  })

  it('joins two collapsed tags with one stand-in edge where their notes link', () => {
    const extra = [...edges, edge('a1', 'b1')]
    const v = collapsedView({ drawnNodes: nodes, drawnEdges: extra, graphNodes: nodes, graphEdges: extra, collapsed: ['#a', '#b'] })
    const between = v.edges.filter(e => isStandInEdge(e.id) && [e.source_node_id, e.target_node_id].sort().join() === '#a,#b')
    expect(between).toHaveLength(1)
  })
})

describe('the tag layer hidden', () => {
  it('still draws a collapsed tag node, which stands for notes not drawn either', () => {
    const drawn = { nodes: nodes.filter(n => n.node_type !== 'tag'), edges: links }
    const ids = view(['#a'], drawn).nodes.map(n => n.id)
    expect(ids).toContain('#a')
    expect(ids).not.toContain('#b')
  })
})

describe('nothing collapsed', () => {
  it('draws the store lists unchanged', () => {
    const v = view([])
    expect(v.nodes).toEqual(nodes)
    expect(v.edges).toEqual(edges)
  })
})

describe('remembered collapsed tags', () => {
  it('forget a tag whose node no longer exists', () => {
    expect(pruneCollapsed(['#a', '#gone'], nodes)).toEqual(['#a'])
  })
})
