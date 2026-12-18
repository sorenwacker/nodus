/**
 * Every provider honours the context window and the response token limit set
 * in Settings (features.md > Supported Providers).
 *
 * The controls are shown for every provider and saved into each one's
 * configuration, but Anthropic and OpenAI dropped the context window, so the
 * agent budgeted a 200k-token model as 4096 tokens; and only Anthropic sent
 * the token limit, so the setting did nothing for the others.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const sent = vi.hoisted(() => [] as Array<Record<string, unknown>>)
const capture = vi.hoisted(() => async (_url: string, init: { body?: string }) => {
  if (init.body) sent.push(JSON.parse(init.body))
  throw new Error('captured')
})
vi.mock('../llm/providers/http', () => ({ httpFetch: capture, httpStreamFetch: capture }))

import { AnthropicProvider } from '../llm/providers/anthropic'
import { OpenAIProvider } from '../llm/providers/openai'
import { OpenAICompatibleProvider } from '../llm/providers/openai-compatible'
import { OllamaProvider } from '../llm/providers/ollama'
import type { ILLMProvider } from '../llm/providers/types'

/** Where each API takes the response token limit */
const PROVIDERS = [
  { name: 'anthropic', make: () => new AnthropicProvider(), limit: (b: Record<string, unknown>) => b.max_tokens },
  { name: 'openai', make: () => new OpenAIProvider(), limit: (b: Record<string, unknown>) => b.max_completion_tokens },
  { name: 'openai-compatible', make: () => new OpenAICompatibleProvider(), limit: (b: Record<string, unknown>) => b.max_tokens },
  { name: 'ollama', make: () => new OllamaProvider(), limit: (b: Record<string, unknown>) => (b.options as Record<string, unknown>)?.num_predict },
]

function configured(make: () => ILLMProvider) {
  const provider = make()
  provider.configure({ apiKey: 'test-key', model: 'test-model', contextLength: 32768, maxTokens: 777 })
  return provider
}

beforeEach(() => {
  sent.length = 0
  vi.stubGlobal('fetch', capture)
})

describe.each(PROVIDERS)('the $name provider', ({ make, limit }) => {
  it('reports the context window it was given', () => {
    expect(configured(make).getConfig().contextLength).toBe(32768)
  })

  it('reports the token limit it was given', () => {
    expect(configured(make).getConfig().maxTokens).toBe(777)
  })

  it('sends the token limit with a chat request', async () => {
    await configured(make).chat({ messages: [{ role: 'user', content: 'hi' }] }).catch(() => undefined)
    expect(sent.length).toBeGreaterThan(0)
    expect(limit(sent[0])).toBe(777)
  })

  it('sends the token limit with a completion request', async () => {
    await configured(make).generate({ prompt: 'hi' }).catch(() => undefined)
    expect(sent.length).toBeGreaterThan(0)
    expect(limit(sent[0])).toBe(777)
  })
})
