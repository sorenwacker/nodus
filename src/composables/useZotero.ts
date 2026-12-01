/**
 * Zotero library integration composable
 *
 * Lists the collections of the Zotero library and adds nodes to it as items.
 * Importing items as nodes is in lib/zoteroLibrary.ts.
 */
import { ref, computed } from 'vue'
import { zoteroApi } from '../lib/zoteroApi'
import { zoteroStorage } from '../lib/storage'
import { extractCitationMetadata } from '../lib/extraction'
import { retryWithBackoff } from '../lib/retry'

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

  /**
   * Get child collections of a parent
   */
  function getChildCollections(parentKey: string): ZoteroCollection[] {
    return collections.value.filter(c => c.parent_key === parentKey)
  }

  /**
   * Extract metadata from node content
   * Uses shared extraction utility
   */
  function extractMetadata(nodeContent: string) {
    return extractCitationMetadata(nodeContent)
  }

  /**
   * Build Zotero item data from node title and content
   */
  function buildZoteroItemData(title: string, content: string) {
    const { doi, date, journal, creators } = extractMetadata(content)
    return {
      itemData: {
        itemType: 'journalArticle' as const,
        title,
        creators: creators.map(c => ({
          creatorType: c.creatorType,
          firstName: c.firstName,
          lastName: c.lastName,
        })),
        date: date || undefined,
        publicationTitle: journal || undefined,
        DOI: doi || undefined,
        url: doi ? `https://doi.org/${doi}` : undefined,
      },
      doi,
    }
  }

  // Rate limiting constants
  const DELAY_MS = 200 // 200ms between requests (5 per second max)

  /**
   * Add a paper to Zotero library via Web API
   * Extracts metadata from node content and creates a new Zotero item
   * Returns: item key if added, 'duplicate' if already exists, null on error
   */
  async function addToZotero(nodeContent: string, nodeTitle: string): Promise<string | 'duplicate' | null> {
    // Use Web API (recommended - safer and works while Zotero is open)
    if (zoteroApi.isConfigured) {
      return addToZoteroViaApi(nodeContent, nodeTitle)
    }

    // No API configured
    error.value = 'Zotero API not configured. Go to Settings → Zotero to enter your User ID and API Key.'
    return null
  }

  /**
   * Add a paper to Zotero via Web API
   * @param existingDOIs - Set of DOIs already in Zotero (for fast duplicate check)
   * Returns: item key if added, 'duplicate' if already exists, null on error
   */
  async function addToZoteroViaApi(
    nodeContent: string,
    nodeTitle: string,
    existingDOIs?: Set<string>
  ): Promise<string | 'duplicate' | null> {
    if (!zoteroApi.isConfigured) {
      error.value = 'Zotero API not configured. Go to Settings → Zotero to configure.'
      return null
    }

    const { itemData, doi } = buildZoteroItemData(nodeTitle, nodeContent)

    // Check for duplicate by DOI (using pre-fetched set)
    if (doi && existingDOIs?.has(doi)) {
      return 'duplicate'
    }

    try {
      const itemKey = await zoteroApi.createItem(itemData)
      // Add to existing DOIs set so subsequent items in batch are checked
      if (doi && existingDOIs) {
        existingDOIs.add(doi)
      }
      return itemKey
    } catch (e) {
      console.error('[Zotero API] Failed to add item:', e)
      error.value = String(e)
      return null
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
   * Add multiple papers to Zotero (parallel with batching)
   */
  async function addNodesToZotero(
    nodes: Array<{ title: string; markdown_content: string | null }>
  ): Promise<{ added: number; errors: string[]; skipped: number; duplicates: number; cancelled: boolean }> {
    const errors: string[] = []
    let added = 0
    let skipped = 0
    let duplicates = 0
    addToZoteroCancelled.value = false

    // Fetch all existing DOIs once (for fast duplicate checking). A library
    // that cannot be read is not a library without duplicates, so stop rather
    // than add items that may already be there
    // (PRODUCT_DESIGN.md > Lookups that cannot be made)
    addToZoteroProgress.value = { current: 0, total: nodes.length, currentItem: 'Loading existing DOIs...' }
    let existingDOIs: Set<string>
    try {
      existingDOIs = await zoteroApi.getAllDOIs()
    } catch (e) {
      addToZoteroProgress.value = null
      errors.push(
        `Could not read the Zotero library, so duplicates could not be checked: ${
          e instanceof Error ? e.message : String(e)
        }`
      )
      return { added, errors, skipped, duplicates, cancelled: false }
    }

    if (addToZoteroCancelled.value) {
      addToZoteroProgress.value = null
      return { added, errors, skipped, duplicates, cancelled: true }
    }

    // Filter nodes with content and check duplicates locally
    const nodesToAdd: Array<{ title: string; markdown_content: string }> = []
    for (const node of nodes) {
      if (!node.markdown_content) {
        skipped++
        continue
      }
      // Check duplicate by DOI before adding to queue
      const { doi } = extractMetadata(node.markdown_content)
      if (doi && existingDOIs.has(doi)) {
        duplicates++
        continue
      }
      // Add DOI to set to prevent duplicates within batch
      if (doi) existingDOIs.add(doi)
      nodesToAdd.push({ title: node.title, markdown_content: node.markdown_content })
    }

    // Process sequentially with delay to avoid rate limiting
    for (let i = 0; i < nodesToAdd.length; i++) {
      // Check for cancellation
      if (addToZoteroCancelled.value) {
        break
      }

      const node = nodesToAdd[i]
      addToZoteroProgress.value = {
        current: i + 1,
        total: nodesToAdd.length,
        currentItem: node.title,
      }

      const { itemData } = buildZoteroItemData(node.title, node.markdown_content)

      try {
        await retryWithBackoff(
          () => zoteroApi.createItem(itemData),
          {
            onRetry: (waitTime) => {
              addToZoteroProgress.value = {
                current: i + 1,
                total: nodesToAdd.length,
                currentItem: `Rate limited, waiting ${waitTime / 1000}s...`,
              }
            },
          }
        )
        added++
      } catch (e) {
        errors.push(`${node.title}: ${String(e)}`)
      }

      // Small delay between requests to avoid rate limiting
      if (i < nodesToAdd.length - 1) {
        await new Promise(resolve => setTimeout(resolve, DELAY_MS))
      }
    }

    addToZoteroProgress.value = null
    return { added, errors, skipped, duplicates, cancelled: addToZoteroCancelled.value }
  }

  // Computed for API configuration (uses zoteroStorage)
  const isApiConfigured = computed(() => zoteroStorage.isConfigured())

  return {
    // State
    collections,
    isLoading,
    error,
    // Computed
    isConnected,
    topLevelCollections,
    isApiConfigured,
    // Actions
    loadCollections,
    getChildCollections,
    addToZotero,
    addNodesToZotero,
    addToZoteroProgress,
    cancelAddToZotero,
  }
}
