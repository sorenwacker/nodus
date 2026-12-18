/**
 * A failed citation lookup ends the run and empties the queue
 * (PRODUCT_DESIGN.md > Queueing citation fetches).
 *
 * The run stopped on a failed lookup and left the paper queued. Asking again
 * for the same paper then found it "already in queue" and fetched nothing,
 * until a different paper was queued, which retried the failed one first.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import type { Node } from '../types'

type FetchResult = { papersCreated: number; edgesCreated: number; error?: string }
const fetchCitationsForNode = vi.hoisted(() => vi.fn<() => Promise<FetchResult>>())
const isCancelled = vi.hoisted(() => ({ value: false }))

vi.mock('../composables/useCitationGraph', () => ({
  extractDOI: (content: string | null) => (content?.includes('doi') ? '10.1/x' : null),
  useCitationGraph: () => ({
    isCancelled,
    isFetchingCitations: ref(false),
    fetchProgress: ref(null),
    resetFetchState: vi.fn(),
    cancelFetch: vi.fn(),
    fetchCitationsForNode,
    fetchReferencesForNode: vi.fn(),
    fetchBothForNode: vi.fn(),
    buildCitationGraph: vi.fn(async () => ({ edgesCreated: 0 })),
  }),
}))
vi.mock('../lib/semanticScholar', () => ({
  semanticScholar: { setWaitStatusCallback: vi.fn() },
}))

import { useCitationFetch } from '../canvas/composables/util/useCitationFetch'

const paper = (id: string) => ({ id, markdown_content: 'doi: 10.1/x' }) as unknown as Node

function citationFetch() {
  const affected = ref<string[]>([])
  const showToast = vi.fn()
  const fetch = useCitationFetch({
    store: {
      getFilteredNodes: () => [],
      getFilteredEdges: () => [],
      getCurrentWorkspaceId: () => 'ws',
      getNode: (id: string) => paper(id),
      createNode: vi.fn(),
      createEdge: vi.fn(),
    },
    getAffectedNodeIds: () => affected.value,
    contextMenuNodeId: ref(null),
    showToast,
  })
  /** Ask for the citations of `ids` and wait until the run has ended */
  async function fetchCitationsOf(...ids: string[]) {
    affected.value = ids
    await fetch.handleFetchCitations()
    await vi.waitFor(() => expect(fetch.isFetchingCitations.value).toBe(false), { timeout: 3000 })
  }
  return { fetch, showToast, fetchCitationsOf }
}

const fetchedIds = () => fetchCitationsForNode.mock.calls.map(call => (call as unknown[])[0])

describe('a failed citation lookup', () => {
  beforeEach(() => {
    fetchCitationsForNode.mockReset()
    isCancelled.value = false
  })

  it('can be asked for again on the same paper after the lookup reported an error', async () => {
    fetchCitationsForNode
      .mockResolvedValueOnce({ papersCreated: 0, edgesCreated: 0, error: 'network down' })
      .mockResolvedValueOnce({ papersCreated: 0, edgesCreated: 0 })
    const { fetch, showToast, fetchCitationsOf } = citationFetch()

    await fetchCitationsOf('a')
    expect(showToast).toHaveBeenCalledWith('Could not look up citations: network down', 'error')
    expect(fetch.queueSize.value).toBe(0)

    await fetchCitationsOf('a')
    expect(fetchedIds()).toEqual(['a', 'a'])
    expect(showToast).not.toHaveBeenCalledWith('Papers already in queue', 'info')
  })

  it('can be asked for again on the same paper after the lookup threw', async () => {
    fetchCitationsForNode
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ papersCreated: 0, edgesCreated: 0 })
    const { fetch, fetchCitationsOf } = citationFetch()

    await fetchCitationsOf('a')
    expect(fetch.queueSize.value).toBe(0)

    await fetchCitationsOf('a')
    expect(fetchedIds()).toEqual(['a', 'a'])
  })

  it('is not retried ahead of a paper queued afterwards', async () => {
    fetchCitationsForNode
      .mockResolvedValueOnce({ papersCreated: 0, edgesCreated: 0, error: 'network down' })
      .mockResolvedValue({ papersCreated: 0, edgesCreated: 0 })
    const { fetchCitationsOf } = citationFetch()

    await fetchCitationsOf('a', 'b')
    await fetchCitationsOf('c')
    expect(fetchedIds()).toEqual(['a', 'c'])
  })
})
