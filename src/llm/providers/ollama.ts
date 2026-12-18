/**
 * Ollama Provider
 * Local LLM inference via Ollama
 */

import { probeProvider } from './availability'
import type {
  ILLMProvider,
  GenerateOptions,
  ChatOptions,
  GenerateResult,
  ChatResult,
  ProviderModel,
  LLMMessage,
} from './types'
import { extractToolCallsFromContent, parseOllamaToolCalls } from './toolCallParser'

/**
 * The agent keeps a tool call's arguments as a JSON string, as OpenAI sends
 * them. Ollama's chat API takes an object, and refused the second request of
 * a tool loop when the history carried strings.
 */
function withArgumentObjects(message: LLMMessage): LLMMessage | Record<string, unknown> {
  if (!message.tool_calls?.length) return message
  return {
    ...message,
    tool_calls: message.tool_calls.map(call => ({
      ...call,
      function: { ...call.function, arguments: argumentObject(call.function.arguments) },
    })),
  }
}

function argumentObject(args: unknown): Record<string, unknown> {
  if (typeof args !== 'string') return (args as Record<string, unknown>) ?? {}
  try {
    const parsed = JSON.parse(args)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export class OllamaProvider implements ILLMProvider {
  readonly id = 'ollama'
  readonly name = 'Ollama (Local)'
  readonly requiresApiKey = false

  private baseUrl = 'http://localhost:11434'
  private model = 'llama3.2'
  private contextLength = 4096
  private maxTokens = 4096
  private timeout = 300000  // 5 minutes for large context

  configure(config: Record<string, unknown>): void {
    if (config.baseUrl) this.baseUrl = config.baseUrl as string
    if (config.model) this.model = config.model as string
    if (config.contextLength) this.contextLength = config.contextLength as number
    if (config.timeout) this.timeout = config.timeout as number
    if (config.maxTokens) this.maxTokens = config.maxTokens as number
  }

  getConfig(): Record<string, unknown> {
    return {
      baseUrl: this.baseUrl,
      model: this.model,
      contextLength: this.contextLength,
      maxTokens: this.maxTokens,
      timeout: this.timeout,
    }
  }

  lastAvailabilityError: string | null = null

  /**
   * Whether the application can get an answer from this provider.
   *
   * Probed against the chat endpoint with the configured model. `/api/tags`
   * answers whenever the server is up, including when the configured model was
   * never pulled (PRODUCT_DESIGN.md > Provider status).
   */
  async isAvailable(): Promise<boolean> {
    const { available, reason } = await probeProvider(() =>
      fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'user', content: 'hi' }],
          stream: false,
          options: { num_predict: 1 },
        }),
        signal: AbortSignal.timeout(10000),
      })
    )
    this.lastAvailabilityError = reason
    return available
  }

  async listModels(): Promise<ProviderModel[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) return []

      const data = await response.json()
      return (data.models || []).map((m: { name: string }) => ({
        id: m.name,
        name: m.name,
      }))
    } catch {
      return []
    }
  }

  async generate(options: GenerateOptions): Promise<GenerateResult> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.timeout)
    const streaming = typeof options.onProgress === 'function'
    let serverAnswered = false

    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt: options.prompt,
          system: options.system,
          stream: streaming,
          options: {
            num_ctx: this.contextLength,
            num_predict: options.maxTokens ?? this.maxTokens,
          },
        }),
        signal: controller.signal,
      })

      // The server answered. Anything that fails from here is a problem with
      // the response, not with reaching Ollama
      // (PRODUCT_DESIGN.md > Reporting a provider failure).
      serverAnswered = true

      if (!response.ok) {
        clearTimeout(timeout)
        throw new Error(`Ollama error: ${response.status}`)
      }

      if (!streaming) {
        clearTimeout(timeout)
        const data = await response.json()
        return { content: data.response || '' }
      }

      // Streamed responses arrive as NDJSON. A network chunk can end mid-line,
      // so buffer the tail until its closing newline arrives. The answer is
      // complete only once the done line arrives: an error line Ollama sends
      // when generation fails was ignored, and a stream cut short returned
      // its partial text as the answer (PRODUCT_DESIGN.md > Streaming responses)
      const reader = response.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let content = ''
      let finished = false
      const readLine = (raw: string) => {
        const line = raw.trim()
        if (!line) return
        const data = JSON.parse(line)
        if (data.error) throw new Error(`Ollama error: ${data.error}`)
        if (data.response) {
          content += data.response
          options.onProgress!(content)
        }
        if (data.done) finished = true
      }
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let newline
        while ((newline = buffer.indexOf('\n')) !== -1) {
          readLine(buffer.slice(0, newline))
          buffer = buffer.slice(newline + 1)
        }
      }
      // The last line may arrive without its newline
      readLine(buffer + decoder.decode())
      clearTimeout(timeout)
      if (!finished) throw new Error('The response ended before it was complete')
      return { content }
    } catch (e: unknown) {
      clearTimeout(timeout)
      if (e instanceof Error && e.name === 'AbortError') {
        throw new Error('Request timed out', { cause: e })
      }
      if (e instanceof Error && e.message.startsWith('Ollama error')) {
        throw e
      }
      if (serverAnswered) {
        throw e instanceof Error ? e : new Error(String(e))
      }
      throw new Error('Cannot connect to Ollama. Start it with: ollama serve', { cause: e })
    }
  }

  async chat(options: ChatOptions): Promise<ChatResult> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.timeout)
    let serverAnswered = false

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: options.messages.map(withArgumentObjects),
          tools: options.tools,
          stream: false,
          options: {
            num_ctx: this.contextLength,
            num_predict: this.maxTokens,
          },
        }),
        signal: controller.signal,
      })

      clearTimeout(timeout)

      // The server answered; a failure past this point is not a connection
      // failure (PRODUCT_DESIGN.md > Reporting a provider failure)
      serverAnswered = true

      if (!response.ok) {
        throw new Error(`Ollama error: ${response.status}`)
      }

      const data = await response.json()
      const rawMessage = data.message || { role: 'assistant', content: '' }
      const message: LLMMessage = {
        role: rawMessage.role || 'assistant',
        content: rawMessage.content || '',
      }

      // Parse tool calls from Ollama response
      if (rawMessage.tool_calls && Array.isArray(rawMessage.tool_calls)) {
        message.tool_calls = parseOllamaToolCalls(rawMessage.tool_calls)
      }

      // Try to extract tool calls from content if model outputs raw format
      if (!message.tool_calls && message.content) {
        const extracted = extractToolCallsFromContent(message.content)
        if (extracted.length > 0) {
          message.tool_calls = extracted
          message.content = ''
        }
      }

      return { message }
    } catch (e: unknown) {
      clearTimeout(timeout)
      if (e instanceof Error && e.name === 'AbortError') {
        throw new Error('Request timed out', { cause: e })
      }
      if (serverAnswered) {
        throw e instanceof Error ? e : new Error(String(e))
      }
      throw new Error('Cannot connect to Ollama. Start it with: ollama serve', { cause: e })
    }
  }
}
