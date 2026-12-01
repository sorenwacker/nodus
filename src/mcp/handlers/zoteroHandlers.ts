/**
 * MCP handlers for reading the Zotero library and importing from it
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 *
 * Each handler calls the function the library browser calls, against the
 * connection's workspace view.
 */
import { JsonRpcErrorCodes } from '../types'
import { McpError } from './nodeHandlers'
import type { McpStoreInterface } from '../messageHandler'
import {
  ZoteroInputError,
  getZoteroItem,
  importFromZotero,
  listZoteroCollections,
  parseImportSource,
  parseItemKey,
  parsePlacement,
  parseSearchInput,
  searchZoteroItems,
  type ZoteroLibraryReader,
} from '../../lib/zoteroLibrary'

/** Names of the tools these handlers serve */
export type ZoteroLibraryMethod =
  | 'zotero_list_collections'
  | 'zotero_search_items'
  | 'zotero_get_item'
  | 'import_zotero_items'

/**
 * Serve one Zotero library tool. Invalid arguments are INVALID_PARAMS; a
 * library that cannot be reached is an error, never an empty result.
 */
export async function handleZoteroLibraryRequest(
  method: ZoteroLibraryMethod,
  params: Record<string, unknown>,
  store: McpStoreInterface,
  library: ZoteroLibraryReader | undefined
): Promise<unknown> {
  if (!library) {
    throw new McpError(JsonRpcErrorCodes.INTERNAL_ERROR, 'The Zotero library is not available in this application')
  }
  try {
    switch (method) {
      case 'zotero_list_collections':
        return await listZoteroCollections(library)
      case 'zotero_search_items':
        return await searchZoteroItems(library, parseSearchInput(params), store.getFilteredNodes())
      case 'zotero_get_item':
        return await getZoteroItem(library, parseItemKey(params), store.getFilteredNodes())
      case 'import_zotero_items':
        return await importFromZotero(
          library,
          parseImportSource(params),
          { nodes: store.getFilteredNodes(), createNode: data => store.createNode(data) },
          parsePlacement(params)
        )
    }
  } catch (e) {
    if (e instanceof ZoteroInputError) throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, e.message)
    throw e
  }
}
