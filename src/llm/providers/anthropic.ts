/**
 * Anthropic Provider
 * Claude API
 */

import { probeProvider } from './availability'
import { httpFetch } from './http'
import type {
  ILLMProvider,
  GenerateOptions,
  ChatOptions,
  GenerateResult,
  ChatResult,
  ProviderModel,
  LLMMessage,
} from './types'

/**
 * The model a new configuration uses. The settings panel reads it from here,
 * so there is one copy: a retired Claude 3.5 model was the default in both
 * places, and a configuration that kept it failed on every request
 * (features.md > Supported Providers).
 */
export const ANTHROPIC_DEFAULT_MODEL = 'claude-opus-5-5'

/** Offered when /v1/models cannot be read; current models only */
export const ANTHROPIC_FALLBACK_MODELS: ProviderModel[] = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
]

export class AnthropicProvider implements ILLMProvider {
  readonly id = 'anthropic'
  readonly name = 'Anthropic (Claude)'
  readonly requiresApiKey = true

  private apiKey = ''
  private baseUrl = 'https://api.anthropic.com'
  private model = ANTHROPIC_DEFAULT_MODEL
  private timeout = 60000
  private maxTokens = 4096
  /** Used by the agent to budget its prompt; the API itself takes no such setting */
  private contextLength = 4096

  configure(config: Record<string, unknown>): void {
    if (config.apiKey) this.apiKey = config.apiKey as string
    if (config.baseUrl) this.baseUrl = config.baseUrl as string
    if (config.model) this.model = config.model as string
    if (config.timeout) this.timeout = config.timeout as number
    if (config.maxTokens) this.maxTokens = config.maxTokens as number
    if (config.contextLength) this.contextLength = config.contextLength as number
  }

  getConfig(): Record<string, unknown> {
    return {
      apiKey: this.apiKey ? '***' : '',
      baseUrl: this.baseUrl,
      model: this.model,
      timeout: this.timeout,
      maxTokens: this.maxTokens,
      contextLength: this.contextLength,
      hasApiKey: !!this.apiKey,
    }
  }

  lastAvailabilityError: string | null = null

  /**
   * Whether the application can get an answer from this provider.
   *
   * Probed with a one-token completion against the configured model. Probing a
   * hardcoded legacy model and reading any status other than 401 as online
   * showed green beside a model that answered nothing
   * (PRODUCT_DESIGN.md > Provider status).
   */
  async isAvailable(): Promise<boolean> {
    if (!this.apiKey) {
      this.lastAvailabilityError = 'No API key configured'
      return false
    }
    const { available, reason } = await probeProvider(() =>
      httpFetch(`${this.baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'hi' }],
        }),
        connectTimeout: 10000,
      })
    )
    this.lastAvailabilityError = reason
    return available
  }

  async listModels(): Promise<ProviderModel[]> {
    if (!this.apiKey) {
      return []
    }

    try {
      const response = await httpFetch(`${this.baseUrl}/v1/models`, {
        method: 'GET',
        headers: {
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        connectTimeout: 10000,
      })

      if (response.ok) {
        const data = await response.json()
        const models = (data.data || [])
          .map((m: { id: string; display_name?: string }) => ({
            id: m.id,
            name: m.display_name || m.id,
          }))
          .sort((a: ProviderModel, b: ProviderModel) => a.name.localeCompare(b.name))

        if (models.length > 0) {
          return models
        }
      }
    } catch {
      // Models endpoint not available, use fallback
    }

    return ANTHROPIC_FALLBACK_MODELS
  }

  async generate(options: GenerateOptions): Promise<GenerateResult> {
    if (!this.apiKey) {
      throw new Error('Anthropic API key not configured')
    }

    // Use prefill to prevent preambles - assistant message forces model to continue directly
    const messages = [
      { role: 'user' as const, content: options.prompt },
    ]

    const response = await httpFetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.maxTokens,
        system: options.system,
        messages,
      }),
      connectTimeout: this.timeout,
    })

    if (!response.ok) {
      const errorText = await response.text()
      // The parsed message is what the user needs: a bad key, a rate limit and
      // an unknown model are different problems. Throwing it inside the `try`
      // meant the sibling `catch` replaced every one of them with the status
      // line (PRODUCT_DESIGN.md > Reporting a provider failure).
      let message = `Anthropic error: ${response.status}`
      try {
        const parsed = JSON.parse(errorText)
        if (parsed.error?.message) message = parsed.error.message
      } catch {
        // Not JSON: the status line is all there is
      }
      throw new Error(message)
    }

    const data = await response.json()
    return { content: data.content?.[0]?.text || '' }
  }

  async chat(options: ChatOptions): Promise<ChatResult> {
    if (!this.apiKey) {
      throw new Error('Anthropic API key not configured')
    }

    let systemPrompt: string | undefined
    type ContentBlock =
      | { type: 'text'; text: string }
      | { type: 'tool_use'; id: string; name: string; input: unknown }
      | { type: 'tool_result'; tool_use_id: string; content: string }
    const messages: Array<{ role: 'user' | 'assistant'; content: string | ContentBlock[] }> = []

    for (const msg of options.messages) {
      if (msg.role === 'system') {
        systemPrompt = msg.content
      } else if (msg.role === 'assistant') {
        // Tool calls must become tool_use blocks; dropping them (or sending
        // empty text blocks) makes the API reject or ignore the tool loop
        const blocks: ContentBlock[] = []
        if (msg.content) blocks.push({ type: 'text', text: msg.content })
        for (const tc of msg.tool_calls || []) {
          let input: unknown
          try {
            input = JSON.parse(tc.function.arguments)
          } catch {
            input = {}
          }
          blocks.push({ type: 'tool_use', id: tc.id || '', name: tc.function.name, input })
        }
        if (msg.tool_calls?.length) {
          messages.push({ role: 'assistant', content: blocks })
        } else if (msg.content) {
          messages.push({ role: 'assistant', content: msg.content })
        }
      } else if (msg.role === 'tool') {
        // Tool results are user-turn tool_result blocks; consecutive results
        // for one assistant turn belong in a single user message
        const block: ContentBlock = {
          type: 'tool_result',
          tool_use_id: msg.tool_call_id || '',
          content: msg.content,
        }
        const last = messages[messages.length - 1]
        if (last && last.role === 'user' && Array.isArray(last.content)) {
          last.content.push(block)
        } else {
          messages.push({ role: 'user', content: [block] })
        }
      } else {
        messages.push({ role: 'user', content: msg.content })
      }
    }

    const tools = options.tools?.map(t => ({
      name: t.function.name,
      description: t.function.description,
      input_schema: t.function.parameters,
    }))

    const response = await httpFetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.maxTokens,
        system: systemPrompt,
        messages,
        tools: tools && tools.length > 0 ? tools : undefined,
      }),
      connectTimeout: this.timeout,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.error?.message || `Anthropic error: ${response.status}`)
    }

    const data = await response.json()
    const message: LLMMessage = { role: 'assistant', content: '' }

    for (const block of data.content || []) {
      if (block.type === 'text') {
        message.content += block.text
      } else if (block.type === 'tool_use') {
        if (!message.tool_calls) message.tool_calls = []
        message.tool_calls.push({
          id: block.id,
          type: 'function' as const,
          function: {
            name: block.name,
            arguments: JSON.stringify(block.input),
          },
        })
      }
    }

    return { message }
  }
}
