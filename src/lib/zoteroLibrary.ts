/**
 * Reading the Zotero library, importing items from it as citation nodes, and
 * creating items in it.
 *
 * One function per capability, shared by the library browser, the MCP tools
 * and the in-app agent tools, so their rules cannot differ
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 *
 * The library is reached through an injected reader; every read throws when
 * the library cannot be reached, so an empty result always means the library
 * answered with nothing (PRODUCT_DESIGN.md > Lookups that cannot be made).
 */
import {
  isZoteroItemType,
  isZoteroKey,
  type ZoteroLibraryIndex,
  type ZoteroApiCollection,
  type ZoteroApiItem,
  type ZoteroApiNote,
  type ZoteroSearchFilters,
  type ZoteroSearchPage,
} from './zoteroApi'
import { formatCitationAsMarkdown } from './citationFormat'
import { extractCitationMetadata, extractZoteroKey } from './extraction'
import { retryWithBackoff } from './retry'
import type { CreateNodeInput, Node } from '../types'

/** What the library functions need from the Zotero Web API */
export interface ZoteroLibraryClient {
  getLibraryIndex: () => Promise<ZoteroLibraryIndex>
  getItemTemplate: (itemType: string) => Promise<ZoteroApiItem>
  createItem: (item: ZoteroApiItem) => Promise<string>
  getCollections: () => Promise<ZoteroApiCollection[]>
  searchItems: (filters: ZoteroSearchFilters) => Promise<ZoteroSearchPage>
  getItem: (key: string) => Promise<ZoteroApiItem>
  getChildNotes: (key: string) => Promise<ZoteroApiNote[]>
  getItemsByKey: (keys: string[]) => Promise<ZoteroApiItem[]>
  getCollectionItems: (collectionKey: string) => Promise<ZoteroApiItem[]>
  getItems: () => Promise<ZoteroApiItem[]>
}

/** The nodes a search or import is judged against, and how to make new ones */
export interface ZoteroImportTarget {
  /** The nodes of the target workspace */
  nodes: Node[]
  createNode: (data: CreateNodeInput) => Promise<{ id: string }>
}

export interface ZoteroCollectionSummary {
  key: string
  name: string
  parent_key: string | null
}

export interface ZoteroItemSummary {
  key: string
  item_type: string
  title: string
  creators: string[]
  date: string | null
  doi: string | null
  url: string | null
  collections: string[]
  tags: string[]
  version: number | null
  /** The node of the workspace linked to this item by `zotero_key`, or null */
  node_id: string | null
}

export interface ZoteroItemDetail extends ZoteroItemSummary {
  /** Every field Zotero holds for the item, under Zotero's field names */
  fields: Record<string, unknown>
  notes: ZoteroApiNote[]
}

/** Search filters as the tools take them */
export interface ZoteroSearchInput {
  query?: string
  collection_key?: string
  tag?: string
  item_type?: string
  trashed?: boolean
  limit?: number
  start?: number
}

export interface ZoteroImportResult {
  created: number
  node_ids: string[]
  /** Items that already had a node in the workspace, and that node */
  already_present: Array<{ key: string; node_id: string }>
  errors: string[]
}

/** Which items an import fetches: named items, a collection, or the whole library */
export type ZoteroImportSource = { keys: string[] } | { collection_key: string } | { all: true }

export interface ZoteroImportOptions {
  /** Top-left corner of the grid the new nodes are placed in */
  x?: number
  y?: number
  workspaceId?: string
  onProgress?: (current: number, total: number, title: string) => void
}

const NODE_WIDTH = 300
const NODE_HEIGHT = 200
const GRID_GAP = 40
const DEFAULT_PAGE = 25

/** Map from Zotero item key to the id of the node that carries it */
export function linkedNodeIds(nodes: Node[]): Map<string, string> {
  const linked = new Map<string, string>()
  for (const node of nodes) {
    const key = extractZoteroKey(node.markdown_content)
    if (key && !linked.has(key)) linked.set(key, node.id)
  }
  return linked
}

function creatorName(c: NonNullable<ZoteroApiItem['creators']>[number]): string {
  return c.name || [c.firstName, c.lastName].filter(Boolean).join(' ')
}

function summarize(item: ZoteroApiItem, linked: Map<string, string>): ZoteroItemSummary {
  const key = item.key ?? ''
  return {
    key,
    item_type: item.itemType,
    title: item.title || 'Untitled',
    creators: (item.creators ?? []).map(creatorName).filter(Boolean),
    date: item.date || null,
    doi: item.DOI || null,
    url: item.url || null,
    collections: item.collections ?? [],
    tags: (item.tags ?? []).map(t => t.tag),
    version: item.version ?? null,
    node_id: linked.get(key) ?? null,
  }
}

export async function listZoteroCollections(reader: ZoteroLibraryClient): Promise<ZoteroCollectionSummary[]> {
  const collections = await reader.getCollections()
  return collections.map(c => ({
    key: c.key,
    name: c.data.name,
    parent_key: c.data.parentCollection === false ? null : c.data.parentCollection,
  }))
}

export async function searchZoteroItems(
  reader: ZoteroLibraryClient,
  input: ZoteroSearchInput,
  nodes: Node[]
): Promise<{ items: ZoteroItemSummary[]; next_start: number | null }> {
  const page = await reader.searchItems({
    query: input.query,
    collectionKey: input.collection_key,
    tag: input.tag,
    itemType: input.item_type,
    trashed: input.trashed,
    limit: input.limit ?? DEFAULT_PAGE,
    start: input.start ?? 0,
  })
  const linked = linkedNodeIds(nodes)
  return { items: page.items.map(item => summarize(item, linked)), next_start: page.nextStart }
}

export async function getZoteroItem(reader: ZoteroLibraryClient, key: string, nodes: Node[]): Promise<ZoteroItemDetail> {
  const [item, notes] = await Promise.all([reader.getItem(key), reader.getChildNotes(key)])
  return { ...summarize(item, linkedNodeIds(nodes)), fields: { ...item }, notes }
}

function citationMarkdown(item: ZoteroApiItem): string {
  return formatCitationAsMarkdown({
    title: item.title || 'Untitled',
    doi: item.DOI,
    zoteroKey: item.key,
    itemType: item.itemType,
    date: item.date,
    journal: item.publicationTitle,
    volume: item.volume,
    issue: item.issue,
    pages: item.pages,
    authors: item.creators
      ?.filter(c => c.creatorType === 'author')
      .map(c => ({ name: c.name, firstName: c.firstName, lastName: c.lastName })),
    abstract: item.abstractNote,
  })
}

/**
 * Create a citation node for each item that has none in the workspace yet
 * (PRODUCT_DESIGN.md > Importing is idempotent).
 */
export async function importZoteroItems(
  items: ZoteroApiItem[],
  target: ZoteroImportTarget,
  options: ZoteroImportOptions = {}
): Promise<ZoteroImportResult> {
  const linked = linkedNodeIds(target.nodes)
  const result: ZoteroImportResult = { created: 0, node_ids: [], already_present: [], errors: [] }
  const startX = options.x ?? 100
  const startY = options.y ?? 100
  const cols = Math.max(1, Math.ceil(Math.sqrt(items.length)))
  let placed = 0

  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const key = item.key ?? ''
    const title = item.title || 'Untitled'
    options.onProgress?.(i + 1, items.length, title)

    const existing = linked.get(key)
    if (existing) {
      result.already_present.push({ key, node_id: existing })
      continue
    }

    const col = placed % cols
    const row = Math.floor(placed / cols)
    placed++
    try {
      const node = await target.createNode({
        title,
        markdown_content: citationMarkdown(item),
        node_type: 'citation',
        canvas_x: startX + col * (NODE_WIDTH + GRID_GAP),
        canvas_y: startY + row * (NODE_HEIGHT + GRID_GAP),
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        workspace_id: options.workspaceId,
      })
      result.created++
      result.node_ids.push(node.id)
      if (key) linked.set(key, node.id)
    } catch (e) {
      result.errors.push(`${title}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return result
}

/**
 * Fetch the items a source names and import them. Nothing is created when the
 * library cannot be read.
 */
export async function importFromZotero(
  reader: ZoteroLibraryClient,
  source: ZoteroImportSource,
  target: ZoteroImportTarget,
  options: ZoteroImportOptions = {}
): Promise<ZoteroImportResult> {
  const items =
    'keys' in source
      ? await reader.getItemsByKey(source.keys)
      : 'collection_key' in source
        ? await reader.getCollectionItems(source.collection_key)
        : await reader.getItems()
  return importZoteroItems(items, target, options)
}

/** Arguments a tool was given that do not describe a valid request */
export class ZoteroInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ZoteroInputError'
  }
}

function optionalString(args: Record<string, unknown>, name: string): string | undefined {
  const value = args[name]
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') throw new ZoteroInputError(`${name} must be a string`)
  return value
}

function optionalKey(args: Record<string, unknown>, name: string): string | undefined {
  const value = optionalString(args, name)
  if (value !== undefined && !isZoteroKey(value)) throw new ZoteroInputError(`${name} is not a Zotero key: ${value}`)
  return value
}

function optionalInteger(args: Record<string, unknown>, name: string): number | undefined {
  const value = args[name]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ZoteroInputError(`${name} must be a non-negative integer`)
  }
  return value
}

/** The search filters a tool call names */
export function parseSearchInput(args: Record<string, unknown>): ZoteroSearchInput {
  const trashed = args.trashed
  if (trashed !== undefined && typeof trashed !== 'boolean') throw new ZoteroInputError('trashed must be true or false')
  return {
    query: optionalString(args, 'query'),
    collection_key: optionalKey(args, 'collection_key'),
    tag: optionalString(args, 'tag'),
    item_type: optionalString(args, 'item_type'),
    trashed: trashed as boolean | undefined,
    limit: optionalInteger(args, 'limit'),
    start: optionalInteger(args, 'start'),
  }
}

/** The item key a tool call names */
export function parseItemKey(args: Record<string, unknown>): string {
  const key = optionalKey(args, 'key')
  if (!key) throw new ZoteroInputError('key (a Zotero item key) required')
  return key
}

/** The items an import tool call names: item keys or one collection, not both */
export function parseImportSource(args: Record<string, unknown>): { keys: string[] } | { collection_key: string } {
  const keys = args.keys
  const collection = optionalKey(args, 'collection_key')
  if (keys !== undefined && collection) throw new ZoteroInputError('give keys or collection_key, not both')
  if (collection) return { collection_key: collection }
  if (!Array.isArray(keys) || keys.length === 0 || keys.some(k => typeof k !== 'string')) {
    throw new ZoteroInputError('keys (a non-empty array of Zotero item keys) or collection_key required')
  }
  const malformed = keys.filter(k => !isZoteroKey(k))
  if (malformed.length > 0) throw new ZoteroInputError(`not Zotero keys: ${malformed.join(', ')}`)
  return { keys: keys as string[] }
}

/** The grid origin a tool call names */
export function parsePlacement(args: Record<string, unknown>): { x?: number; y?: number } {
  const coord = (name: string) => {
    const value = args[name]
    if (value === undefined || value === null) return undefined
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new ZoteroInputError(`${name} must be a number`)
    return value
  }
  return { x: coord('x'), y: coord('y') }
}

/** Item type of an item made from a node whose frontmatter names none, or no Zotero type */
const DEFAULT_ITEM_TYPE = 'journalArticle'

/**
 * Build the item a node becomes, from the template of its item type: only
 * fields the type has are set, because Zotero refuses any other
 * (PRODUCT_DESIGN.md > Item type and link).
 */
export function itemFromNode(title: string, content: string, template: ZoteroApiItem): ZoteroApiItem {
  const { doi, date, journal, creators } = extractCitationMetadata(content)
  const has = (field: string) => Object.prototype.hasOwnProperty.call(template, field)
  const creatorType = template.creators?.[0]?.creatorType ?? 'author'
  const item: ZoteroApiItem = { ...template, title }
  item.creators = creators.map(c => ({ creatorType, firstName: c.firstName, lastName: c.lastName }))
  if (date && has('date')) item.date = date
  if (journal && has('publicationTitle')) item.publicationTitle = journal
  if (doi) {
    if (has('DOI')) item.DOI = doi
    else item.extra = `DOI: ${doi}`
    if (has('url')) item.url = `https://doi.org/${doi}`
  }
  return item
}

/** A node offered to the library */
export interface ZoteroNodeCandidate {
  id?: string
  title: string
  markdown_content: string | null
}

export interface ZoteroAddResult {
  added: number
  /** Nodes whose DOI or zotero_key is already in the library */
  duplicates: number
  /** Nodes without content */
  skipped: number
  errors: string[]
  cancelled: boolean
  /** Which node became which item */
  linked: Array<{ node_id: string; key: string }>
}

export interface ZoteroAddOptions {
  onProgress?: (current: number, total: number, title: string) => void
  isCancelled?: () => boolean
  /** Pause between requests, against Zotero's rate limit */
  delayMs?: number
}

/**
 * Add nodes to the library as new top-level items. Nothing is added when the
 * library cannot be read, since duplicates could not be checked
 * (PRODUCT_DESIGN.md > Adding to Zotero from an agent).
 */
export async function addNodesToLibrary(
  client: ZoteroLibraryClient,
  nodes: ZoteroNodeCandidate[],
  options: ZoteroAddOptions = {}
): Promise<ZoteroAddResult> {
  const result: ZoteroAddResult = { added: 0, duplicates: 0, skipped: 0, errors: [], cancelled: false, linked: [] }
  let index: ZoteroLibraryIndex
  try {
    index = await client.getLibraryIndex()
  } catch (e) {
    result.errors.push(
      `Could not read the Zotero library, so duplicates could not be checked: ${e instanceof Error ? e.message : String(e)}`
    )
    return result
  }

  const queue: Array<ZoteroNodeCandidate & { markdown_content: string }> = []
  for (const node of nodes) {
    if (!node.markdown_content) {
      result.skipped++
      continue
    }
    const { doi } = extractCitationMetadata(node.markdown_content)
    const key = extractZoteroKey(node.markdown_content)
    if ((doi && index.dois.has(doi)) || (key && index.keys.has(key))) {
      result.duplicates++
      continue
    }
    if (doi) index.dois.set(doi, '')
    queue.push({ ...node, markdown_content: node.markdown_content })
  }

  for (let i = 0; i < queue.length; i++) {
    if (options.isCancelled?.()) {
      result.cancelled = true
      break
    }
    const node = queue[i]
    options.onProgress?.(i + 1, queue.length, node.title)
    try {
      const { itemType } = extractCitationMetadata(node.markdown_content)
      const template = await client.getItemTemplate(isZoteroItemType(itemType) ? itemType : DEFAULT_ITEM_TYPE)
      const item = itemFromNode(node.title, node.markdown_content, template)
      const key = await retryWithBackoff(() => client.createItem(item))
      result.added++
      if (node.id) result.linked.push({ node_id: node.id, key })
    } catch (e) {
      result.errors.push(`${node.title}: ${e instanceof Error ? e.message : String(e)}`)
    }
    if (i < queue.length - 1 && options.delayMs) await new Promise(resolve => setTimeout(resolve, options.delayMs))
  }
  return result
}

export interface ZoteroCreateResult {
  created: boolean
  key: string | null
  /** The item already carrying the DOI, when the new one was refused */
  duplicate_of: string | null
}

/**
 * Create one item from Zotero fields, refusing a DOI already in the library
 * (PRODUCT_DESIGN.md > Zotero library tools).
 */
export async function createZoteroItem(
  client: ZoteroLibraryClient,
  itemType: string,
  fields: Record<string, unknown>
): Promise<ZoteroCreateResult> {
  if (!isZoteroItemType(itemType)) throw new ZoteroInputError(`not a Zotero item type: ${itemType}`)
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) {
    throw new ZoteroInputError('fields must be an object of Zotero fields')
  }
  const doi = typeof fields.DOI === 'string' ? fields.DOI : null
  if (doi) {
    const index = await client.getLibraryIndex()
    const existing = index.dois.get(doi)
    if (existing !== undefined) return { created: false, key: null, duplicate_of: existing }
  }
  const template = await client.getItemTemplate(itemType)
  const item = { ...template, ...fields, itemType } as ZoteroApiItem
  // A creator given without a role takes the type's primary one, as a node's authors do
  const primaryRole = template.creators?.[0]?.creatorType ?? 'author'
  if (Array.isArray(fields.creators)) {
    item.creators = (fields.creators as NonNullable<ZoteroApiItem['creators']>).map(c => ({ ...c, creatorType: c.creatorType || primaryRole }))
  }
  const key = await client.createItem(item)
  return { created: true, key, duplicate_of: null }
}

/** The item type and fields a create tool call names */
export function parseCreateInput(args: Record<string, unknown>): { itemType: string; fields: Record<string, unknown> } {
  const itemType = optionalString(args, 'item_type')
  if (!itemType) throw new ZoteroInputError('item_type required')
  const fields = args.fields
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) {
    throw new ZoteroInputError('fields (an object of Zotero fields) required')
  }
  return { itemType, fields: fields as Record<string, unknown> }
}
