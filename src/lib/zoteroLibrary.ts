/**
 * Reading the Zotero library and importing items from it as citation nodes.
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
  isZoteroKey,
  type ZoteroApiCollection,
  type ZoteroApiItem,
  type ZoteroApiNote,
  type ZoteroSearchFilters,
  type ZoteroSearchPage,
} from './zoteroApi'
import { formatCitationAsMarkdown } from './citationFormat'
import { extractZoteroKey } from './extraction'
import type { CreateNodeInput, Node } from '../types'

/** What the library functions need from the Zotero Web API */
export interface ZoteroLibraryReader {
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

export async function listZoteroCollections(reader: ZoteroLibraryReader): Promise<ZoteroCollectionSummary[]> {
  const collections = await reader.getCollections()
  return collections.map(c => ({
    key: c.key,
    name: c.data.name,
    parent_key: c.data.parentCollection === false ? null : c.data.parentCollection,
  }))
}

export async function searchZoteroItems(
  reader: ZoteroLibraryReader,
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

export async function getZoteroItem(reader: ZoteroLibraryReader, key: string, nodes: Node[]): Promise<ZoteroItemDetail> {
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
  reader: ZoteroLibraryReader,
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
