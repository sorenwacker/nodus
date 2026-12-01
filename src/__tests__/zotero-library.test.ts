/**
 * Reading the Zotero library and importing from it
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools,
 * Importing is idempotent, Lookups that cannot be made).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/storage', () => ({
  zoteroStorage: {
    getUserId: () => '12345',
    getApiKey: () => 'test-key',
    isConfigured: () => true,
  },
}))

import { ZoteroWebApi, type ZoteroApiItem } from '../lib/zoteroApi'
import {
  searchZoteroItems,
  getZoteroItem,
  listZoteroCollections,
  importZoteroItems,
  importFromZotero,
  type ZoteroLibraryClient,
} from '../lib/zoteroLibrary'
import type { CreateNodeInput, Node } from '../types'

const KEY_A = 'AAAA1111'
const KEY_B = 'BBBB2222'

function apiItem(key: string, extra: Partial<ZoteroApiItem> = {}): ZoteroApiItem {
  return {
    key,
    version: 7,
    itemType: 'journalArticle',
    title: `Title ${key}`,
    creators: [{ creatorType: 'author', firstName: 'Ada', lastName: 'Example' }],
    date: '2024',
    DOI: `10.1/${key}`,
    collections: ['COLL0001'],
    tags: [{ tag: 'method' }],
    ...extra,
  }
}

function linkedNode(id: string, key: string): Node {
  return {
    id,
    title: id,
    node_type: 'citation',
    markdown_content: `---\nzotero_key: ${key}\n---\n\n# ${id}`,
  } as unknown as Node
}

function reader(overrides: Partial<ZoteroLibraryClient> = {}): ZoteroLibraryClient {
  return {
    getCollections: vi.fn(async () => []),
    searchItems: vi.fn(async () => ({ items: [], nextStart: null })),
    getItem: vi.fn(async (key: string) => apiItem(key)),
    getChildNotes: vi.fn(async () => []),
    getItemsByKey: vi.fn(async (keys: string[]) => keys.map(k => apiItem(k))),
    getCollectionItems: vi.fn(async () => []),
    getItems: vi.fn(async () => []),
    getLibraryIndex: vi.fn(async () => ({ dois: new Map<string, string>(), keys: new Set<string>() })),
    getItemTemplate: vi.fn(),
    createItem: vi.fn(),
    ...overrides,
  }
}

describe('ZoteroWebApi reads', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  const respond = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) })
  const lastUrl = () => new URL(fetchMock.mock.calls.at(-1)![0] as string)

  it('searches top-level items by title, creators and year', async () => {
    fetchMock.mockResolvedValue(respond([{ key: KEY_A, version: 3, data: apiItem(KEY_A) }]))
    const result = await new ZoteroWebApi().searchItems({ query: 'example 2024', tag: 'method', limit: 10, start: 20 })

    const url = lastUrl()
    expect(url.pathname).toBe('/users/12345/items/top')
    expect(url.searchParams.get('q')).toBe('example 2024')
    expect(url.searchParams.get('qmode')).toBe('titleCreatorYear')
    expect(url.searchParams.get('tag')).toBe('method')
    expect(url.searchParams.get('limit')).toBe('10')
    expect(url.searchParams.get('start')).toBe('20')
    expect(result.items.map(i => i.key)).toEqual([KEY_A])
  })

  it('searches within a collection, or the trash', async () => {
    fetchMock.mockResolvedValue(respond([]))
    await new ZoteroWebApi().searchItems({ collectionKey: 'COLL0001' })
    expect(lastUrl().pathname).toBe('/users/12345/collections/COLL0001/items/top')

    await new ZoteroWebApi().searchItems({ trashed: true })
    expect(lastUrl().pathname).toBe('/users/12345/items/trash')
  })

  it('leaves standalone notes out of a search', async () => {
    fetchMock.mockResolvedValue(
      respond([
        { key: KEY_A, data: apiItem(KEY_A) },
        { key: KEY_B, data: { key: KEY_B, itemType: 'note', note: '<p>x</p>' } },
      ])
    )
    const result = await new ZoteroWebApi().searchItems({})
    expect(result.items.map(i => i.key)).toEqual([KEY_A])
  })

  it('names the next page only when this one was full', async () => {
    fetchMock.mockResolvedValue(respond([{ key: KEY_A, data: apiItem(KEY_A) }]))
    expect((await new ZoteroWebApi().searchItems({ limit: 1 })).nextStart).toBe(1)
    expect((await new ZoteroWebApi().searchItems({ limit: 5 })).nextStart).toBeNull()
  })

  it('caps a page at 100 items', async () => {
    fetchMock.mockResolvedValue(respond([]))
    await new ZoteroWebApi().searchItems({ limit: 500 })
    expect(lastUrl().searchParams.get('limit')).toBe('100')
  })

  it('reads one item with its version', async () => {
    fetchMock.mockResolvedValue(respond({ key: KEY_A, version: 42, data: { ...apiItem(KEY_A), version: 42 } }))
    const item = await new ZoteroWebApi().getItem(KEY_A)
    expect(lastUrl().pathname).toBe(`/users/12345/items/${KEY_A}`)
    expect(item.version).toBe(42)
  })

  it('reads the child notes of an item', async () => {
    fetchMock.mockResolvedValue(respond([{ key: KEY_B, data: { key: KEY_B, itemType: 'note', note: '<p>Read again</p>' } }]))
    const notes = await new ZoteroWebApi().getChildNotes(KEY_A)
    expect(lastUrl().pathname).toBe(`/users/12345/items/${KEY_A}/children`)
    expect(notes).toEqual([{ key: KEY_B, note: '<p>Read again</p>' }])
  })

  it('reads items by key, at most 50 per request', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const keys = new URL(url).searchParams.get('itemKey')!.split(',')
      return respond(keys.map(k => ({ key: k, data: apiItem(k) })))
    })
    const keys = Array.from({ length: 60 }, (_, i) => `K${String(i).padStart(7, '0')}`)
    const items = await new ZoteroWebApi().getItemsByKey(keys)
    expect(items).toHaveLength(60)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('refuses a malformed key before sending anything', async () => {
    await expect(new ZoteroWebApi().getItem('../keys')).rejects.toThrow(/key/i)
    await expect(new ZoteroWebApi().searchItems({ collectionKey: 'x/y' })).rejects.toThrow(/key/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws when the library cannot be reached, rather than answering empty', async () => {
    fetchMock.mockRejectedValue(new Error('network down'))
    await expect(new ZoteroWebApi().searchItems({ query: 'x' })).rejects.toThrow(/network down/)
  })
})

describe('searching the library', () => {
  it('marks each item with the workspace node linked to it, or null', async () => {
    const lib = reader({
      searchItems: vi.fn(async () => ({ items: [apiItem(KEY_A), apiItem(KEY_B)], nextStart: null })),
    })
    const result = await searchZoteroItems(lib, { query: 'x' }, [linkedNode('n1', KEY_A)])

    expect(result.items.map(i => [i.key, i.node_id])).toEqual([
      [KEY_A, 'n1'],
      [KEY_B, null],
    ])
    expect(result.items[0]).toMatchObject({
      item_type: 'journalArticle',
      title: `Title ${KEY_A}`,
      creators: ['Ada Example'],
      date: '2024',
      doi: `10.1/${KEY_A}`,
      collections: ['COLL0001'],
      tags: ['method'],
      version: 7,
    })
  })

  it('defaults to 25 items and passes the filters through', async () => {
    const searchItems = vi.fn(async () => ({ items: [], nextStart: null }))
    await searchZoteroItems(reader({ searchItems }), { collection_key: 'COLL0001', item_type: 'dataset', trashed: true }, [])
    expect(searchItems).toHaveBeenCalledWith({
      query: undefined,
      collectionKey: 'COLL0001',
      tag: undefined,
      itemType: 'dataset',
      trashed: true,
      limit: 25,
      start: 0,
    })
  })

  it('lets an unreachable library throw', async () => {
    const lib = reader({ searchItems: vi.fn(async () => Promise.reject(new Error('Zotero API error: 503'))) })
    await expect(searchZoteroItems(lib, {}, [])).rejects.toThrow(/503/)
  })
})

describe('reading one item', () => {
  it('returns all fields, notes and the linked node', async () => {
    const lib = reader({
      getItem: vi.fn(async () => apiItem(KEY_A, { abstractNote: 'Abstract', publisher: 'Example Press' })),
      getChildNotes: vi.fn(async () => [{ key: KEY_B, note: '<p>n</p>' }]),
    })
    const item = await getZoteroItem(lib, KEY_A, [linkedNode('n1', KEY_A)])
    expect(item.node_id).toBe('n1')
    expect(item.fields).toMatchObject({ abstractNote: 'Abstract', publisher: 'Example Press' })
    expect(item.notes).toEqual([{ key: KEY_B, note: '<p>n</p>' }])
  })
})

describe('listing collections', () => {
  it('gives key, name and parent key', async () => {
    const lib = reader({
      getCollections: vi.fn(async () => [
        { key: 'C1', version: 1, data: { key: 'C1', name: 'Papers', parentCollection: false as const } },
        { key: 'C2', version: 1, data: { key: 'C2', name: 'Data', parentCollection: 'C1' } },
      ]),
    })
    expect(await listZoteroCollections(lib)).toEqual([
      { key: 'C1', name: 'Papers', parent_key: null },
      { key: 'C2', name: 'Data', parent_key: 'C1' },
    ])
  })
})

describe('importing items as citation nodes', () => {
  function deps(nodes: Node[]) {
    let n = 0
    const createNode = vi.fn(async (_data: CreateNodeInput) => ({ id: `new${++n}` }) as Node)
    return { nodes, createNode }
  }

  it('creates a citation node per item, with key and item type in its frontmatter', async () => {
    const d = deps([])
    const result = await importZoteroItems([apiItem(KEY_A, { itemType: 'dataset' })], d)

    expect(result).toEqual({ created: 1, node_ids: ['new1'], already_present: [], errors: [] })
    const input = d.createNode.mock.calls[0][0]
    expect(input).toMatchObject({ title: `Title ${KEY_A}`, node_type: 'citation' })
    expect(input.markdown_content).toMatch(new RegExp(`zotero_key: ${KEY_A}`))
    expect(input.markdown_content).toMatch(/type: dataset/)
  })

  it('skips an item already on a node of the workspace and names that node', async () => {
    const d = deps([linkedNode('n1', KEY_A)])
    const result = await importZoteroItems([apiItem(KEY_A), apiItem(KEY_B)], d)

    expect(d.createNode).toHaveBeenCalledTimes(1)
    expect(result.created).toBe(1)
    expect(result.already_present).toEqual([{ key: KEY_A, node_id: 'n1' }])
  })

  it('does not create the same item twice within one import', async () => {
    const d = deps([])
    const result = await importZoteroItems([apiItem(KEY_A), apiItem(KEY_A)], d)
    expect(d.createNode).toHaveBeenCalledTimes(1)
    expect(result.already_present).toEqual([{ key: KEY_A, node_id: 'new1' }])
  })

  it('reports a node that could not be created and goes on', async () => {
    const createNode = vi
      .fn()
      .mockRejectedValueOnce(new Error('disk full'))
      .mockResolvedValueOnce({ id: 'new2' })
    const result = await importZoteroItems([apiItem(KEY_A), apiItem(KEY_B)], { nodes: [], createNode })
    expect(result.created).toBe(1)
    expect(result.errors).toEqual([`Title ${KEY_A}: disk full`])
  })

  it('places the nodes in a grid from the given point', async () => {
    const d = deps([])
    await importZoteroItems([apiItem(KEY_A), apiItem(KEY_B)], d, { x: 500, y: 600 })
    expect(d.createNode.mock.calls[0][0]).toMatchObject({ canvas_x: 500, canvas_y: 600 })
    expect(d.createNode.mock.calls[1][0].canvas_x).toBeGreaterThan(500)
  })
})

describe('importing from the library', () => {
  it('fetches the named items', async () => {
    const lib = reader()
    const result = await importFromZotero(lib, { keys: [KEY_A] }, { nodes: [], createNode: vi.fn(async () => ({ id: 'n' }) as Node) })
    expect(lib.getItemsByKey).toHaveBeenCalledWith([KEY_A])
    expect(result.created).toBe(1)
  })

  it('fetches a collection', async () => {
    const lib = reader({ getCollectionItems: vi.fn(async () => [apiItem(KEY_A)]) })
    await importFromZotero(lib, { collection_key: 'COLL0001' }, { nodes: [], createNode: vi.fn(async () => ({ id: 'n' }) as Node) })
    expect(lib.getCollectionItems).toHaveBeenCalledWith('COLL0001')
  })

  it('fetches the whole library when asked for all items', async () => {
    const lib = reader({ getItems: vi.fn(async () => [apiItem(KEY_A)]) })
    await importFromZotero(lib, { all: true }, { nodes: [], createNode: vi.fn(async () => ({ id: 'n' }) as Node) })
    expect(lib.getItems).toHaveBeenCalled()
  })

  it('creates nothing when the library cannot be read', async () => {
    const createNode = vi.fn()
    const lib = reader({ getItemsByKey: vi.fn(async () => Promise.reject(new Error('Zotero API error: 403'))) })
    await expect(importFromZotero(lib, { keys: [KEY_A] }, { nodes: [], createNode })).rejects.toThrow(/403/)
    expect(createNode).not.toHaveBeenCalled()
  })
})
