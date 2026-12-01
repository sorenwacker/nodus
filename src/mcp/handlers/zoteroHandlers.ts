/**
 * MCP handlers for reading the Zotero library and importing from it
 * (PRODUCT_DESIGN.md > Zotero Integration > Zotero library tools).
 *
 * Each handler calls the function the library browser calls, against the
 * connection's workspace view. Writes go through the manager the application
 * created with its toast function.
 */
import { JsonRpcErrorCodes } from '../types'
import { McpError } from './nodeHandlers'
import type { McpStoreInterface, McpZoteroInterface } from '../messageHandler'
import { ZoteroConflictError } from '../../lib/zoteroApi'
import type { ZoteroManager } from '../../lib/zoteroManage'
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
} from '../../lib/zoteroLibrary'

/** Names of the tools these handlers serve */
export type ZoteroLibraryMethod =
  | 'zotero_list_collections'
  | 'zotero_search_items'
  | 'zotero_get_item'
  | 'import_zotero_items'

function unavailable() {
  return new McpError(JsonRpcErrorCodes.INTERNAL_ERROR, 'The Zotero library is not available in this application')
}

/**
 * Serve one Zotero write tool. Invalid arguments are INVALID_PARAMS and a
 * conflict is CONFLICT, so a client tells them apart by the code.
 */
export async function handleZoteroWriteRequest(
  tool: (manager: ZoteroManager, args: Record<string, unknown>) => Promise<unknown>,
  params: Record<string, unknown>,
  manager: ZoteroManager | undefined
): Promise<unknown> {
  if (!manager) throw unavailable()
  try {
    return await tool(manager, params)
  } catch (e) {
    if (e instanceof ZoteroInputError) throw new McpError(JsonRpcErrorCodes.INVALID_PARAMS, e.message)
    if (e instanceof ZoteroConflictError) throw new McpError(JsonRpcErrorCodes.CONFLICT, e.message)
    throw e
  }
}

/**
 * Serve one Zotero library tool. Invalid arguments are INVALID_PARAMS; a
 * library that cannot be reached is an error, never an empty result.
 */
export async function handleZoteroLibraryRequest(
  method: ZoteroLibraryMethod,
  params: Record<string, unknown>,
  store: McpStoreInterface,
  zotero: McpZoteroInterface | undefined
): Promise<unknown> {
  const library = zotero?.library
  if (!library) throw unavailable()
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
