/**
 * Changing the Zotero library: items, tags, collections, notes and the trash.
 *
 * The application creates one manager with its toast function and hands it to
 * the library browser, the MCP tools and the in-app agent tools, so every
 * write is checked and reported the same way
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 *
 * Every change to an existing object is sent with the version it was read at;
 * Zotero refuses it when the object changed since, and that is reported as a
 * conflict instead of overwriting the other change.
 */
import { isZoteroKey, ZoteroConflictError, type ZoteroApiCollection, type ZoteroApiItem } from './zoteroApi'
import { createZoteroItem, ZoteroInputError, type ZoteroCreateResult, type ZoteroLibraryClient } from './zoteroLibrary'

/** What the manager needs from the Zotero Web API */
export interface ZoteroManageClient
  extends Pick<ZoteroLibraryClient, 'getItem' | 'getLibraryIndex' | 'getItemTemplate' | 'createItem'> {
  patchItem: (key: string, patch: Record<string, unknown>, version: number) => Promise<void>
  createNote: (parentKey: string, note: string) => Promise<string>
  createCollection: (name: string, parentKey: string | null) => Promise<string>
  getCollection: (key: string) => Promise<ZoteroApiCollection>
  updateCollection: (key: string, data: { name?: string; parentCollection?: string | false }, version: number) => Promise<void>
  deleteCollection: (key: string, version: number) => Promise<void>
}

export type ZoteroNotify = (message: string, type: 'success' | 'info' | 'warning' | 'error') => void

/** What a change to several items came to, per item key */
export interface ZoteroItemWriteResult {
  changed: string[]
  /** Items that already were as asked, so nothing was sent */
  unchanged: string[]
  /** Items changed elsewhere since they were read; nothing was saved for them */
  conflicts: string[]
  failed: Array<{ key: string; error: string }>
}

export interface ZoteroManager {
  createItem: (itemType: string, fields: Record<string, unknown>) => Promise<ZoteroCreateResult>
  updateItem: (key: string, fields: Record<string, unknown>, version?: number) => Promise<ZoteroItemWriteResult>
  addTags: (keys: string[], tags: string[]) => Promise<ZoteroItemWriteResult>
  removeTags: (keys: string[], tags: string[]) => Promise<ZoteroItemWriteResult>
  addToCollection: (keys: string[], collectionKey: string) => Promise<ZoteroItemWriteResult>
  removeFromCollection: (keys: string[], collectionKey: string) => Promise<ZoteroItemWriteResult>
  trashItems: (keys: string[]) => Promise<ZoteroItemWriteResult>
  restoreItems: (keys: string[]) => Promise<ZoteroItemWriteResult>
  addNote: (itemKey: string, text: string) => Promise<{ key: string }>
  createCollection: (name: string, parentKey: string | null) => Promise<{ key: string }>
  renameCollection: (key: string, change: { name?: string; parentKey?: string | null }) => Promise<{ key: string }>
  deleteCollection: (key: string) => Promise<{ key: string }>
}

/** Fields Zotero manages itself, never sent as a change */
const MANAGED_FIELDS = ['key', 'version']

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Plain text as the HTML Zotero stores notes in: a paragraph per blank-line-separated block */
export function noteHtml(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export function createZoteroManager(client: ZoteroManageClient, notify?: ZoteroNotify): ZoteroManager {
  function report(action: string, result: ZoteroItemWriteResult) {
    const conflicts = result.conflicts.length
    const text = `Zotero: ${action.replace('{n}', String(result.changed.length))}`
    if (conflicts > 0) notify?.(`${text}, ${conflicts} changed elsewhere and not saved`, 'warning')
    else if (result.changed.length > 0 || result.failed.length === 0) notify?.(text, 'success')
    if (result.failed.length > 0) notify?.(`${result.failed[0].key}: ${result.failed[0].error}`, 'error')
  }

  /**
   * Change items one by one: read each, work out the change from what it
   * holds now, and send only that with the version just read.
   */
  async function modifyItems(
    keys: string[],
    change: (item: ZoteroApiItem) => Record<string, unknown> | null
  ): Promise<ZoteroItemWriteResult> {
    const result: ZoteroItemWriteResult = { changed: [], unchanged: [], conflicts: [], failed: [] }
    for (const key of keys) {
      try {
        const item = await client.getItem(key)
        const patch = change(item)
        if (!patch) {
          result.unchanged.push(key)
          continue
        }
        await client.patchItem(key, patch, item.version ?? 0)
        result.changed.push(key)
      } catch (e) {
        if (e instanceof ZoteroConflictError) result.conflicts.push(key)
        else result.failed.push({ key, error: message(e) })
      }
    }
    return result
  }

  async function itemWrite(
    action: string,
    keys: string[],
    change: (item: ZoteroApiItem) => Record<string, unknown> | null
  ): Promise<ZoteroItemWriteResult> {
    const result = await modifyItems(keys, change)
    report(action, result)
    return result
  }

  const tagsOf = (item: ZoteroApiItem) => (item.tags ?? []).map(t => t.tag)

  return {
    async createItem(itemType, fields) {
      const result = await createZoteroItem(client, itemType, fields)
      const title = typeof fields.title === 'string' && fields.title ? fields.title : itemType
      if (result.created) notify?.(`Zotero: created "${title}"`, 'success')
      else notify?.(`Zotero: not created, the DOI is already in the library as ${result.duplicate_of}`, 'info')
      return result
    },

    async updateItem(key, fields, version) {
      const patch = Object.fromEntries(Object.entries(fields).filter(([name]) => !MANAGED_FIELDS.includes(name)))
      const result: ZoteroItemWriteResult = { changed: [], unchanged: [], conflicts: [], failed: [] }
      try {
        const base = version ?? (await client.getItem(key)).version ?? 0
        await client.patchItem(key, patch, base)
        result.changed.push(key)
      } catch (e) {
        if (e instanceof ZoteroConflictError) result.conflicts.push(key)
        else result.failed.push({ key, error: message(e) })
      }
      report('updated {n} item(s)', result)
      return result
    },

    addTags: (keys, tags) =>
      itemWrite('tagged {n} item(s)', keys, item => {
        const have = tagsOf(item)
        const add = tags.filter(t => !have.includes(t))
        return add.length === 0 ? null : { tags: [...have, ...add].map(tag => ({ tag })) }
      }),

    removeTags: (keys, tags) =>
      itemWrite('removed tags from {n} item(s)', keys, item => {
        const have = tagsOf(item)
        const keep = have.filter(t => !tags.includes(t))
        return keep.length === have.length ? null : { tags: keep.map(tag => ({ tag })) }
      }),

    addToCollection: (keys, collectionKey) =>
      itemWrite('filed {n} item(s) in the collection', keys, item => {
        const have = item.collections ?? []
        return have.includes(collectionKey) ? null : { collections: [...have, collectionKey] }
      }),

    removeFromCollection: (keys, collectionKey) =>
      itemWrite('took {n} item(s) out of the collection', keys, item => {
        const have = item.collections ?? []
        return have.includes(collectionKey) ? { collections: have.filter(c => c !== collectionKey) } : null
      }),

    trashItems: keys => itemWrite('moved {n} item(s) to the trash', keys, () => ({ deleted: 1 })),

    restoreItems: keys => itemWrite('restored {n} item(s) from the trash', keys, () => ({ deleted: 0 })),

    async addNote(itemKey, text) {
      const key = await client.createNote(itemKey, noteHtml(text))
      notify?.(`Zotero: added a note to ${itemKey}`, 'success')
      return { key }
    },

    async createCollection(name, parentKey) {
      const key = await client.createCollection(name, parentKey)
      notify?.(`Zotero: created collection "${name}"`, 'success')
      return { key }
    },

    async renameCollection(key, change) {
      const collection = await client.getCollection(key)
      const data: { name?: string; parentCollection?: string | false } = {}
      if (change.name !== undefined) data.name = change.name
      if (change.parentKey !== undefined) data.parentCollection = change.parentKey === null ? false : change.parentKey
      await client.updateCollection(key, data, collection.version)
      notify?.(`Zotero: changed collection "${change.name ?? collection.data.name}"`, 'success')
      return { key }
    },

    async deleteCollection(key) {
      const collection = await client.getCollection(key)
      await client.deleteCollection(key, collection.version)
      notify?.(`Zotero: deleted collection "${collection.data.name}"`, 'success')
      return { key }
    },
  }
}

// Reading tool arguments. Both agent surfaces use these, so a request is
// refused for the same reasons wherever it comes from.

function requireKey(args: Record<string, unknown>, name: string): string {
  const value = args[name]
  if (!isZoteroKey(value)) throw new ZoteroInputError(`${name} (a Zotero key) required`)
  return value
}

function requireKeys(args: Record<string, unknown>, name: string): string[] {
  const value = args[name]
  if (!Array.isArray(value) || value.length === 0 || !value.every(isZoteroKey)) {
    throw new ZoteroInputError(`${name} (a non-empty array of Zotero keys) required`)
  }
  return value as string[]
}

function requireText(args: Record<string, unknown>, name: string): string {
  const value = args[name]
  if (typeof value !== 'string' || !value.trim()) throw new ZoteroInputError(`${name} (non-empty text) required`)
  return value
}

function requireStrings(args: Record<string, unknown>, name: string): string[] {
  const value = args[name]
  if (!Array.isArray(value) || value.length === 0 || !value.every(v => typeof v === 'string' && v.trim())) {
    throw new ZoteroInputError(`${name} (a non-empty array of text) required`)
  }
  return value as string[]
}

function requireFields(args: Record<string, unknown>): Record<string, unknown> {
  const fields = args.fields
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) {
    throw new ZoteroInputError('fields (an object of Zotero fields) required')
  }
  return fields as Record<string, unknown>
}

/** A parent collection: a key, null for the top level, or undefined when not given */
function optionalParent(args: Record<string, unknown>): string | null | undefined {
  if (!('parent_key' in args) || args.parent_key === undefined) return undefined
  if (args.parent_key === null) return null
  return requireKey(args, 'parent_key')
}

/**
 * The write tools, by name: each reads its arguments and calls the manager.
 * Throws ZoteroInputError for arguments that do not describe a request.
 */
export const ZOTERO_WRITE_TOOLS: Record<string, (manager: ZoteroManager, args: Record<string, unknown>) => Promise<unknown>> = {
  zotero_create_item: (m, args) => {
    const itemType = args.item_type
    if (typeof itemType !== 'string' || !itemType) throw new ZoteroInputError('item_type required')
    return m.createItem(itemType, requireFields(args))
  },
  zotero_update_item: (m, args) => {
    const version = args.version
    if (version !== undefined && (typeof version !== 'number' || !Number.isInteger(version) || version < 0)) {
      throw new ZoteroInputError('version must be a non-negative integer')
    }
    return m.updateItem(requireKey(args, 'key'), requireFields(args), version as number | undefined)
  },
  zotero_add_tags: (m, args) => m.addTags(requireKeys(args, 'item_keys'), requireStrings(args, 'tags')),
  zotero_remove_tags: (m, args) => m.removeTags(requireKeys(args, 'item_keys'), requireStrings(args, 'tags')),
  zotero_add_to_collection: (m, args) =>
    m.addToCollection(requireKeys(args, 'item_keys'), requireKey(args, 'collection_key')),
  zotero_remove_from_collection: (m, args) =>
    m.removeFromCollection(requireKeys(args, 'item_keys'), requireKey(args, 'collection_key')),
  zotero_create_collection: (m, args) => m.createCollection(requireText(args, 'name'), optionalParent(args) ?? null),
  zotero_rename_collection: (m, args) => {
    const name = args.name === undefined ? undefined : requireText(args, 'name')
    const parentKey = optionalParent(args)
    if (name === undefined && parentKey === undefined) throw new ZoteroInputError('name or parent_key required')
    const change: { name?: string; parentKey?: string | null } = {}
    if (name !== undefined) change.name = name
    if (parentKey !== undefined) change.parentKey = parentKey
    return m.renameCollection(requireKey(args, 'key'), change)
  },
  zotero_delete_collection: (m, args) => m.deleteCollection(requireKey(args, 'key')),
  zotero_add_note: (m, args) => m.addNote(requireKey(args, 'item_key'), requireText(args, 'text')),
  zotero_trash_items: (m, args) => m.trashItems(requireKeys(args, 'item_keys')),
  zotero_restore_items: (m, args) => m.restoreItems(requireKeys(args, 'item_keys')),
}
