/**
 * Zotero tool registrations
 *
 * Handles: add_to_zotero, zotero_list_collections, zotero_search_items,
 * zotero_get_item, import_zotero_items, zotero_create_item
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools)
 */

import { defineTool, type ToolContext } from '../registry'
import {
  getZoteroItem,
  importFromZotero,
  listZoteroCollections,
  parseCreateInput,
  parseImportSource,
  parseItemKey,
  parsePlacement,
  parseSearchInput,
  searchZoteroItems,
  type ZoteroLibraryClient,
} from '../../lib/zoteroLibrary'

const KEY_HINT = 'A Zotero key: eight characters, A-Z and 0-9.'

/**
 * Run a library tool and report its result as JSON, or say why it could not
 * run. An unreachable library is reported, never answered as empty.
 */
async function withLibrary(
  ctx: ToolContext,
  run: (library: ZoteroLibraryClient) => Promise<unknown>
): Promise<string> {
  if (!ctx.zoteroLibrary) return 'The Zotero library is not available here'
  try {
    return JSON.stringify(await run(ctx.zoteroLibrary))
  } catch (e) {
    return `Zotero: ${e instanceof Error ? e.message : String(e)}`
  }
}

export function registerZoteroTools(): void {
  defineTool<{ node_ids: string[] }>(
    'add_to_zotero',
    'Add nodes to the user\'s Zotero library as new items. Title, authors, date, journal and DOI are read from each node. A node whose DOI is already in the library is not added; no existing Zotero item is changed.',
    {
      type: 'object',
      properties: {
        node_ids: { type: 'array', items: { type: 'string' }, description: 'Ids of the nodes to add' },
      },
      required: ['node_ids'],
    },
    async (args, ctx) => {
      if (!ctx.addNodesToZotero) return 'Adding to Zotero is not available here'
      const ids = Array.isArray(args.node_ids) ? args.node_ids : []
      if (ids.length === 0) return 'node_ids (a non-empty array of node ids) required'

      const errors: string[] = []
      const nodes = ids.flatMap(id => {
        const node = ctx.store.filteredNodes.find(n => n.id === id)
        if (!node) errors.push(`Node not found: ${id}`)
        return node ? [node] : []
      })
      const report =
        nodes.length > 0 ? await ctx.addNodesToZotero(nodes) : { added: 0, duplicates: 0, skipped: 0, errors: [] }
      errors.push(...report.errors)

      const parts = [`Added ${report.added} item(s) to Zotero`]
      if (report.duplicates > 0) parts.push(`${report.duplicates} already in the library`)
      if (report.skipped > 0) parts.push(`${report.skipped} without content`)
      if (errors.length > 0) parts.push(`errors: ${errors.join('; ')}`)
      return parts.join(', ')
    },
    { category: 'zotero' }
  )

  defineTool<Record<string, never>>(
    'zotero_list_collections',
    "List the collections of the user's Zotero library: key, name and parent key.",
    { type: 'object', properties: {} },
    async (_args, ctx) => withLibrary(ctx, listZoteroCollections),
    { category: 'zotero' }
  )

  defineTool<Record<string, unknown>>(
    'zotero_search_items',
    "Search the user's Zotero library. Each result has key, item_type, title, creators, date, doi, url, collections, tags, version and node_id (the node on this canvas linked to the item, or null). next_start pages on.",
    {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Matched against title, creators and year' },
        collection_key: { type: 'string', description: `Only items in this collection. ${KEY_HINT}` },
        tag: { type: 'string', description: 'Only items with this tag' },
        item_type: { type: 'string', description: "Only this Zotero item type, e.g. 'journalArticle', 'dataset'" },
        trashed: { type: 'boolean', description: 'Search the trash instead' },
        limit: { type: 'integer', description: 'Items per page, default 25, at most 100' },
        start: { type: 'integer', description: 'Index of the first item' },
      },
    },
    async (args, ctx) =>
      withLibrary(ctx, library => searchZoteroItems(library, parseSearchInput(args), ctx.store.filteredNodes)),
    { category: 'zotero' }
  )

  defineTool<Record<string, unknown>>(
    'zotero_get_item',
    'Read one Zotero item with all its fields and child notes, and the node linked to it.',
    {
      type: 'object',
      properties: { key: { type: 'string', description: `The item key. ${KEY_HINT}` } },
      required: ['key'],
    },
    async (args, ctx) =>
      withLibrary(ctx, library => getZoteroItem(library, parseItemKey(args), ctx.store.filteredNodes)),
    { category: 'zotero' }
  )

  defineTool<Record<string, unknown>>(
    'import_zotero_items',
    'Create a citation node for each named Zotero item, or each item of a collection. Give keys or collection_key. Items that already have a node here are not created again.',
    {
      type: 'object',
      properties: {
        keys: { type: 'array', items: { type: 'string' }, description: `Item keys. ${KEY_HINT}` },
        collection_key: { type: 'string', description: `A collection to import. ${KEY_HINT}` },
        x: { type: 'number', description: 'X of the grid origin' },
        y: { type: 'number', description: 'Y of the grid origin' },
      },
    },
    async (args, ctx) =>
      withLibrary(ctx, library =>
        importFromZotero(
          library,
          parseImportSource(args),
          { nodes: ctx.store.filteredNodes, createNode: data => ctx.store.createNode(data) },
          parsePlacement(args)
        )
      ),
    { category: 'zotero' }
  )

  defineTool<Record<string, unknown>>(
    'zotero_create_item',
    "Create a new item in the user's Zotero library, e.g. a Zenodo dataset (item_type 'dataset') or software ('computerProgram'). fields uses Zotero field names: title, creators ([{creatorType, firstName, lastName}]), date, DOI, url, publisher, repository. Refused when the DOI is already in the library; then duplicate_of names that item. Import the new key with import_zotero_items to get a citation node.",
    {
      type: 'object',
      properties: {
        item_type: { type: 'string', description: "A Zotero item type, e.g. 'dataset', 'computerProgram', 'journalArticle'" },
        fields: { type: 'object', description: 'Zotero fields of the item' },
      },
      required: ['item_type', 'fields'],
    },
    async (args, ctx) => {
      if (!ctx.createZoteroItem) return 'Creating Zotero items is not available here'
      try {
        const { itemType, fields } = parseCreateInput(args)
        return JSON.stringify(await ctx.createZoteroItem(itemType, fields))
      } catch (e) {
        return `Zotero: ${e instanceof Error ? e.message : String(e)}`
      }
    },
    { category: 'zotero' }
  )
}
