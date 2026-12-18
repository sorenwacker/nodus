/**
 * OpenAI-Compatible Provider
 * Works with any OpenAI-compatible API (LM Studio, LocalAI, vLLM, text-generation-webui, etc.)
 */

import { httpFetch, httpStreamFetch } from './http'
import { probeProvider } from './availability'
import { createSseAccumulator } from './sse'
import type {
  ILLMProvider,
  GenerateOptions,
  ChatOptions,
  GenerateResult,
  ChatResult,
  ProviderModel,
  LLMMessage,
} from './types'
import { extractToolCallsFromContent, parseOpenAIToolCalls } from './toolCallParser'

/**
 * Sanitize message content by removing model-specific control tags
 * Some models (Qwen) output tags like <|channel|>, <|message|>, <|end|> that
 * can cause errors if sent back in subsequent requests
 */
function sanitizeContent(content: string | undefined): string {
  if (!content) return ''
  // Remove Qwen-style control tags
  return content
    .replace(/<\|channel\|>.*?(?=<\||$)/gs, '')
    .replace(/<\|message\|>/g, '')
    .replace(/<\|end\|>/g, '')
    .replace(/<\|constrain\|>/g, '')
    .trim()
}

/**
 * What a status means, for when the provider sent nothing to quote.
 *
 * A gateway that times out sends no body, so the error read as an empty object
 * - "API error 504: {}" - which tells the user nothing
 * (PRODUCT_DESIGN.md > Retrying a provider failure).
 */
/**
 * The message in an error body the provider sent as plain JSON rather than
 * as a stream. null, not {}: a body that failed to parse and a body that is
 * genuinely empty both used to be shown as the provider's own words
 * (PRODUCT_DESIGN.md > Retrying a provider failure).
 */
function quotedError(body: string): string | null {
  if (!body.trim()) return null
  try {
    const error = JSON.parse(body)
    return (
      error?.error?.message ||
      error?.message ||
      error?.detail ||
      (error && Object.keys(error).length > 0 ? JSON.stringify(error) : null)
    )
  } catch {
    return body.slice(0, 300)
  }
}

function statusMeaning(status: number): string {
  switch (status) {
    case 504:
      return 'the gateway timed out waiting for the model'
    case 502:
      return 'the gateway could not reach the model'
    case 503:
      return 'the provider is unavailable'
    case 429:
      return 'the provider is rate limiting this key'
    case 401:
    case 403:
      return 'the provider rejected the credentials'
    default:
      return 'the provider sent no message'
  }
}

export class OpenAICompatibleProvider implements ILLMProvider {
  readonly id = 'openai-compatible'
  readonly name = 'OpenAI Compatible'
  readonly requiresApiKey = false  // API key is optional

  private apiKey = ''
  private baseUrl = 'http://localhost:1234/v1'  // LM Studio default
  private model = ''
  private timeout = 300000  // 5 min for local models
  private contextLength = 4096
  private maxTokens = 4096

  configure(config: Record<string, unknown>): void {
    if (config.apiKey !== undefined) this.apiKey = config.apiKey as string
    if (config.baseUrl) this.baseUrl = config.baseUrl as string
    if (config.model) this.model = config.model as string
    if (config.timeout) this.timeout = config.timeout as number
    if (config.contextLength) this.contextLength = config.contextLength as number
    if (config.maxTokens) this.maxTokens = config.maxTokens as number
  }

  getConfig(): Record<string, unknown> {
    return {
      apiKey: this.apiKey ? '***' : '',
      baseUrl: this.baseUrl,
      model: this.model,
      timeout: this.timeout,
      contextLength: this.contextLength,
      maxTokens: this.maxTokens,
      hasApiKey: !!this.apiKey,
    }
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`
    }
    return headers
  }

  /**
   * Why the last availability check failed, so the interface can say whether
   * the endpoint refused the key or could not be reached at all
   */
  lastAvailabilityError: string | null = null

  /**
   * Whether the application can get an answer from this provider.
   *
   * Tested with a one-token completion rather than a model listing: the listing
   * can answer while completions fail on authorisation, gateway routing or
   * timeout, and a green light beside a failing provider is worse than none
   * (PRODUCT_DESIGN.md > Provider status).
   */
  async isAvailable(): Promise<boolean> {
    const { available, reason } = await probeProvider(() =>
      httpFetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          model: this.model || undefined,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1,
        }),
        connectTimeout: 5000,
      })
    )
    this.lastAvailabilityError = reason
    return available
  }

  async listModels(): Promise<ProviderModel[]> {
    try {
      const response = await httpFetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.getHeaders(),
        connectTimeout: 10000,
      })

      if (!response.ok) return []

      const data = await response.json()
      // Don't filter - show all models from the endpoint
      return (data.data || [])
        .map((m: { id: string; name?: string }) => ({
          id: m.id,
          name: m.name || m.id,
        }))
        .sort((a: ProviderModel, b: ProviderModel) => a.name.localeCompare(b.name))
    } catch {
      return []
    }
  }

  async generate(options: GenerateOptions): Promise<GenerateResult> {
    if (!this.model) {
      throw new Error('No model selected')
    }

    const messages: Array<{ role: string; content: string }> = []
    if (options.system) {
      messages.push({ role: 'system', content: options.system })
    }
    messages.push({ role: 'user', content: options.prompt })

    // Streamed: a long generation arriving in one buffered body looks like a
    // stalled connection to anything in between, and gets cut
    // (PRODUCT_DESIGN.md > Streaming responses)
    const sse = createSseAccumulator()
    let raw = ''
    const status = await httpStreamFetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        model: this.model,
        messages,
        max_tokens: options.maxTokens ?? this.maxTokens,
        stream: true,
      }),
      connectTimeout: this.timeout,
      onChunk: chunk => {
        raw += chunk
        const before = sse.text().length
        sse.push(chunk)
        // Reported per chunk so a caller can time the first byte
        // (PRODUCT_DESIGN.md > Sending a test message)
        if (sse.text().length > before) options.onProgress?.(sse.text())
      },
    })

    // The stream has closed: dispatch whatever it left buffered, since a server
    // that ends without a final blank line would otherwise lose its last event
    // (PRODUCT_DESIGN.md > Reading an event stream)
    sse.flush()

    if (status < 200 || status >= 300) {
      throw new Error(`API error ${status}: ${sse.error() || quotedError(raw) || statusMeaning(status)}`)
    }
    const streamError = sse.error()
    if (streamError) throw new Error(`API error: ${streamError}`)
    // A stream that stopped early would otherwise pass off a truncated
    // generation as a complete answer
    if (!sse.done()) throw new Error('The response ended before it was complete')

    return { content: sse.text() }
  }

  async chat(options: ChatOptions): Promise<ChatResult> {
    if (!this.model) {
      throw new Error('No model selected')
    }

    const tools = options.tools?.map(t => ({
      type: 'function' as const,
      function: {
        name: t.function.name,
        description: t.function.description,
        parameters: t.function.parameters,
      },
    }))

    // Sanitize message content to remove model-specific control tags
    const sanitizedMessages = options.messages.map(m => ({
      ...m,
      content: typeof m.content === 'string' ? sanitizeContent(m.content) : m.content,
    }))

    // Streamed like generate: buffered, the answer after a long read looked
    // stalled to the gateway in front of the model
    // (PRODUCT_DESIGN.md > Streaming responses)
    const sse = createSseAccumulator()
    // A refusal arrives as a plain JSON body, not as events
    let raw = ''
    const status = await httpStreamFetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        model: this.model,
        messages: sanitizedMessages,
        max_tokens: this.maxTokens,
        stream: true,
        ...(tools && tools.length > 0 ? { tools, tool_choice: 'auto' } : {}),
      }),
      connectTimeout: this.timeout,
      onChunk: chunk => {
        raw += chunk
        sse.push(chunk)
      },
    })
    sse.flush()

    if (status < 200 || status >= 300) {
      throw new Error(`API error ${status}: ${sse.error() || quotedError(raw) || statusMeaning(status)}`)
    }
    const streamError = sse.error()
    if (streamError) throw new Error(`API error: ${streamError}`)
    // As in generate(): a reply cut short is not a reply. The agent took
    // partial text, or a tool call with half its arguments, as complete, and
    // the retry never saw an error (PRODUCT_DESIGN.md > Streaming responses)
    if (!sse.done()) throw new Error('The response ended before it was complete')

    const message: LLMMessage = {
      role: 'assistant',
      content: sse.text(),
    }

    const streamed = sse.toolCalls()
    if (streamed.length > 0) {
      message.tool_calls = parseOpenAIToolCalls(streamed.map(c => ({ id: c.id ?? '', function: c.function })))
    }

    // Fallback: extract tool calls from content if model outputs raw format
    // Handles models that output <|channel|>commentary to=func_name ... {"args"}
    if (!message.tool_calls?.length && message.content) {
      const extracted = extractToolCallsFromContent(message.content)
      if (extracted.length > 0) {
        message.tool_calls = extracted
        message.content = ''
      }
    }

    return { message }
  }
}
