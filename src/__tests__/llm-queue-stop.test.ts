/**
 * Stopping releases the queue at once (PRODUCT_DESIGN.md > Stopping a request).
 *
 * Stop aborted a signal only the wait between retries read: the provider
 * request kept running until it answered or timed out, up to five minutes,
 * and every request queued after Stop, a new run included, waited behind it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const chat = vi.fn()
vi.mock('../llm/providers', () => ({
  providerRegistry: {
    getActiveProvider: () => ({ chat: (...args: unknown[]) => chat(...args), generate: vi.fn() }),
  },
}))

import { llmQueue } from '../llm/queue'

const answer = (content: string) => ({ message: { role: 'assistant', content } })

describe('stopping the current request', () => {
  beforeEach(() => chat.mockReset())

  it('rejects it at once and lets the next request run', async () => {
    let finishAbandoned!: (v: unknown) => void
    chat.mockReturnValueOnce(new Promise(resolve => { finishAbandoned = resolve }))
    chat.mockResolvedValueOnce(answer('next'))

    const abandoned = llmQueue.chat([{ role: 'user', content: 'slow' }])
    await Promise.resolve()
    llmQueue.cancelCurrent()

    await expect(abandoned).rejects.toThrow('Cancelled')
    await expect(llmQueue.chat([{ role: 'user', content: 'next' }])).resolves.toEqual(answer('next'))

    // The abandoned call answering later changes nothing
    finishAbandoned(answer('late'))
    await Promise.resolve()
    expect(llmQueue.getStats().processing).toBe(false)
  })
})
