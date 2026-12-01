/**
 * Zotero library integration composable
 *
 * Lists the collections of the Zotero library and adds nodes to it as items.
 * Importing items as nodes is in lib/zoteroLibrary.ts.
 */
import { ref, computed } from 'vue'
import { zoteroApi } from '../lib/zoteroApi'
import {
  addNodesToLibrary,
  type ZoteroAddResult,
  type ZoteroLibraryClient,
  type ZoteroNodeCandidate,
} from '../lib/zoteroLibrary'

/** Pause between items, against Zotero's rate limit of about five requests a second */
const DELAY_MS = 200

/**
 * Zotero collection (from Web API)
 */
export interface ZoteroCollection {
  key: string
  name: string
  parent_key: string | null
  item_count: number
}

// Singleton state - shared across all useZotero() calls
const collections = ref<ZoteroCollection[]>([])
const isLoading = ref(false)
const error = ref<string | null>(null)

export function useZotero() {
  // State is defined at module level (singleton)

  // Computed
  const isConnected = computed(() => zoteroApi.isConfigured)

  const topLevelCollections = computed(() =>
    collections.value.filter(c => c.parent_key === null)
  )

  /**
   * Load collections from Zotero via Web API
   */
  async function loadCollections(): Promise<void> {
    if (!zoteroApi.isConfigured) return

    isLoading.value = true
    error.value = null

    try {
      const apiCollections = await zoteroApi.getCollections()
      collections.value = apiCollections.map(c => ({
        key: c.key,
        name: c.data.name,
        parent_key: c.data.parentCollection === false ? null : c.data.parentCollection,
        item_count: 0, // Web API doesn't return item count directly
      }))
    } catch (e) {
      error.value = String(e)
      collections.value = []
    } finally {
      isLoading.value = false
    }
  }

  // Progress state for bulk operations
  const addToZoteroProgress = ref<{ current: number; total: number; currentItem: string } | null>(null)
  const addToZoteroCancelled = ref(false)

  /**
   * Cancel the current add to Zotero operation
   */
  function cancelAddToZotero() {
    addToZoteroCancelled.value = true
  }

  /**
   * Add nodes to the library, reporting progress and honouring cancel
   * (PRODUCT_DESIGN.md > Adding to Zotero from an agent).
   */
  async function addNodesToZotero(client: ZoteroLibraryClient, nodes: ZoteroNodeCandidate[]): Promise<ZoteroAddResult> {
    addToZoteroCancelled.value = false
    addToZoteroProgress.value = { current: 0, total: nodes.length, currentItem: 'Loading existing DOIs...' }
    try {
      return await addNodesToLibrary(client, nodes, {
        delayMs: DELAY_MS,
        isCancelled: () => addToZoteroCancelled.value,
        onProgress: (current, total, title) => {
          addToZoteroProgress.value = { current, total, currentItem: title }
        },
      })
    } finally {
      addToZoteroProgress.value = null
    }
  }

  return {
    // State
    collections,
    isLoading,
    error,
    // Computed
    isConnected,
    topLevelCollections,
    // Actions
    loadCollections,
    addNodesToZotero,
    addToZoteroProgress,
    cancelAddToZotero,
  }
}
