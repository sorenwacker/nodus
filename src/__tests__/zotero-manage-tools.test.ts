/**
 * The Zotero write tools on both agent surfaces
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createMcpMessageHandler } from '../mcp/messageHandler'
import { JsonRpcErrorCodes } from '../mcp/types'
import { NODUS_TOOLS } from '../../packages/nodus-mcp-server/src/tools'
import { toolRegistry, type ToolContext } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import { getAgentMode } from '../llm/agentModes'
import { ZoteroConflictError } from '../lib/zoteroApi'
import type { ZoteroManager } from '../lib/zoteroManage'

registerCoreTools()

const KEY_A = 'AAAA1111'
const COLL = 'COLL0001'
const done = { changed: [KEY_A], unchanged: [], conflicts: [], failed: [] }

const WRITE_TOOLS = [
  'zotero_create_item',
  'zotero_update_item',
  'zotero_add_tags',
  'zotero_remove_tags',
  'zotero_add_to_collection',
  'zotero_remove_from_collection',
  'zotero_create_collection',
  'zotero_rename_collection',
  'zotero_delete_collection',
  'zotero_add_note',
  'zotero_trash_items',
  'zotero_restore_items',
]

function manager(): ZoteroManager {
  return {
    createItem: vi.fn(async () => ({ created: true, key: 'NEWKEY01', duplicate_of: null })),
    updateItem: vi.fn(async () => done),
    addTags: vi.fn(async () => done),
    removeTags: vi.fn(async () => done),
    addToCollection: vi.fn(async () => done),
    removeFromCollection: vi.fn(async () => done),
    trashItems: vi.fn(async () => done),
    restoreItems: vi.fn(async () => done),
    addNote: vi.fn(async () => ({ key: 'NOTEKEY1' })),
    createCollection: vi.fn(async () => ({ key: 'NEWCOLL1' })),
    renameCollection: vi.fn(async () => ({ key: COLL })),
    deleteCollection: vi.fn(async () => ({ key: COLL })),
  }
}

/** Each tool, valid arguments, the manager method and the arguments it gets */
const CASES: Array<[string, Record<string, unknown>, keyof ZoteroManager, unknown[]]> = [
  ['zotero_create_item', { item_type: 'dataset', fields: { title: 'T' } }, 'createItem', ['dataset', { title: 'T' }]],
  ['zotero_update_item', { key: KEY_A, fields: { title: 'T' }, version: 3 }, 'updateItem', [KEY_A, { title: 'T' }, 3]],
  ['zotero_add_tags', { item_keys: [KEY_A], tags: ['soil'] }, 'addTags', [[KEY_A], ['soil']]],
  ['zotero_remove_tags', { item_keys: [KEY_A], tags: ['soil'] }, 'removeTags', [[KEY_A], ['soil']]],
  ['zotero_add_to_collection', { item_keys: [KEY_A], collection_key: COLL }, 'addToCollection', [[KEY_A], COLL]],
  ['zotero_remove_from_collection', { item_keys: [KEY_A], collection_key: COLL }, 'removeFromCollection', [[KEY_A], COLL]],
  ['zotero_create_collection', { name: 'Soil' }, 'createCollection', ['Soil', null]],
  ['zotero_rename_collection', { key: COLL, name: 'New', parent_key: null }, 'renameCollection', [COLL, { name: 'New', parentKey: null }]],
  ['zotero_delete_collection', { key: COLL }, 'deleteCollection', [COLL]],
  ['zotero_add_note', { item_key: KEY_A, text: 'Read again' }, 'addNote', [KEY_A, 'Read again']],
  ['zotero_trash_items', { item_keys: [KEY_A] }, 'trashItems', [[KEY_A]]],
  ['zotero_restore_items', { item_keys: [KEY_A] }, 'restoreItems', [[KEY_A]]],
]

const INVALID: Array<[string, Record<string, unknown>]> = [
  ['zotero_update_item', { key: KEY_A }],
  ['zotero_update_item', { key: KEY_A, fields: {}, version: 'x' }],
  ['zotero_add_tags', { item_keys: [KEY_A] }],
  ['zotero_add_tags', { item_keys: [], tags: ['x'] }],
  ['zotero_add_tags', { item_keys: ['bad'], tags: ['x'] }],
  ['zotero_add_to_collection', { item_keys: [KEY_A] }],
  ['zotero_create_collection', {}],
  ['zotero_create_collection', { name: 'x', parent_key: 'bad' }],
  ['zotero_rename_collection', { key: COLL }],
  ['zotero_add_note', { item_key: KEY_A }],
  ['zotero_trash_items', {}],
]

describe('the Zotero write tools over MCP', () => {
  function setup(m: ZoteroManager | null = manager()) {
    const handler = createMcpMessageHandler({} as never, undefined, undefined, m ? { addNodes: vi.fn(), manager: m } : undefined)
    const call = (method: string, params: unknown) => handler.handleRequest({ jsonrpc: '2.0', id: 1, method, params } as never)
    return { call, m }
  }

  it('declares every write tool', () => {
    const names = NODUS_TOOLS.map(t => t.name)
    for (const name of WRITE_TOOLS) expect(names).toContain(name)
  })

  it.each(CASES)('%s calls the manager', async (method, params, fn, args) => {
    const { call, m } = setup()
    const response = await call(method, params)
    expect(response.error).toBeUndefined()
    expect(m![fn]).toHaveBeenCalledWith(...args)
  })

  it.each(INVALID)('refuses %s with %j as invalid parameters', async (method, params) => {
    const { call } = setup()
    expect((await call(method, params)).error?.code).toBe(JsonRpcErrorCodes.INVALID_PARAMS)
  })

  it('reports a collection conflict with its own code', async () => {
    const m = manager()
    m.deleteCollection = vi.fn(async () => Promise.reject(new ZoteroConflictError(COLL)))
    const response = await setup(m).call('zotero_delete_collection', { key: COLL })
    expect(response.error?.code).toBe(JsonRpcErrorCodes.CONFLICT)
    expect(response.error?.message).toMatch(/changed/)
  })

  it('says so when the application supplies no Zotero access', async () => {
    const response = await setup(null).call('zotero_trash_items', { item_keys: [KEY_A] })
    expect(response.error?.message).toMatch(/Zotero/)
  })
})

describe('the Zotero write tools for the in-app agent', () => {
  const context = (m?: ZoteroManager) =>
    ({ store: { filteredNodes: [] }, log: () => {}, zoteroManager: m }) as unknown as ToolContext

  it('are offered in execute mode only', () => {
    const plan = getAgentMode('plan').toolWhitelist
    const execute = getAgentMode('execute').toolWhitelist
    for (const name of WRITE_TOOLS) {
      expect(toolRegistry.has(name)).toBe(true)
      expect(execute).toContain(name)
      expect(plan).not.toContain(name)
    }
  })

  it.each(CASES)('%s calls the manager', async (method, params, fn, args) => {
    const m = manager()
    const result = await toolRegistry.execute(method, params, context(m))
    expect(m[fn]).toHaveBeenCalledWith(...args)
    expect(() => JSON.parse(result as string)).not.toThrow()
  })

  it.each(INVALID)('reports %s with %j as a usage error', async (method, params) => {
    const result = await toolRegistry.execute(method, params, context(manager()))
    expect(result).toMatch(/^Zotero: /)
  })

  it('says the capability is unavailable where the application does not supply it', async () => {
    expect(await toolRegistry.execute('zotero_trash_items', { item_keys: [KEY_A] }, context())).toMatch(/not available/i)
  })
})

describe('one manager, created with the toast', () => {
  it('is what the application hands to both surfaces', () => {
    const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8')
    expect(read('App.vue')).toMatch(/canvasMcpAccess\(graphCanvasRef, zoteroApi, showToast\)/)
    expect(read('mcp/appStore.ts')).toMatch(/manager: createZoteroManager\(zoteroLibrary, notify\)/)
    expect(read('canvas/composables/util/useCanvasZotero.ts')).toMatch(/createZoteroManager\(library, showToast\)/)
    expect(read('canvas/GraphCanvas.vue')).toMatch(/buildAgentToolContext\(\{[^}]*zoteroManager/s)
  })
})
