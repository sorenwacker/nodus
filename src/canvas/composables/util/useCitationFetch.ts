/**
 * Citation fetch UI composable
 *
 * Handles fetching citations for selected nodes and building cross-references.
 * Wraps the useCitationGraph composable with UI concerns.
 * Uses a queue to allow adding papers while fetching is in progress.
 */
import { ref, computed, onUnmounted, type Ref } from 'vue'
import { useCitationGraph, extractDOI } from '../../../composables/useCitationGraph'
import { semanticScholar, type WaitStatus } from '../../../lib/semanticScholar'
import type { Node, CreateNodeInput, CreateEdgeInput } from '../../../types'

export interface UseCitationFetchOptions {
  store: {
    getFilteredNodes: () => Node[]
    getFilteredEdges: () => Array<{ source_node_id: string; target_node_id: string; link_type: string }>
    getCurrentWorkspaceId: () => string | null
    getNode: (id: string) => Node | undefined
    createNode: (data: CreateNodeInput) => Promise<{ id: string }>
    createEdge: (data: CreateEdgeInput) => Promise<{ id: string }>
  }
  // Get affected node IDs from context menu (captured when menu opens)
  getAffectedNodeIds: () => string[]
  contextMenuNodeId: Ref<string | null>
  showToast?: (message: string, type: 'success' | 'error' | 'info') => void
}

export function useCitationFetch(options: UseCitationFetchOptions) {
  const { store, getAffectedNodeIds, contextMenuNodeId, showToast } = options

  // Paper queue for sequential processing
  /**
   * Papers waiting to be fetched, each with the direction it was queued for.
   *
   * The direction used to be read once when the run started, from a shared ref
   * that a later request overwrote - so papers queued mid-run were fetched in
   * whichever direction the run began with, and papers already queued could
   * have their direction changed under them
   * (PRODUCT_DESIGN.md > Queueing citation fetches).
   */
  const paperQueue = ref<Array<{ nodeId: string; direction: 'citations' | 'references' | 'both' }>>([])
  const isProcessingQueue = ref(false)
  const queueTotalPapers = ref(0)
  const queueProcessedPapers = ref(0)

  // Wait status for countdown display
  const waitStatus = ref<WaitStatus>({
    isWaiting: false,
    remainingSeconds: 0,
    reason: null,
  })

  // Set up callback for wait status updates from Semantic Scholar API
  semanticScholar.setWaitStatusCallback((status) => {
    waitStatus.value = status
  })

  // Clean up callback on unmount
  onUnmounted(() => {
    semanticScholar.setWaitStatusCallback(null)
  })

  // Initialize citation graph composable
  const citationGraph = useCitationGraph({
    getNodes: () => store.getFilteredNodes(),
    getEdges: () => store.getFilteredEdges(),
    createNode: data => store.createNode(data),
    createEdge: data => store.createEdge(data),
    getCurrentWorkspaceId: () => store.getCurrentWorkspaceId(),
  })

  // Computed: does the context menu node have a DOI?
  const contextMenuNodeHasDOI = computed(() => {
    if (!contextMenuNodeId.value) return false
    const node = store.getNode(contextMenuNodeId.value)
    if (!node) return false
    return extractDOI(node.markdown_content) !== null
  })

  // Computed: count of affected nodes with DOIs (uses context menu's snapshot)
  const contextMenuDOICount = computed(() => {
    const affectedIds = getAffectedNodeIds()
    if (affectedIds.length === 0) {
      return 0
    }
    let count = 0
    for (const id of affectedIds) {
      const node = store.getNode(id)
      if (node && extractDOI(node.markdown_content)) {
        count++
      }
    }
    return count
  })

  /**
   * Process the paper queue - fetches papers for each node sequentially
   */
  async function processQueue(): Promise<void> {
    if (isProcessingQueue.value) return
    if (paperQueue.value.length === 0) return

    isProcessingQueue.value = true
    citationGraph.resetFetchState()

    let totalPapers = 0
    let totalEdges = 0

    try {
      while (paperQueue.value.length > 0) {
        // Check for cancellation
        if (citationGraph.isCancelled.value) {
          showToast?.('Citation fetch cancelled', 'info')
          paperQueue.value = []
          break
        }

        const { nodeId, direction } = paperQueue.value[0]
        queueProcessedPapers.value++

        // Use the appropriate fetch function based on direction
        let result: { papersCreated: number; edgesCreated: number; error?: string }
        if (direction === 'citations') {
          result = await citationGraph.fetchCitationsForNode(nodeId, {
            paperIndex: queueProcessedPapers.value,
            paperCount: queueTotalPapers.value,
          })
        } else if (direction === 'references') {
          result = await citationGraph.fetchReferencesForNode(nodeId, {
            paperIndex: queueProcessedPapers.value,
            paperCount: queueTotalPapers.value,
          })
        } else {
          result = await citationGraph.fetchBothForNode(nodeId, {
            paperIndex: queueProcessedPapers.value,
            paperCount: queueTotalPapers.value,
          })
        }

        if (result.error) {
          // Say the lookup could not be made rather than reporting nothing
          // found. The run ends and the queue empties, as a cancel does: a
          // paper left queued could not be asked for again, being "already
          // in queue" (PRODUCT_DESIGN.md > Queueing citation fetches)
          showToast?.(`Could not look up citations: ${result.error}`, 'error')
          paperQueue.value = []
          break
        }

        totalPapers += result.papersCreated
        totalEdges += result.edgesCreated

        // Remove processed paper from queue
        paperQueue.value.shift()
      }

      // Build cross-reference edges between all papers on canvas (if not cancelled)
      // Use cacheOnly to avoid additional API calls - only use already-cached data
      if (totalPapers > 0 && !citationGraph.isCancelled.value) {
        showToast?.('Building cross-references...', 'info')
        const crossRefResult = await citationGraph.buildCitationGraph({ createStubs: false, cacheOnly: true })
        totalEdges += crossRefResult.edgesCreated
      }

      if (!citationGraph.isCancelled.value) {
        if (totalPapers > 0 || totalEdges > 0) {
          const parts: string[] = []
          if (totalPapers > 0) parts.push(`${totalPapers} paper(s)`)
          if (totalEdges > 0) parts.push(`${totalEdges} edge(s)`)
          showToast?.(`Created ${parts.join(' and ')}`, 'success')
        } else {
          // The run may have mixed directions, so the summary does not name one
          showToast?.('No new papers found', 'info')
        }
      }
    } catch (error) {
      console.error('Failed to fetch papers:', error)
      showToast?.('Failed to fetch papers', 'error')
      paperQueue.value = []
    } finally {
      // Brief delay before clearing progress so user sees completion
      await new Promise(resolve => setTimeout(resolve, 500))
      isProcessingQueue.value = false
      queueTotalPapers.value = 0
      queueProcessedPapers.value = 0
      citationGraph.resetFetchState()
    }
  }

  /**
   * Add papers to the fetch queue with specified direction
   * Papers are fetched sequentially, new papers can be added while fetching
   */
  async function addToFetchQueue(direction: 'citations' | 'references' | 'both'): Promise<void> {
    // Get nodes to process from context menu's affected nodes snapshot
    const nodeIds: string[] = []
    const affectedIds = getAffectedNodeIds()

    for (const id of affectedIds) {
      const node = store.getNode(id)
      const doi = node ? extractDOI(node.markdown_content) : null
      if (node && doi) {
        // Only add if not already in queue
        if (!paperQueue.value.some(item => item.nodeId === id)) {
          nodeIds.push(id)
        }
      }
    }

    if (nodeIds.length === 0) {
      if (affectedIds.length > 0 && paperQueue.value.length > 0) {
        showToast?.('Papers already in queue', 'info')
      } else {
        showToast?.('No papers with DOI found in selection', 'info')
      }
      return
    }

    // Add to queue
    paperQueue.value.push(...nodeIds.map(nodeId => ({ nodeId, direction })))
    queueTotalPapers.value = paperQueue.value.length + queueProcessedPapers.value

    const directionLabel = direction === 'citations' ? 'citations' : direction === 'references' ? 'references' : 'citations & references'
    showToast?.(`Fetching ${directionLabel} for ${nodeIds.length} paper(s) (${paperQueue.value.length} pending)`, 'info')

    // Start processing if not already running
    if (!isProcessingQueue.value) {
      processQueue()
    }
  }

  /** Fetch papers that cite these nodes */
  async function handleFetchCitations(): Promise<void> {
    return addToFetchQueue('citations')
  }

  /** Fetch papers that these nodes cite (references) */
  async function handleFetchReferences(): Promise<void> {
    return addToFetchQueue('references')
  }

  /** Fetch both citations and references */
  async function handleFetchBoth(): Promise<void> {
    return addToFetchQueue('both')
  }

  // Combined fetching state (queue processing or citation fetching)
  const isFetchingCitations = computed(() =>
    isProcessingQueue.value || citationGraph.isFetchingCitations.value
  )

  // Queue size for UI display
  const queueSize = computed(() => paperQueue.value.length)

  return {
    // State
    isFetchingCitations,
    fetchProgress: citationGraph.fetchProgress,
    queueSize,
    waitStatus: computed(() => waitStatus.value),

    // Actions
    cancelFetch: citationGraph.cancelFetch,
    handleFetchCitations,
    handleFetchReferences,
    handleFetchBoth,

    // UI computed
    contextMenuNodeHasDOI,
    contextMenuDOICount,

    // Re-export extractDOI for convenience
    extractDOI,
  }
}
