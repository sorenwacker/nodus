/**
 * Zotero tool registrations
 *
 * Handles: add_to_zotero, zotero_list_collections, zotero_search_items,
 * zotero_get_item, import_zotero_items, and the write tools in
 * WRITE_TOOL_DEFINITIONS
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools)
 */

import { defineTool, type ToolContext, type ToolParameterSchema } from '../registry'
import {
  getZoteroItem,
  importFromZotero,
  listZoteroCollections,
  parseImportSource,
  parseItemKey,
  parsePlacement,
  parseSearchInput,
  searchZoteroItems,
  type ZoteroLibraryClient,
} from '../../lib/zoteroLibrary'
import { ZOTERO_WRITE_TOOLS } from '../../lib/zoteroManage'

const KEY_HINT = 'A Zotero key: eight characters, A-Z and 0-9.'

const ITEM_KEYS = { type: 'array', items: { type: 'string' }, description: `Item keys. ${KEY_HINT}` }
const TAGS = { type: 'array', items: { type: 'string' }, description: 'Tag names' }
const COLLECTION_KEY = { type: 'string', description: `A collection key. ${KEY_HINT}` }
const PARENT_KEY = { type: 'string', description: `Parent collection key, or null for the top level. ${KEY_HINT}` }
const ITEM_RESULT = 'Returns {changed, unchanged, conflicts, failed} by item key; a conflict means the item changed elsewhere since it was read.'

/** The write tools: name, description, parameters, required parameters */
const WRITE_TOOL_DEFINITIONS: Array<[string, string, Record<string, ToolParameterSchema>, string[]]> = [
  [
    'zotero_create_item',
    "Create a new item in the user's Zotero library, e.g. a dataset (item_type 'dataset') or software ('computerProgram'). fields uses Zotero field names: title, creators ([{creatorType, firstName, lastName}]), date, DOI, url, publisher, repository. Refused when the DOI is already in the library; then duplicate_of names that item. Import the new key with import_zotero_items to get a citation node.",
    {
      item_type: { type: 'string', description: "A Zotero item type, e.g. 'dataset', 'computerProgram', 'journalArticle'" },
      fields: { type: 'object', description: 'Zotero fields of the item' },
    },
    ['item_type', 'fields'],
  ],
  [
    'zotero_update_item',
    `Set fields of one Zotero item; fields not named are unchanged. Pass the version zotero_get_item returned, so a change made since is reported as a conflict instead of overwritten. ${ITEM_RESULT}`,
    {
      key: { type: 'string', description: `The item key. ${KEY_HINT}` },
      fields: { type: 'object', description: 'Zotero fields to set' },
      version: { type: 'integer', description: 'The item version the change is based on' },
    },
    ['key', 'fields'],
  ],
  ['zotero_add_tags', `Add tags to Zotero items, keeping their other tags. ${ITEM_RESULT}`, { item_keys: ITEM_KEYS, tags: TAGS }, ['item_keys', 'tags']],
  ['zotero_remove_tags', `Remove tags from Zotero items. ${ITEM_RESULT}`, { item_keys: ITEM_KEYS, tags: TAGS }, ['item_keys', 'tags']],
  [
    'zotero_add_to_collection',
    `File Zotero items in a collection. ${ITEM_RESULT}`,
    { item_keys: ITEM_KEYS, collection_key: COLLECTION_KEY },
    ['item_keys', 'collection_key'],
  ],
  [
    'zotero_remove_from_collection',
    `Take Zotero items out of a collection; they stay in the library. ${ITEM_RESULT}`,
    { item_keys: ITEM_KEYS, collection_key: COLLECTION_KEY },
    ['item_keys', 'collection_key'],
  ],
  [
    'zotero_create_collection',
    'Create a Zotero collection, at the top level or under a parent. Returns its key.',
    { name: { type: 'string', description: 'Collection name' }, parent_key: PARENT_KEY },
    ['name'],
  ],
  [
    'zotero_rename_collection',
    'Rename a Zotero collection, or move it under another parent (null: top level).',
    { key: COLLECTION_KEY, name: { type: 'string', description: 'New name' }, parent_key: PARENT_KEY },
    ['key'],
  ],
  [
    'zotero_delete_collection',
    'Delete a Zotero collection and its subcollections. The items in it stay in the library.',
    { key: COLLECTION_KEY },
    ['key'],
  ],
  [
    'zotero_add_note',
    'Add a child note to a Zotero item. Blank lines separate paragraphs.',
    { item_key: { type: 'string', description: `The item key. ${KEY_HINT}` }, text: { type: 'string', description: 'Note text' } },
    ['item_key', 'text'],
  ],
  ['zotero_trash_items', `Move Zotero items to the trash, from which they can be restored. ${ITEM_RESULT}`, { item_keys: ITEM_KEYS }, ['item_keys']],
  ['zotero_restore_items', `Restore Zotero items from the trash. ${ITEM_RESULT}`, { item_keys: ITEM_KEYS }, ['item_keys']],
]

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

  for (const [name, description, properties, required] of WRITE_TOOL_DEFINITIONS) {
    defineTool<Record<string, unknown>>(
      name,
      description,
      { type: 'object', properties, required },
      async (args, ctx) => {
        if (!ctx.zoteroManager) return 'Changing the Zotero library is not available here'
        try {
          return JSON.stringify(await ZOTERO_WRITE_TOOLS[name](ctx.zoteroManager, args))
        } catch (e) {
          return `Zotero: ${e instanceof Error ? e.message : String(e)}`
        }
      },
      { category: 'zotero' }
    )
  }
}
