/**
 * The Zotero read and import tools on both agent surfaces
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 *
 * An agent could add nodes to the library but not see it, so it could not link
 * a note to a reference the user already has.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createMcpMessageHandler, type McpStoreInterface } from '../mcp/messageHandler'
import { JsonRpcErrorCodes } from '../mcp/types'
import { NODUS_TOOLS } from '../../packages/nodus-mcp-server/src/tools'
import { toolRegistry, type ToolContext } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import { getAgentMode } from '../llm/agentModes'
import type { ZoteroLibraryClient } from '../lib/zoteroLibrary'
import type { ZoteroApiItem } from '../lib/zoteroApi'
import type { Node } from '../types'

registerCoreTools()

const KEY_A = 'AAAA1111'
const KEY_B = 'BBBB2222'
const READ_TOOLS = ['zotero_list_collections', 'zotero_search_items', 'zotero_get_item']
const ALL_TOOLS = [...READ_TOOLS, 'import_zotero_items']

const item = (key: string): ZoteroApiItem => ({ key, version: 1, itemType: 'dataset', title: `Title ${key}` })

const linked = {
  id: 'n1',
  title: 'Linked',
  node_type: 'citation',
  markdown_content: `---\nzotero_key: ${KEY_A}\n---\n`,
} as unknown as Node

function library(): ZoteroLibraryClient {
  return {
    getCollections: vi.fn(async () => [
      { key: 'COLL0001', version: 1, data: { key: 'COLL0001', name: 'Data', parentCollection: false as const } },
    ]),
    searchItems: vi.fn(async () => ({ items: [item(KEY_A), item(KEY_B)], nextStart: null })),
    getItem: vi.fn(async (key: string) => item(key)),
    getChildNotes: vi.fn(async () => []),
    getItemsByKey: vi.fn(async (keys: string[]) => keys.map(item)),
    getCollectionItems: vi.fn(async () => [item(KEY_B)]),
    getItems: vi.fn(async () => []),
    getLibraryIndex: vi.fn(async () => ({ dois: new Map<string, string>(), keys: new Set<string>() })),
    getItemTemplate: vi.fn(),
    createItem: vi.fn(),
  }
}

describe('the Zotero library tools over MCP', () => {
  function setup(lib: ZoteroLibraryClient | null = library()) {
    const createNode = vi.fn(async () => ({ id: 'new1' }) as Node)
    const store = {
      getFilteredNodes: () => [linked],
      getNode: () => undefined,
      createNode,
    } as unknown as McpStoreInterface
    const handler = createMcpMessageHandler(store, undefined, undefined, lib ? { addNodes: vi.fn(), library: lib } : undefined)
    const call = (method: string, params: unknown = {}) =>
      handler.handleRequest({ jsonrpc: '2.0', id: 1, method, params } as never)
    return { call, createNode, lib }
  }

  it('declares every tool to clients', () => {
    const names = NODUS_TOOLS.map(t => t.name)
    for (const name of ALL_TOOLS) expect(names).toContain(name)
    expect(NODUS_TOOLS.find(t => t.name === 'zotero_get_item')?.inputSchema.required).toEqual(['key'])
  })

  it('lists collections', async () => {
    const { call } = setup()
    expect((await call('zotero_list_collections')).result).toEqual([{ key: 'COLL0001', name: 'Data', parent_key: null }])
  })

  it('searches, marking items linked to a node of the workspace', async () => {
    const { call, lib } = setup()
    const response = await call('zotero_search_items', { query: 'soil', limit: 5 })
    expect(lib!.searchItems).toHaveBeenCalledWith(expect.objectContaining({ query: 'soil', limit: 5, start: 0 }))
    const result = response.result as { items: Array<{ key: string; node_id: string | null }>; next_start: number | null }
    expect(result.items.map(i => [i.key, i.node_id])).toEqual([
      [KEY_A, 'n1'],
      [KEY_B, null],
    ])
    expect(result.next_start).toBeNull()
  })

  it('reads one item', async () => {
    const { call } = setup()
    const result = (await call('zotero_get_item', { key: KEY_A })).result as { key: string; node_id: string | null }
    expect(result).toMatchObject({ key: KEY_A, node_id: 'n1' })
  })

  it('imports named items into the connection workspace, skipping linked ones', async () => {
    const { call, createNode } = setup()
    const result = (await call('import_zotero_items', { keys: [KEY_A, KEY_B] })).result
    expect(createNode).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ created: 1, node_ids: ['new1'], already_present: [{ key: KEY_A, node_id: 'n1' }], errors: [] })
  })

  it('imports a collection', async () => {
    const { call, lib } = setup()
    await call('import_zotero_items', { collection_key: 'COLL0001' })
    expect(lib!.getCollectionItems).toHaveBeenCalledWith('COLL0001')
  })

  it.each([
    ['zotero_get_item', {}],
    ['import_zotero_items', {}],
    ['import_zotero_items', { keys: [KEY_A], collection_key: 'COLL0001' }],
    ['import_zotero_items', { keys: [] }],
    ['import_zotero_items', { keys: 'AAAA1111' }],
    ['zotero_search_items', { limit: 'ten' }],
  ])('refuses %s with %j as invalid parameters', async (method, params) => {
    const { call } = setup()
    expect((await call(method, params)).error?.code).toBe(JsonRpcErrorCodes.INVALID_PARAMS)
  })

  it('reports an unreachable library as an error, not an empty result', async () => {
    const lib = library()
    lib.searchItems = vi.fn(async () => Promise.reject(new Error('Zotero API error: 503')))
    const { call } = setup(lib)
    const response = await call('zotero_search_items', { query: 'x' })
    expect(response.result).toBeUndefined()
    expect(response.error?.message).toMatch(/503/)
  })

  it('says so when the application supplies no Zotero access', async () => {
    const { call } = setup(null)
    expect((await call('zotero_list_collections')).error?.message).toMatch(/Zotero/)
  })
})

describe('the Zotero library tools for the in-app agent', () => {
  function context(lib?: ZoteroLibraryClient) {
    const createNode = vi.fn(async () => ({ id: 'new1' }) as Node)
    return {
      ctx: { store: { filteredNodes: [linked], createNode }, log: () => {}, zoteroLibrary: lib } as unknown as ToolContext,
      createNode,
    }
  }

  it('offers the reads in plan and execute mode, and import only in execute mode', () => {
    for (const name of ALL_TOOLS) expect(toolRegistry.has(name)).toBe(true)
    const plan = getAgentMode('plan').toolWhitelist
    const execute = getAgentMode('execute').toolWhitelist
    for (const name of READ_TOOLS) {
      expect(plan).toContain(name)
      expect(execute).toContain(name)
    }
    expect(plan).not.toContain('import_zotero_items')
    expect(execute).toContain('import_zotero_items')
  })

  it('searches and names the linked node', async () => {
    const { ctx } = context(library())
    const result = await toolRegistry.execute('zotero_search_items', { query: 'soil' }, ctx)
    expect(JSON.parse(result as string).items[0]).toMatchObject({ key: KEY_A, node_id: 'n1' })
  })

  it('imports through the store, skipping linked items', async () => {
    const { ctx, createNode } = context(library())
    const result = await toolRegistry.execute('import_zotero_items', { keys: [KEY_A, KEY_B] }, ctx)
    expect(createNode).toHaveBeenCalledTimes(1)
    expect(JSON.parse(result as string)).toMatchObject({ created: 1, already_present: [{ key: KEY_A }] })
  })

  it('reports an unreachable library', async () => {
    const lib = library()
    lib.getCollections = vi.fn(async () => Promise.reject(new Error('network down')))
    const result = await toolRegistry.execute('zotero_list_collections', {}, context(lib).ctx)
    expect(result).toMatch(/network down/)
  })

  it('says the capability is unavailable where the application does not supply it', async () => {
    const result = await toolRegistry.execute('zotero_list_collections', {}, context(undefined).ctx)
    expect(result).toMatch(/not available/i)
  })
})

describe('the library reaching both surfaces', () => {
  it('is supplied by the application composition', () => {
    const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')
    expect(read('App.vue')).toMatch(/canvasMcpAccess\(graphCanvasRef, zoteroApi, showToast\)/)
    expect(read('canvas/GraphCanvas.vue')).toMatch(/buildAgentToolContext\(\{[^}]*zoteroLibrary/s)
  })
})
