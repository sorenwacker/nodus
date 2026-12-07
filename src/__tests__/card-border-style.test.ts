/**
 * A card's border is solid or dashed, set from the colour bar
 * (PRODUCT_DESIGN.md > Card border style), and there is no comment node type:
 * a comment is a normal note recognised by its header (PRODUCT_DESIGN.md >
 * Anchored nodes).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import en from '../i18n/locales/en.json'
import type { Node } from '../types'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn().mockResolvedValue(() => {}) }))

const i18n = () => createI18n({ legacy: false, locale: 'en', messages: { en } })
const src = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')

function makeNode(id: string, extra: Partial<Node> = {}): Node {
  return {
    id, title: id, file_path: null, markdown_content: '', node_type: 'note',
    canvas_x: 0, canvas_y: 0, width: 200, height: 120, z_index: 0, color_theme: null,
    is_collapsed: false, tags: null, workspace_id: null, checksum: null,
    created_at: 0, updated_at: 0, deleted_at: null, ...extra,
  } as Node
}

describe('the border style', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    invokeMock.mockReset()
    invokeMock.mockResolvedValue(undefined)
  })

  it('is stored with the node', async () => {
    const { useNodesStore } = await import('../stores/nodes')
    const store = useNodesStore()
    store.nodes.push(makeNode('a'))
    await store.setNodeBorderStyle('a', 'dashed')
    expect(store.getNode('a')?.border_style).toBe('dashed')
    expect(invokeMock).toHaveBeenCalledWith('update_node_border_style', { id: 'a', style: 'dashed' })
    await store.setNodeBorderStyle('a', null)
    expect(store.getNode('a')?.border_style).toBeNull()
    expect(invokeMock).toHaveBeenLastCalledWith('update_node_border_style', { id: 'a', style: null })
  })

  it('draws a dashed card dashed, whatever its type', async () => {
    const { default: CanvasNodeCard } = await import('../canvas/components/CanvasNodeCard.vue')
    const card = (node: Node) =>
      mount(CanvasNodeCard, {
        props: {
          node, style: {}, isSelected: false, isDragging: false, isResizing: false, isEditing: false, isCollapsed: false,
          isNeighborhoodMode: false, isNeighborhoodFocus: false, isNeighborHighlighted: false, showThumbnail: false,
          renderedContent: '', editingTitleId: null, editTitle: '', editContent: '', showNodeSearch: false,
          nodeSearchQuery: '', nodeSearchMatchCount: 0, nodeSearchIndex: 0,
        },
        global: { plugins: [i18n(), createPinia()] },
      })
    expect(card(makeNode('a', { border_style: 'dashed' })).classes()).toContain('dashed-border')
    expect(card(makeNode('b')).classes()).not.toContain('dashed-border')
    expect(src('canvas/styles/node-card.css')).toMatch(/\.node-card\.dashed-border \{[^}]*border-style: dashed;/)
  })

  it('is set from the colour bar: dashed, or solid when every selected card is dashed', async () => {
    const { default: CanvasColorBar } = await import('../canvas/components/CanvasColorBar.vue')
    const bar = (allDashed: boolean) =>
      mount(CanvasColorBar, {
        props: { colors: [], colorsInUse: [], selectedNodeIds: ['a'], isCollapsed: false, getNodeColor: () => null, allDashed },
        global: { plugins: [i18n()] },
      })
    const solid = bar(false)
    await solid.find('.dashed-border-toggle').trigger('click')
    expect(solid.emitted('set-dashed')).toEqual([[true]])
    expect(solid.find('.dashed-border-toggle').classes()).not.toContain('active')

    const dashed = bar(true)
    expect(dashed.find('.dashed-border-toggle').classes()).toContain('active')
    await dashed.find('.dashed-border-toggle').trigger('click')
    expect(dashed.emitted('set-dashed')).toEqual([[false]])
  })

  it('is wired from the colour bar to the selected cards', () => {
    const canvas = src('canvas/GraphCanvas.vue')
    expect(canvas).toMatch(/<CanvasColorBar[\s\S]*?:all-dashed="store\.selectedNodeIds\.every\(id => store\.getNode\(id\)\?\.border_style === 'dashed'\)"/)
    expect(canvas).toMatch(/@set-dashed="\(dashed: boolean\) => store\.selectedNodeIds\.forEach\(id => store\.setNodeBorderStyle\(id, dashed \? 'dashed' : null\)\)"/)
  })
})

describe('there is no comment node type', () => {
  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path)
      return /\.(ts|vue)$/.test(name) ? [path] : []
    })
  }

  it('in any source file: comments are recognised by their header', () => {
    // The MCP handler names the type only to refuse it
    const refuses = resolve(__dirname, '../mcp/handlers/nodeHandlers.ts')
    const offenders = sources(resolve(__dirname, '..')).filter(path =>
      path !== refuses && /node_type\s*(===|!==|==|:)\s*'comment'|data-node-type="comment"/.test(readFileSync(path, 'utf8'))
    )
    expect(offenders).toEqual([])
    expect(src('canvas/styles/canvas-overlays.css')).not.toContain('data-node-type="comment"')
  })

  it('in the node types', async () => {
    const types = src('types/index.ts')
    expect(types).toMatch(/export type NodeType = [^\n]*/)
    expect(types.match(/export type NodeType = [^\n]*/)![0]).not.toContain("'comment'")
  })

  it('recognises a storyline comment by its header', async () => {
    const { isComment, createCommentContent } = await import('../composables/useCommentMeta')
    expect(isComment(makeNode('c', { markdown_content: createCommentContent('Why?', 'question') }))).toBe(true)
    expect(isComment(makeNode('n', { markdown_content: 'A note.' }))).toBe(false)
  })
})

describe('MCP', () => {
  it("create_node offers a border style and no comment type", () => {
    const tools = readFileSync(resolve(__dirname, '../../packages/nodus-mcp-server/src/tools/nodeTools.ts'), 'utf8')
    const create = tools.slice(tools.indexOf("name: 'create_node'"))
    expect(create.slice(0, create.indexOf("name: '", 10))).toMatch(/border_style: \{[\s\S]*?enum: \['solid', 'dashed'\]/)
    expect(tools.match(/Node type: ([^.]*)\./)![1]).not.toContain('comment')
  })

  it('refuses comment as a node type and stores a dashed border', async () => {
    setActivePinia(createPinia())
    invokeMock.mockReset()
    const { handleCreateNode } = await import('../mcp/handlers/nodeHandlers')
    const store = {
      nodes: [] as Node[],
      createNode: vi.fn(async (input: Partial<Node>) => ({ ...makeNode('new'), ...input })),
      getNode: () => undefined,
      getFilteredNodes: () => [],
    }
    const undo = { pushCreationUndo: vi.fn(), pushUndo: vi.fn() }
    await expect(handleCreateNode(store as never, undo as never, { title: 'T', node_type: 'comment' })).rejects.toThrow(/comment/)
    await handleCreateNode(store as never, undo as never, { title: 'T', border_style: 'dashed' })
    expect(store.createNode.mock.calls[0][0]).toMatchObject({ border_style: 'dashed' })
  })
})
