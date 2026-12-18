/**
 * Zotero Web API client
 *
 * Reads the personal library on zotero.org and adds items to it. Nothing is
 * synchronised (PRODUCT_DESIGN.md > Zotero Integration).
 */
import { zoteroStorage } from './storage'
import { httpFetch } from '../llm/providers/http'

// Zotero API types
export interface ZoteroApiCollection {
  key: string
  version: number
  data: {
    key: string
    name: string
    parentCollection: string | false
  }
}

export interface ZoteroApiItem {
  key?: string
  version?: number
  itemType: string
  title: string
  creators?: Array<{
    creatorType: string
    firstName?: string
    lastName?: string
    name?: string
  }>
  date?: string
  DOI?: string
  url?: string
  abstractNote?: string
  publicationTitle?: string
  volume?: string
  issue?: string
  pages?: string
  publisher?: string
  /** Free-text field; Zotero reads `DOI: ...` lines in it for types without a DOI field */
  extra?: string
  collections?: string[]
  tags?: Array<{ tag: string }>
}

/** A child note of an item; `note` is the HTML Zotero stores */
export interface ZoteroApiNote {
  key: string
  note: string
}

/** Filters for a search of the library (PRODUCT_DESIGN.md > Zotero library tools) */
export interface ZoteroSearchFilters {
  /** Matched against title, creators and year */
  query?: string
  collectionKey?: string
  tag?: string
  itemType?: string
  /** List the trash instead of the library */
  trashed?: boolean
  limit?: number
  start?: number
}

export interface ZoteroSearchPage {
  items: ZoteroApiItem[]
  /** Where the next page starts, or null when this page was the last */
  nextStart: number | null
}

/** Zotero object keys are eight characters from this alphabet */
const KEY_PATTERN = /^[A-Z0-9]{8}$/

/** Whether a value has the form of a Zotero item or collection key */
export function isZoteroKey(value: unknown): value is string {
  return typeof value === 'string' && KEY_PATTERN.test(value)
}

/**
 * Refuse a key that is not a Zotero key before it is put into a URL path.
 */
function checkKey(key: string): string {
  if (!isZoteroKey(key)) {
    throw new Error(`Not a Zotero key: ${String(key)}`)
  }
  return key
}

/**
 * The Zotero item types a reference can have: the Zotero schema's types
 * without `note` and `attachment`, which are not references.
 */
export const ZOTERO_ITEM_TYPES = [
  'artwork', 'audioRecording', 'bill', 'blogPost', 'book', 'bookSection', 'case', 'computerProgram',
  'conferencePaper', 'dataset', 'dictionaryEntry', 'document', 'email', 'encyclopediaArticle', 'film',
  'forumPost', 'hearing', 'instantMessage', 'interview', 'journalArticle', 'letter', 'magazineArticle',
  'manuscript', 'map', 'newspaperArticle', 'patent', 'podcast', 'preprint', 'presentation',
  'radioBroadcast', 'report', 'standard', 'statute', 'thesis', 'tvBroadcast', 'videoRecording', 'webpage',
] as const

export function isZoteroItemType(value: unknown): value is string {
  return typeof value === 'string' && (ZOTERO_ITEM_TYPES as readonly string[]).includes(value)
}

/** The DOIs and keys of the items in the library, for duplicate checks */
export interface ZoteroLibraryIndex {
  /** DOI to the key of the item carrying it */
  dois: Map<string, string>
  keys: Set<string>
}

/** Largest page the Zotero Web API returns */
const MAX_PAGE = 100
/** Most keys one itemKey request accepts */
const MAX_KEYS_PER_REQUEST = 50

/**
 * Zotero refused a write because the object changed since the version it was
 * based on (HTTP 412). The caller reads it again and retries.
 */
export class ZoteroConflictError extends Error {
  constructor(public readonly key: string) {
    super(`${key} was changed elsewhere since it was read; read it again and retry`)
    this.name = 'ZoteroConflictError'
  }
}

export interface ZoteroApiError {
  error: string
  message?: string
}

/**
 * Zotero Web API client
 */
export class ZoteroWebApi {
  private baseUrl = 'https://api.zotero.org'

  /**
   * Get configured User ID
   */
  get userId(): string {
    return zoteroStorage.getUserId()
  }

  /**
   * Get configured API Key
   */
  get apiKey(): string {
    return zoteroStorage.getApiKey()
  }

  /**
   * Check if API is configured
   */
  get isConfigured(): boolean {
    return zoteroStorage.isConfigured()
  }

  /**
   * Make authenticated request to Zotero API
   */
  private async request<T>(
    method: string,
    endpoint: string,
    body?: unknown,
    options: { version?: number; objectKey?: string } = {}
  ): Promise<T> {
    if (!this.isConfigured) {
      throw new Error('Zotero API not configured. Please add User ID and API Key in settings.')
    }

    // Validate userId is numeric (Zotero user IDs are always integers)
    if (!/^\d+$/.test(this.userId)) {
      throw new Error('Invalid Zotero User ID. User ID must be numeric.')
    }

    const url = `${this.baseUrl}/users/${encodeURIComponent(this.userId)}${endpoint}`
    const headers: HeadersInit = {
      'Zotero-API-Key': this.apiKey,
      'Zotero-API-Version': '3',
    }

    if (body) {
      headers['Content-Type'] = 'application/json'
    }
    if (options.version !== undefined) {
      headers['If-Unmodified-Since-Version'] = String(options.version)
    }

    const response = await httpFetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })

    if (response.status === 412) {
      throw new ZoteroConflictError(options.objectKey ?? endpoint)
    }

    if (!response.ok) {
      let errorMessage = `Zotero API error: ${response.status}`
      try {
        const errorData = await response.json() as ZoteroApiError
        if (errorData.message) {
          errorMessage = errorData.message
        }
      } catch {
        // Ignore JSON parse errors
      }
      throw new Error(errorMessage)
    }

    // Handle empty responses
    const text = await response.text()
    if (!text) return {} as T

    return JSON.parse(text) as T
  }

  /**
   * Test API connection
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.request<ZoteroApiCollection[]>('GET', '/collections?limit=1')
      return true
    } catch {
      return false
    }
  }

  /**
   * Get every collection of the library, page by page: one request returned
   * the first 25 (PRODUCT_DESIGN.md > Zotero Integration)
   */
  async getCollections(): Promise<ZoteroApiCollection[]> {
    return this.requestAllPages<ZoteroApiCollection>('/collections?format=json')
  }

  /**
   * Fetch every page of a paginated list endpoint.
   *
   * The Zotero Web API returns at most 25 items per request unless a `limit`
   * is given (max 100), so a single request silently truncates any library or
   * collection with more than 25 items. `endpoint` must already contain a
   * query string (this appends `&limit=&start=`).
   */
  private async requestAllPages<T>(endpoint: string): Promise<T[]> {
    const all: T[] = []
    let start = 0
    const limit = 100

    for (;;) {
      const page = await this.request<T[]>(
        'GET',
        `${endpoint}&limit=${limit}&start=${start}`
      )
      all.push(...page)
      if (page.length < limit) break
      start += limit
    }

    return all
  }

  /**
   * Get items in a collection
   */
  async getCollectionItems(collectionKey: string): Promise<ZoteroApiItem[]> {
    const response = await this.requestAllPages<{ key: string; data: ZoteroApiItem }>(
      `/collections/${checkKey(collectionKey)}/items?itemType=-attachment&format=json`
    )
    return transformApiItems(response)
  }

  /**
   * Get all library items (top-level, no attachments)
   */
  async getItems(): Promise<ZoteroApiItem[]> {
    const response = await this.requestAllPages<{ key: string; data: ZoteroApiItem }>(
      '/items/top?itemType=-attachment&format=json'
    )
    return transformApiItems(response)
  }

  /**
   * Index the DOIs and keys of the library's top-level items, for duplicate
   * checking.
   *
   * Throws when the library could not be read. An empty index means the
   * library was read and holds nothing, which the caller treats as "nothing
   * is a duplicate" - so returning it on a failure created duplicates silently
   * (PRODUCT_DESIGN.md > Lookups that cannot be made).
   */
  async getLibraryIndex(): Promise<ZoteroLibraryIndex> {
    const index: ZoteroLibraryIndex = { dois: new Map(), keys: new Set() }
    const items = await this.requestAllPages<{ key: string; data: ZoteroApiItem }>(
      '/items/top?itemType=-attachment&format=json'
    )
    for (const item of items) {
      index.keys.add(item.key)
      if (item.data?.DOI) index.dois.set(item.data.DOI, item.key)
    }
    return index
  }

  private templates = new Map<string, ZoteroApiItem>()

  /**
   * The empty item of a type, naming every field the type has and its
   * primary creator role. Read once per type; the schema does not change
   * while the app runs.
   */
  async getItemTemplate(itemType: string): Promise<ZoteroApiItem> {
    if (!isZoteroItemType(itemType)) throw new Error(`Not a Zotero item type: ${itemType}`)
    const cached = this.templates.get(itemType)
    if (cached) return structuredClone(cached)
    const response = await httpFetch(`${this.baseUrl}/items/new?itemType=${encodeURIComponent(itemType)}`, {
      method: 'GET',
      headers: { 'Zotero-API-Version': '3' },
    })
    if (!response.ok) throw new Error(`Zotero API error: ${response.status}`)
    const template = JSON.parse(await response.text()) as ZoteroApiItem
    this.templates.set(itemType, template)
    return structuredClone(template)
  }

  /**
   * Search the top-level items of the library, a collection, or the trash.
   *
   * Standalone notes are left out: they are not references. Throws when the
   * library cannot be read (PRODUCT_DESIGN.md > Lookups that cannot be made).
   */
  async searchItems(filters: ZoteroSearchFilters): Promise<ZoteroSearchPage> {
    const limit = Math.min(Math.max(1, filters.limit ?? 25), MAX_PAGE)
    const start = Math.max(0, filters.start ?? 0)
    const path = filters.trashed
      ? '/items/trash'
      : filters.collectionKey
        ? `/collections/${checkKey(filters.collectionKey)}/items/top`
        : '/items/top'
    const params = new URLSearchParams({ format: 'json', limit: String(limit), start: String(start) })
    params.set('itemType', filters.itemType || '-attachment')
    if (filters.query) {
      params.set('q', filters.query)
      params.set('qmode', 'titleCreatorYear')
    }
    if (filters.tag) params.set('tag', filters.tag)

    const page = await this.request<Array<{ key: string; data: ZoteroApiItem }>>('GET', `${path}?${params}`)
    return {
      items: transformApiItems(page).filter(item => item.itemType !== 'note'),
      nextStart: page.length === limit ? start + limit : null,
    }
  }

  /**
   * Read one item with its version.
   */
  async getItem(key: string): Promise<ZoteroApiItem> {
    const response = await this.request<{ key: string; version: number; data: ZoteroApiItem }>(
      'GET',
      `/items/${checkKey(key)}?format=json`
    )
    return { ...response.data, key: response.key, version: response.version }
  }

  /**
   * Read the child notes of an item.
   */
  async getChildNotes(key: string): Promise<ZoteroApiNote[]> {
    const children = await this.request<Array<{ key: string; data: { itemType: string; note?: string } }>>(
      'GET',
      `/items/${checkKey(key)}/children?format=json`
    )
    return children.filter(c => c.data.itemType === 'note').map(c => ({ key: c.key, note: c.data.note ?? '' }))
  }

  /**
   * Read items by key, in requests of at most 50 keys.
   */
  async getItemsByKey(keys: string[]): Promise<ZoteroApiItem[]> {
    keys.forEach(checkKey)
    const items: ZoteroApiItem[] = []
    for (let i = 0; i < keys.length; i += MAX_KEYS_PER_REQUEST) {
      const chunk = keys.slice(i, i + MAX_KEYS_PER_REQUEST)
      const page = await this.request<Array<{ key: string; data: ZoteroApiItem }>>(
        'GET',
        `/items?format=json&itemKey=${chunk.join(',')}&limit=${MAX_KEYS_PER_REQUEST}`
      )
      items.push(...transformApiItems(page))
    }
    return items
  }

  /**
   * Create objects with one POST and return the key of the first, or throw
   * the reason Zotero gave for refusing it.
   */
  private async createObject(endpoint: string, object: unknown): Promise<string> {
    const response = await this.request<{
      successful: Record<string, { key: string }>
      failed: Record<string, { message: string }>
    }>('POST', endpoint, [object])
    const successKeys = Object.keys(response.successful || {})
    if (successKeys.length > 0) return response.successful[successKeys[0]].key
    const failedKeys = Object.keys(response.failed || {})
    if (failedKeys.length > 0) throw new Error(response.failed[failedKeys[0]].message)
    throw new Error('Unknown error creating a Zotero object')
  }

  /**
   * Create a new item in Zotero
   */
  async createItem(item: ZoteroApiItem): Promise<string> {
    return this.createObject('/items', item)
  }

  /**
   * Change the given fields of an item, refused with ZoteroConflictError when
   * the item changed since `version`.
   */
  async patchItem(key: string, patch: Record<string, unknown>, version: number): Promise<void> {
    await this.request('PATCH', `/items/${checkKey(key)}`, patch, { version, objectKey: key })
  }

  /** Create a child note under an item; `note` is HTML */
  async createNote(parentKey: string, note: string): Promise<string> {
    return this.createObject('/items', { itemType: 'note', parentItem: checkKey(parentKey), note })
  }

  /** Create a collection, at the top level when `parentKey` is null */
  async createCollection(name: string, parentKey: string | null): Promise<string> {
    return this.createObject('/collections', { name, parentCollection: parentKey === null ? false : checkKey(parentKey) })
  }

  /** Read one collection with its version */
  async getCollection(key: string): Promise<ZoteroApiCollection> {
    return this.request<ZoteroApiCollection>('GET', `/collections/${checkKey(key)}`)
  }

  /** Rename or move a collection, refused when it changed since `version` */
  async updateCollection(
    key: string,
    data: { name?: string; parentCollection?: string | false },
    version: number
  ): Promise<void> {
    if (typeof data.parentCollection === 'string') checkKey(data.parentCollection)
    await this.request('PATCH', `/collections/${checkKey(key)}`, data, { version, objectKey: key })
  }

  /** Delete a collection and its subcollections; its items stay in the library */
  async deleteCollection(key: string, version: number): Promise<void> {
    await this.request('DELETE', `/collections/${checkKey(key)}`, undefined, { version, objectKey: key })
  }
}

/**
 * Transform API response items to ZoteroApiItem array
 * Filters out attachments and unwraps the data property
 */
function transformApiItems(
  response: Array<{ key: string; data: ZoteroApiItem }>
): ZoteroApiItem[] {
  return response
    .filter(item => item.data && item.data.itemType !== 'attachment')
    .map(item => ({ ...item.data, key: item.key || item.data.key }))
}

// Singleton instance
export const zoteroApi = new ZoteroWebApi()
