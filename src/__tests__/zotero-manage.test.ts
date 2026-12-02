/**
 * Managing the Zotero library: fields, tags, collections, notes and the trash
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 *
 * Every change to an existing object is sent with the version it was read at,
 * so a change made elsewhere in the meantime is reported, never overwritten.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/storage', () => ({
  zoteroStorage: { getUserId: () => '12345', getApiKey: () => 'test-key', isConfigured: () => true },
}))

import { ZoteroWebApi, ZoteroConflictError, type ZoteroApiItem } from '../lib/zoteroApi'
import { createZoteroManager, noteHtml, type ZoteroManageClient } from '../lib/zoteroManage'

const KEY_A = 'AAAA1111'
const KEY_B = 'BBBB2222'
const COLL = 'COLL0001'

function stored(key: string, extra: Partial<ZoteroApiItem> = {}): ZoteroApiItem {
  return { key, version: 5, itemType: 'journalArticle', title: key, tags: [{ tag: 'soil' }], collections: [COLL], ...extra }
}

function client(overrides: Partial<ZoteroManageClient> = {}): ZoteroManageClient {
  return {
    getItem: vi.fn(async (key: string) => stored(key)),
    patchItem: vi.fn(async () => {}),
    createNote: vi.fn(async () => 'NOTEKEY1'),
    createCollection: vi.fn(async () => 'NEWCOLL1'),
    getCollection: vi.fn(async (key: string) => ({ key, version: 9, data: { key, name: 'Old', parentCollection: false as const } })),
    updateCollection: vi.fn(async () => {}),
    deleteCollection: vi.fn(async () => {}),
    getLibraryIndex: vi.fn(async () => ({ dois: new Map<string, string>(), keys: new Set<string>() })),
    getItemTemplate: vi.fn(async (type: string) => ({ itemType: type, title: '', creators: [{ creatorType: 'author' }] })),
    createItem: vi.fn(async () => 'NEWKEY01'),
    ...overrides,
  } as ZoteroManageClient
}

describe('changing items', () => {
  it('adds tags, keeping the others, with the version just read', async () => {
    const lib = client()
    const result = await createZoteroManager(lib).addTags([KEY_A], ['method', 'soil'])
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { tags: [{ tag: 'soil' }, { tag: 'method' }] }, 5)
    expect(result).toEqual({ changed: [KEY_A], unchanged: [], conflicts: [], failed: [] })
  })

  it('reports an item that already has the tags as unchanged, without writing', async () => {
    const lib = client()
    const result = await createZoteroManager(lib).addTags([KEY_A], ['soil'])
    expect(lib.patchItem).not.toHaveBeenCalled()
    expect(result.unchanged).toEqual([KEY_A])
  })

  it('removes tags', async () => {
    const lib = client()
    await createZoteroManager(lib).removeTags([KEY_A], ['soil'])
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { tags: [] }, 5)
  })

  it('files items in a collection and takes them out', async () => {
    const lib = client()
    const manager = createZoteroManager(lib)
    await manager.addToCollection([KEY_A], 'COLL0002')
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { collections: [COLL, 'COLL0002'] }, 5)
    await manager.removeFromCollection([KEY_A], COLL)
    expect(lib.patchItem).toHaveBeenLastCalledWith(KEY_A, { collections: [] }, 5)
  })

  it('moves items to the trash and back', async () => {
    const lib = client()
    const manager = createZoteroManager(lib)
    await manager.trashItems([KEY_A])
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { deleted: 1 }, 5)
    vi.mocked(lib.getItem).mockResolvedValueOnce(stored(KEY_A, { deleted: 1 } as Partial<ZoteroApiItem>))
    await manager.restoreItems([KEY_A])
    expect(lib.patchItem).toHaveBeenLastCalledWith(KEY_A, { deleted: 0 }, 5)
  })

  it('sets fields against the version the caller read', async () => {
    const lib = client()
    const result = await createZoteroManager(lib).updateItem(KEY_A, { title: 'New title' }, 3)
    expect(lib.getItem).not.toHaveBeenCalled()
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { title: 'New title' }, 3)
    expect(result.changed).toEqual([KEY_A])
  })

  it('reads the current version when the caller gives none', async () => {
    const lib = client()
    await createZoteroManager(lib).updateItem(KEY_A, { title: 'New title' })
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { title: 'New title' }, 5)
  })

  it('never sends key or version as fields', async () => {
    const lib = client()
    await createZoteroManager(lib).updateItem(KEY_A, { title: 'T', key: 'ZZZZ9999', version: 1 }, 3)
    expect(lib.patchItem).toHaveBeenCalledWith(KEY_A, { title: 'T' }, 3)
  })

  it('reports an item changed elsewhere as a conflict and goes on', async () => {
    const lib = client({
      patchItem: vi.fn(async (key: string) => {
        if (key === KEY_A) throw new ZoteroConflictError(key)
      }),
    })
    const result = await createZoteroManager(lib).trashItems([KEY_A, KEY_B])
    expect(result).toEqual({ changed: [KEY_B], unchanged: [], conflicts: [KEY_A], failed: [] })
  })

  it('reports an item that could not be changed as failed, with the reason', async () => {
    const lib = client({ getItem: vi.fn(async () => Promise.reject(new Error('Zotero API error: 404'))) })
    const result = await createZoteroManager(lib).addTags([KEY_A], ['x'])
    expect(result.failed).toEqual([{ key: KEY_A, error: 'Zotero API error: 404' }])
  })
})

describe('notes', () => {
  it('adds a child note as HTML paragraphs', async () => {
    const lib = client()
    const result = await createZoteroManager(lib).addNote(KEY_A, 'First <point>\n\nSecond & last')
    expect(lib.createNote).toHaveBeenCalledWith(KEY_A, '<p>First &lt;point&gt;</p><p>Second &amp; last</p>')
    expect(result).toEqual({ key: 'NOTEKEY1' })
  })

  it('keeps line breaks inside a paragraph', () => {
    expect(noteHtml('a\nb')).toBe('<p>a<br>b</p>')
  })
})

describe('collections', () => {
  it('creates a collection, at the top or under a parent', async () => {
    const lib = client()
    const manager = createZoteroManager(lib)
    expect(await manager.createCollection('Soil', null)).toEqual({ key: 'NEWCOLL1' })
    expect(lib.createCollection).toHaveBeenCalledWith('Soil', null)
    await manager.createCollection('Water', COLL)
    expect(lib.createCollection).toHaveBeenLastCalledWith('Water', COLL)
  })

  it('renames and moves a collection with the version just read', async () => {
    const lib = client()
    const manager = createZoteroManager(lib)
    await manager.renameCollection(COLL, { name: 'New' })
    expect(lib.updateCollection).toHaveBeenCalledWith(COLL, { name: 'New' }, 9)
    await manager.renameCollection(COLL, { parentKey: null })
    expect(lib.updateCollection).toHaveBeenLastCalledWith(COLL, { parentCollection: false }, 9)
    await manager.renameCollection(COLL, { parentKey: 'COLL0002' })
    expect(lib.updateCollection).toHaveBeenLastCalledWith(COLL, { parentCollection: 'COLL0002' }, 9)
  })

  it('deletes a collection with the version just read', async () => {
    const lib = client()
    await createZoteroManager(lib).deleteCollection(COLL)
    expect(lib.deleteCollection).toHaveBeenCalledWith(COLL, 9)
  })

  it('lets a conflict on a collection throw', async () => {
    const lib = client({ deleteCollection: vi.fn(async () => Promise.reject(new ZoteroConflictError(COLL))) })
    await expect(createZoteroManager(lib).deleteCollection(COLL)).rejects.toBeInstanceOf(ZoteroConflictError)
  })
})

describe('telling the user', () => {
  it('names the action and the number of items changed', async () => {
    const notify = vi.fn()
    await createZoteroManager(client(), notify).addTags([KEY_A, KEY_B], ['method'])
    expect(notify).toHaveBeenCalledWith('Zotero: tagged 2 item(s)', 'success')
  })

  it('warns about conflicts and shows the first failure', async () => {
    const notify = vi.fn()
    const lib = client({
      patchItem: vi.fn(async (key: string) => {
        if (key === KEY_A) throw new ZoteroConflictError(key)
        throw new Error('Zotero API error: 403')
      }),
    })
    await createZoteroManager(lib, notify).trashItems([KEY_A, KEY_B])
    expect(notify).toHaveBeenCalledWith('Zotero: moved 0 item(s) to the trash, 1 changed elsewhere and not saved', 'warning')
    expect(notify).toHaveBeenCalledWith(`${KEY_B}: Zotero API error: 403`, 'error')
  })

  it('tells about created items and collections', async () => {
    const notify = vi.fn()
    const manager = createZoteroManager(client(), notify)
    await manager.createItem('dataset', { title: 'Soil moisture' })
    expect(notify).toHaveBeenCalledWith('Zotero: created "Soil moisture"', 'success')
    await manager.createCollection('Soil', null)
    expect(notify).toHaveBeenCalledWith('Zotero: created collection "Soil"', 'success')
  })

  it('tells when an item was not created because its DOI is there', async () => {
    const notify = vi.fn()
    const lib = client({ getLibraryIndex: vi.fn(async () => ({ dois: new Map([['10.1/x', 'OLDKEY01']]), keys: new Set<string>() })) })
    await createZoteroManager(lib, notify).createItem('dataset', { title: 'x', DOI: '10.1/x' })
    expect(notify).toHaveBeenCalledWith('Zotero: not created, the DOI is already in the library as OLDKEY01', 'info')
  })
})

describe('the Zotero Web API writes', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  const ok = (body: unknown = '', status = 200) => ({ ok: true, status, text: async () => (body === '' ? '' : JSON.stringify(body)) })
  const call = (i = -1) => {
    const [url, init] = fetchMock.mock.calls.at(i)!
    return { url: new URL(url as string), init: init as RequestInit & { headers: Record<string, string> } }
  }

  it('patches an item with its version', async () => {
    fetchMock.mockResolvedValue(ok('', 204))
    await new ZoteroWebApi().patchItem(KEY_A, { title: 'T' }, 7)
    const { url, init } = call()
    expect(url.pathname).toBe(`/users/12345/items/${KEY_A}`)
    expect(init.method).toBe('PATCH')
    expect(init.headers['If-Unmodified-Since-Version']).toBe('7')
    expect(JSON.parse(init.body as string)).toEqual({ title: 'T' })
  })

  it('turns a 412 into a conflict', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 412, json: async () => ({}), text: async () => '' })
    await expect(new ZoteroWebApi().patchItem(KEY_A, { title: 'T' }, 7)).rejects.toBeInstanceOf(ZoteroConflictError)
  })

  it('creates a child note', async () => {
    fetchMock.mockResolvedValue(ok({ successful: { 0: { key: 'NOTEKEY1' } }, failed: {} }))
    expect(await new ZoteroWebApi().createNote(KEY_A, '<p>x</p>')).toBe('NOTEKEY1')
    expect(JSON.parse(call().init.body as string)).toEqual([{ itemType: 'note', parentItem: KEY_A, note: '<p>x</p>' }])
  })

  it('creates, updates and deletes collections', async () => {
    fetchMock.mockResolvedValueOnce(ok({ successful: { 0: { key: 'NEWCOLL1' } }, failed: {} }))
    expect(await new ZoteroWebApi().createCollection('Soil', COLL)).toBe('NEWCOLL1')
    expect(JSON.parse(call().init.body as string)).toEqual([{ name: 'Soil', parentCollection: COLL }])

    fetchMock.mockResolvedValueOnce(ok('', 204))
    await new ZoteroWebApi().updateCollection(COLL, { name: 'New' }, 4)
    expect(call().init.method).toBe('PATCH')
    expect(call().url.pathname).toBe(`/users/12345/collections/${COLL}`)
    expect(call().init.headers['If-Unmodified-Since-Version']).toBe('4')

    fetchMock.mockResolvedValueOnce(ok('', 204))
    await new ZoteroWebApi().deleteCollection(COLL, 4)
    expect(call().init.method).toBe('DELETE')
    expect(call().init.headers['If-Unmodified-Since-Version']).toBe('4')
  })

  it('refuses malformed keys before sending anything', async () => {
    await expect(new ZoteroWebApi().patchItem('../x', {}, 1)).rejects.toThrow(/key/i)
    await expect(new ZoteroWebApi().deleteCollection('nope', 1)).rejects.toThrow(/key/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
