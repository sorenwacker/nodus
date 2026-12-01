/**
 * Zotero
 */
import type { McpToolDeclaration } from './types'

const KEY_DESCRIPTION = 'A Zotero key: eight characters, A-Z and 0-9.'

export const ZOTERO_TOOLS: McpToolDeclaration[] = [
  {
    name: 'add_to_zotero',
    description:
      'Add nodes to the user\'s Zotero library as new items, as the "Add to Zotero" menu action does. Title, authors, date, journal and DOI are read from each node. A node whose DOI is already in the library is counted as a duplicate and not added; a node without content is skipped; no existing Zotero item is changed. Needs a Zotero API key with write access set in Nodus. Returns the counts of added, duplicate and skipped nodes, and errors.',
    inputSchema: {
      type: 'object',
      properties: {
        node_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Ids of the nodes to add (see list_nodes or search_nodes).',
        },
      },
      required: ['node_ids'],
    },
  },
  {
    name: 'zotero_list_collections',
    description:
      "List every collection in the user's Zotero library: key, name and the parent collection's key (null at the top level). Fails with an error when the library cannot be reached.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'zotero_search_items',
    description:
      "Search the top-level items of the user's Zotero library. All given filters must match. Each result has key, item_type, title, creators, date, doi, url, collections, tags, version, and node_id: the node of this workspace linked to the item by its zotero_key, or null. next_start is where the next page starts, or null on the last page. An empty list means the library has no match; a library that cannot be reached is an error.",
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Matched against title, creators and year.' },
        collection_key: { type: 'string', description: `Only items in this collection. ${KEY_DESCRIPTION}` },
        tag: { type: 'string', description: 'Only items with this tag.' },
        item_type: { type: 'string', description: "Only items of this Zotero item type, e.g. 'journalArticle', 'dataset', 'computerProgram'." },
        trashed: { type: 'boolean', description: 'Search the trash instead of the library. Default: false.' },
        limit: { type: 'integer', description: 'Items per page. Default: 25, at most 100.' },
        start: { type: 'integer', description: 'Index of the first item, for paging. Default: 0.' },
      },
    },
  },
  {
    name: 'zotero_get_item',
    description:
      'Read one Zotero item: the same summary as zotero_search_items, plus fields (every field Zotero holds, under Zotero field names) and notes (its child notes as HTML).',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: `The item key. ${KEY_DESCRIPTION}` },
      },
      required: ['key'],
    },
  },
  {
    name: 'import_zotero_items',
    description:
      "Create a citation node in this workspace for each named Zotero item, or each item of a collection, as the library browser's Import does. Give keys or collection_key, not both. An item that already has a node in the workspace (by zotero_key) is not created again and is listed in already_present with that node. Returns created, node_ids, already_present and errors. Nothing is created when the library cannot be read.",
    inputSchema: {
      type: 'object',
      properties: {
        keys: { type: 'array', items: { type: 'string' }, description: `Item keys to import. ${KEY_DESCRIPTION}` },
        collection_key: { type: 'string', description: `Import every item of this collection. ${KEY_DESCRIPTION}` },
        x: { type: 'number', description: 'X of the top-left corner of the grid the nodes are placed in. Default: 100.' },
        y: { type: 'number', description: 'Y of the top-left corner. Default: 100.' },
      },
    },
  },
  {
    name: 'zotero_create_item',
    description:
      "Create a new top-level item in the user's Zotero library, built from Zotero's template for item_type. Use it for references that are not on the canvas, e.g. a Zenodo dataset (item_type 'dataset') or software ('computerProgram'). fields uses Zotero field names: title, creators ([{creatorType, firstName, lastName}]), date, DOI, url, publisher, repository, abstractNote; a field the type lacks is refused by Zotero and reported. When the DOI is already in the library nothing is created and duplicate_of names that item. Returns created, key and duplicate_of. Import the new key with import_zotero_items to get a linked citation node. Needs a Zotero API key with write access.",
    inputSchema: {
      type: 'object',
      properties: {
        item_type: { type: 'string', description: "A Zotero item type, e.g. 'dataset', 'computerProgram', 'journalArticle', 'preprint'." },
        fields: { type: 'object', description: 'Zotero fields of the item, under Zotero field names.' },
      },
      required: ['item_type', 'fields'],
    },
  },
]
