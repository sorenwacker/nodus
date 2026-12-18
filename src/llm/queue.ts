/**
 * LLM Request Queue Manager
 * ALL LLM calls MUST go through this queue - no exceptions
 */

import { ref, computed } from 'vue'
import { providerRegistry } from './providers'
import type { ChatMessage } from './types'
import type { LLMTool } from './providers/types'
import { withRetry } from './retry'

type RequestType = 'generate' | 'chat'

/** Reports an attempt that failed and will be tried again after the wait */
export type RetryListener = (attempt: number, error: Error, delayMs: number) => void

interface BaseRequest {
  id: string
  type: RequestType
  priority: number
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  createdAt: number
}

interface GenerateRequest extends BaseRequest {
  onRetry?: RetryListener
  type: 'generate'
  prompt: string
  system?: string
  onProgress?: (textSoFar: string) => void
}

interface ChatRequest extends BaseRequest {
  onRetry?: RetryListener
  type: 'chat'
  messages: ChatMessage[]
  tools?: LLMTool[]
}

type QueuedRequest = GenerateRequest | ChatRequest

export interface QueueStats {
  pending: number
  processing: boolean
  totalProcessed: number
  totalFailed: number
}

class LLMQueue {
  private queue: QueuedRequest[] = []
  /** Cancels the current request: rejects it and ends any wait between retries */
  private abort: AbortController | null = null
  private processing = ref(false)
  private currentRequest = ref<string | null>(null)
  private stats = ref({ totalProcessed: 0, totalFailed: 0 })

  /**
   * Generate text (queued)
   */
  async generate(
    prompt: string,
    system?: string,
    priority = 0,
    onProgress?: (textSoFar: string) => void,
    options?: { onRetry?: RetryListener }
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const request: GenerateRequest = {
        id: crypto.randomUUID(),
        type: 'generate',
        prompt,
        system,
        onProgress,
        onRetry: options?.onRetry,
        priority,
        resolve: resolve as (value: unknown) => void,
        reject,
        createdAt: Date.now(),
      }

      this.insertByPriority(request)
      this.processNext()
    })
  }

  /**
   * Chat with tools (queued)
   */
  async chat(
    messages: ChatMessage[],
    tools?: LLMTool[],
    options?: { onRetry?: RetryListener }
  ): Promise<{ message: ChatMessage }> {
    return new Promise((resolve, reject) => {
      const request: ChatRequest = {
        id: crypto.randomUUID(),
        type: 'chat',
        messages,
        tools,
        onRetry: options?.onRetry,
        priority: 10, // Chat gets higher priority
        resolve: resolve as (value: unknown) => void,
        reject,
        createdAt: Date.now(),
      }

      this.insertByPriority(request)
      this.processNext()
    })
  }

  /**
   * Insert request by priority
   */
  private insertByPriority(request: QueuedRequest) {
    const insertIndex = this.queue.findIndex(r => r.priority < request.priority)
    if (insertIndex === -1) {
      this.queue.push(request)
    } else {
      this.queue.splice(insertIndex, 0, request)
    }
  }

  /**
   * Process next request in queue
   *
   * Each request owns its abort controller. Cancelling rejects the request at
   * once and frees the queue for the next one; the provider call is left to
   * finish unheard, since the HTTP paths cannot all be aborted. Stop used to
   * abort only the wait between retries, so the call ran on for up to its
   * timeout and every request after Stop, a new run included, waited behind
   * it (PRODUCT_DESIGN.md > Stopping a request).
   */
  private async processNext() {
    if (this.processing.value || this.queue.length === 0) return

    this.processing.value = true
    const abort = new AbortController()
    this.abort = abort
    const request = this.queue.shift()!
    this.currentRequest.value = request.id

    const cancelled = new Promise<never>((_, reject) => {
      abort.signal.addEventListener('abort', () => reject(new Error('Cancelled')), { once: true })
    })
    const retryOptions = {
      signal: abort.signal,
      // The caller sees the retry too, so a failing provider looks
      // different from a crash (PRODUCT_DESIGN.md > Retrying a provider failure)
      onRetry: (attempt: number, error: Error, delayMs: number) => {
        console.log(`[LLM Queue] Retry ${attempt} after ${delayMs}ms: ${error.message}`)
        request.onRetry?.(attempt, error, delayMs)
      },
    }

    try {
      const provider = providerRegistry.getActiveProvider()
      const work = request.type === 'generate'
        ? withRetry(async () => {
            if (abort.signal.aborted) throw new Error('Cancelled')
            return provider.generate({
              prompt: request.prompt,
              system: request.system,
              onProgress: request.onProgress,
            })
          }, retryOptions).then(result => result.content as unknown)
        : withRetry(async () => {
            if (abort.signal.aborted) throw new Error('Cancelled')
            return provider.chat({
              messages: request.messages.map(m => ({
                role: m.role,
                content: m.content,
                tool_calls: m.tool_calls,
                tool_call_id: m.tool_call_id,
              })),
              tools: request.tools,
            })
          }, retryOptions) as Promise<unknown>

      const result = await Promise.race([work, cancelled])
      this.stats.value.totalProcessed++
      request.resolve(result)
    } catch (e: unknown) {
      if (!abort.signal.aborted) this.stats.value.totalFailed++
      request.reject(e instanceof Error ? e : new Error(String(e)))
    } finally {
      this.processing.value = false
      this.currentRequest.value = null
      if (this.abort === abort) this.abort = null

      // Process next
      if (this.queue.length > 0) {
        this.processNext()
      }
    }
  }

  /**
   * Cancel current request and clear queue
   */
  cancel() {
    this.abort?.abort()

    // Reject all pending
    for (const request of this.queue) {
      request.reject(new Error('Cancelled'))
    }
    this.queue = []
  }

  /**
   * Cancel current only
   */
  cancelCurrent() {
    this.abort?.abort()
  }

  /**
   * Get stats
   */
  getStats(): QueueStats {
    return {
      pending: this.queue.length,
      processing: this.processing.value,
      ...this.stats.value,
    }
  }

  /**
   * Reactive state
   *
   * One value, created once: a getter that built a fresh `computed` per access
   * handed every reader a different value to watch
   * (PRODUCT_DESIGN.md > Reads that stay live).
   */
  private readonly pending = computed(() => this.queue.length)

  get pendingCount() {
    return this.pending
  }

  get isProcessing() {
    return this.processing
  }
}

// Singleton - THE ONLY way to call LLMs
export const llmQueue = new LLMQueue()
