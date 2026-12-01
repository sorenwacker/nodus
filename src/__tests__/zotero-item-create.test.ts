/**
 * Creating Zotero items: from nodes with their own item type and a link back,
 * and directly (PRODUCT_DESIGN.md > Zotero Integration > Item type and link,
 * Zotero library tools).
 *
 * Every node became a journalArticle, so a dataset arrived as an
 * article, and the node kept no record of the item made from it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/storage', () => ({
  zoteroStorage: { getUserId: () => '12345', getApiKey: () => 'test-key', isConfigured: () => true },
}))

import { ZoteroWebApi, type ZoteroApiItem } from '../lib/zoteroApi'
import {
  addNodesToLibrary,
  createZoteroItem,
  itemFromNode,
  ZoteroInputError,
  type ZoteroLibraryClient,
} from '../lib/zoteroLibrary'
import { setFrontmatterField } from '../lib/contentParser'
import { useCanvasZotero } from '../canvas/composables/util/useCanvasZotero'
import type { Node } from '../types'

const ARTICLE_TEMPLATE = {
  itemType: 'journalArticle',
  title: '',
  creators: [{ creatorType: 'author', firstName: '', lastName: '' }],
  date: '',
  publicationTitle: '',
  DOI: '',
  url: '',
  extra: '',
}
const DATASET_TEMPLATE = {
  itemType: 'dataset',
  title: '',
  creators: [{ creatorType: 'author', firstName: '', lastName: '' }],
  date: '',
  repository: '',
  DOI: '',
  url: '',
  extra: '',
}
const PROGRAM_TEMPLATE = {
  itemType: 'computerProgram',
  title: '',
  creators: [{ creatorType: 'programmer', firstName: '', lastName: '' }],
  date: '',
  url: '',
  extra: '',
}
const TEMPLATES: Record<string, Record<string, unknown>> = {
  journalArticle: ARTICLE_TEMPLATE,
  dataset: DATASET_TEMPLATE,
  computerProgram: PROGRAM_TEMPLATE,
}

function client(overrides: Partial<ZoteroLibraryClient> = {}): ZoteroLibraryClient {
  let n = 0
  return {
    getCollections: vi.fn(async () => []),
    searchItems: vi.fn(async () => ({ items: [], nextStart: null })),
    getItem: vi.fn(),
    getChildNotes: vi.fn(async () => []),
    getItemsByKey: vi.fn(async () => []),
    getCollectionItems: vi.fn(async () => []),
    getItems: vi.fn(async () => []),
    getLibraryIndex: vi.fn(async () => ({ dois: new Map<string, string>(), keys: new Set<string>() })),
    getItemTemplate: vi.fn(async (type: string) => structuredClone(TEMPLATES[type])),
    createItem: vi.fn(async () => `NEWKEY0${++n}`),
    ...overrides,
  } as ZoteroLibraryClient
}

const content = (frontmatter: string) =>
  `---\n${frontmatter}\n---\n\n# Soil moisture\n\n**Authors:** Ada Example, Bo Sample\n`

describe('an item made from a node', () => {
  it('takes the item type from the frontmatter', () => {
    const item = itemFromNode('Soil moisture', content('type: dataset\ndoi: 10.1234/data.123'), DATASET_TEMPLATE)
    expect(item.itemType).toBe('dataset')
    expect(item.DOI).toBe('10.1234/data.123')
  })

  it('gives the authors the primary creator role of the type', () => {
    const item = itemFromNode('Tool', content('type: computerProgram'), PROGRAM_TEMPLATE)
    expect(item.creators?.every(c => c.creatorType === 'programmer')).toBe(true)
    expect(item.creators?.length).toBeGreaterThan(0)
  })

  it('puts a DOI the type has no field for into extra', () => {
    const item = itemFromNode('Tool', content('type: computerProgram\ndoi: 10.1234/data.9'), PROGRAM_TEMPLATE)
    expect(item).not.toHaveProperty('DOI')
    expect(item.extra).toBe('DOI: 10.1234/data.9')
  })

  it('sends the journal only to a type with publicationTitle', () => {
    expect(itemFromNode('A', content('journal: "Soil Journal"'), ARTICLE_TEMPLATE).publicationTitle).toBe('Soil Journal')
    expect(itemFromNode('D', content('type: dataset\njournal: "Soil Journal"'), DATASET_TEMPLATE)).not.toHaveProperty('publicationTitle')
  })
})

describe('adding nodes to the library', () => {
  const node = (id: string, frontmatter: string) =>
    ({ id, title: `Title ${id}`, node_type: 'citation', markdown_content: content(frontmatter) }) as unknown as Node

  it('uses the node\'s item type, falling back to journalArticle for a value that is not one', async () => {
    const lib = client()
    await addNodesToLibrary(lib, [node('a', 'type: dataset'), node('b', 'type: citation')])
    expect(lib.getItemTemplate).toHaveBeenCalledWith('dataset')
    expect(lib.getItemTemplate).toHaveBeenCalledWith('journalArticle')
    const types = vi.mocked(lib.createItem).mock.calls.map(c => c[0].itemType)
    expect(types).toEqual(['dataset', 'journalArticle'])
  })

  it('reports which node became which item', async () => {
    const report = await addNodesToLibrary(client(), [node('a', 'type: dataset')])
    expect(report.added).toBe(1)
    expect(report.linked).toEqual([{ node_id: 'a', key: 'NEWKEY01' }])
  })

  it('counts a node whose zotero_key names an item in the library as a duplicate', async () => {
    const lib = client({ getLibraryIndex: vi.fn(async () => ({ dois: new Map(), keys: new Set(['ITEMKEY1']) })) })
    const report = await addNodesToLibrary(lib, [node('a', 'zotero_key: ITEMKEY1')])
    expect(report.duplicates).toBe(1)
    expect(lib.createItem).not.toHaveBeenCalled()
  })

  it('adds nothing when the library cannot be read', async () => {
    const lib = client({ getLibraryIndex: vi.fn(async () => Promise.reject(new Error('offline'))) })
    const report = await addNodesToLibrary(lib, [node('a', 'doi: 10.1/x')])
    expect(report.added).toBe(0)
    expect(report.errors[0]).toMatch(/offline/)
    expect(lib.createItem).not.toHaveBeenCalled()
  })
})

describe('creating an item directly', () => {
  it('builds it from the type\'s template and returns the key', async () => {
    const lib = client()
    const result = await createZoteroItem(lib, 'dataset', { title: 'Soil moisture 2024', DOI: '10.1234/data.123', repository: 'Example Repository' })
    expect(result).toEqual({ created: true, key: 'NEWKEY01', duplicate_of: null })
    expect(lib.createItem).toHaveBeenCalledWith(expect.objectContaining({ itemType: 'dataset', title: 'Soil moisture 2024', repository: 'Example Repository' }))
  })

  it('refuses a DOI already in the library and names that item', async () => {
    const lib = client({ getLibraryIndex: vi.fn(async () => ({ dois: new Map([['10.1234/data.123', 'OLDKEY01']]), keys: new Set<string>() })) })
    const result = await createZoteroItem(lib, 'dataset', { title: 'x', DOI: '10.1234/data.123' })
    expect(result).toEqual({ created: false, key: null, duplicate_of: 'OLDKEY01' })
    expect(lib.createItem).not.toHaveBeenCalled()
  })

  it('refuses a type that is not a Zotero item type', async () => {
    await expect(createZoteroItem(client(), 'citation', { title: 'x' })).rejects.toBeInstanceOf(ZoteroInputError)
    await expect(createZoteroItem(client(), 'note', { title: 'x' })).rejects.toBeInstanceOf(ZoteroInputError)
  })

  it('refuses fields that are not an object, and an item type set inside them', async () => {
    await expect(createZoteroItem(client(), 'dataset', 'title' as never)).rejects.toBeInstanceOf(ZoteroInputError)
    const lib = client()
    await createZoteroItem(lib, 'dataset', { title: 'x', itemType: 'book' })
    expect(vi.mocked(lib.createItem).mock.calls[0][0].itemType).toBe('dataset')
  })
})

describe('the Zotero Web API', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  const respond = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) })

  it('reads the template of an item type once', async () => {
    fetchMock.mockResolvedValue(respond(DATASET_TEMPLATE))
    const api = new ZoteroWebApi()
    await api.getItemTemplate('dataset')
    await api.getItemTemplate('dataset')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(url.pathname).toBe('/items/new')
    expect(url.searchParams.get('itemType')).toBe('dataset')
  })

  it('indexes the DOIs and keys of the library', async () => {
    const items: Array<{ key: string; data: Partial<ZoteroApiItem> }> = [
      { key: 'ITEMKEY1', data: { DOI: '10.1/a' } },
      { key: 'ITEMKEY2', data: {} },
    ]
    fetchMock.mockResolvedValue(respond(items))
    const index = await new ZoteroWebApi().getLibraryIndex()
    expect(index.dois).toEqual(new Map([['10.1/a', 'ITEMKEY1']]))
    expect(index.keys).toEqual(new Set(['ITEMKEY1', 'ITEMKEY2']))
  })
})

describe('setting a frontmatter field', () => {
  it('replaces the field and keeps the others', () => {
    expect(setFrontmatterField('---\ndoi: 10.1/x\nzotero_key: OLD\n---\n\nBody', 'zotero_key', 'NEW')).toBe(
      '---\ndoi: 10.1/x\nzotero_key: NEW\n---\n\nBody'
    )
  })

  it('adds the field to an existing block', () => {
    expect(setFrontmatterField('---\ndoi: 10.1/x\n---\n\nBody', 'zotero_key', 'NEW')).toBe('---\ndoi: 10.1/x\nzotero_key: NEW\n---\n\nBody')
  })

  it('starts a block where there is none', () => {
    expect(setFrontmatterField('Body', 'zotero_key', 'NEW')).toBe('---\nzotero_key: NEW\n---\n\nBody')
  })
})

describe('linking the node to the item it became', () => {
  it('writes zotero_key into each added node', async () => {
    const paper = { id: 'p1', title: 'Paper', node_type: 'citation', markdown_content: '---\ndoi: 10.1/x\n---\n\nBody' } as unknown as Node
    const updateNodeContent = vi.fn(async () => {})
    const library = client({
      getItemTemplate: vi.fn(async () => structuredClone(ARTICLE_TEMPLATE)),
      createItem: vi.fn(async () => 'NEWKEY01'),
    })
    const zotero = useCanvasZotero({
      store: { getNode: () => paper, updateNodeContent },
      getAffectedNodeIds: () => [],
      showToast: vi.fn(),
      library,
    })
    const report = await zotero.addNodesToZotero([paper])
    expect(report.added).toBe(1)
    expect(updateNodeContent).toHaveBeenCalledWith('p1', '---\ndoi: 10.1/x\nzotero_key: NEWKEY01\n---\n\nBody')
  })
})

describe('zotero_create_item on both agent surfaces', () => {
  it('is declared to MCP clients and offered to the in-app agent in execute mode only', async () => {
    const { NODUS_TOOLS } = await import('../../packages/nodus-mcp-server/src/tools')
    const { toolRegistry } = await import('../llm/registry')
    const { registerCoreTools } = await import('../llm/tools')
    const { getAgentMode } = await import('../llm/agentModes')
    registerCoreTools()
    expect(NODUS_TOOLS.find(t => t.name === 'zotero_create_item')?.inputSchema.required).toEqual(['item_type', 'fields'])
    expect(toolRegistry.has('zotero_create_item')).toBe(true)
    expect(getAgentMode('execute').toolWhitelist).toContain('zotero_create_item')
    expect(getAgentMode('plan').toolWhitelist).not.toContain('zotero_create_item')
  })

  it('creates through the application, which shows the toast, over MCP', async () => {
    const { createMcpMessageHandler } = await import('../mcp/messageHandler')
    const createItem = vi.fn(async () => ({ created: true, key: 'NEWKEY01', duplicate_of: null }))
    const handler = createMcpMessageHandler({} as never, undefined, undefined, { addNodes: vi.fn(), createItem })
    const response = await handler.handleRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'zotero_create_item',
      params: { item_type: 'dataset', fields: { title: 'Soil moisture' } },
    } as never)
    expect(createItem).toHaveBeenCalledWith('dataset', { title: 'Soil moisture' })
    expect(response.result).toEqual({ created: true, key: 'NEWKEY01', duplicate_of: null })
  })

  it('refuses a missing type or fields as invalid parameters over MCP', async () => {
    const { createMcpMessageHandler } = await import('../mcp/messageHandler')
    const { JsonRpcErrorCodes } = await import('../mcp/types')
    const createItem = vi.fn(async () => Promise.reject(new ZoteroInputError('not a Zotero item type: citation')))
    const handler = createMcpMessageHandler({} as never, undefined, undefined, { addNodes: vi.fn(), createItem })
    const call = (params: unknown) => handler.handleRequest({ jsonrpc: '2.0', id: 1, method: 'zotero_create_item', params } as never)
    expect((await call({ fields: {} })).error?.code).toBe(JsonRpcErrorCodes.INVALID_PARAMS)
    expect((await call({ item_type: 'dataset' })).error?.code).toBe(JsonRpcErrorCodes.INVALID_PARAMS)
    expect((await call({ item_type: 'citation', fields: {} })).error?.code).toBe(JsonRpcErrorCodes.INVALID_PARAMS)
  })

  it('creates through the application for the in-app agent', async () => {
    const { toolRegistry } = await import('../llm/registry')
    const createZoteroItem = vi.fn(async () => ({ created: false, key: null, duplicate_of: 'OLDKEY01' }))
    const ctx = { store: { filteredNodes: [] }, log: () => {}, createZoteroItem } as never
    const result = await toolRegistry.execute('zotero_create_item', { item_type: 'dataset', fields: { DOI: '10.1/x' } }, ctx)
    expect(createZoteroItem).toHaveBeenCalledWith('dataset', { DOI: '10.1/x' })
    expect(JSON.parse(result as string)).toEqual({ created: false, key: null, duplicate_of: 'OLDKEY01' })
  })

  it('shows a toast when an agent creates an item', async () => {
    const showToast = vi.fn()
    const zotero = useCanvasZotero({
      store: { getNode: () => undefined, updateNodeContent: vi.fn() },
      getAffectedNodeIds: () => [],
      showToast,
      library: client(),
    })
    await zotero.createZoteroItem('dataset', { title: 'Soil moisture' })
    expect(showToast).toHaveBeenCalledWith('Created Zotero item "Soil moisture"', 'success')
  })
})
