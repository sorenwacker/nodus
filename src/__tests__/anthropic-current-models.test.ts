/**
 * The Anthropic provider names models Anthropic serves
 * (features.md > Supported Providers).
 *
 * Its default and the list offered when /v1/models cannot be read named
 * Claude 3 and 3.5 models Anthropic has retired, so a configuration that kept
 * the default failed on every request. The settings panel kept its own copy
 * of the default.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'

const mockHttpFetch = vi.hoisted(() => vi.fn())
vi.mock('../llm/providers/http', () => ({ httpFetch: mockHttpFetch }))

import { AnthropicProvider, ANTHROPIC_DEFAULT_MODEL, ANTHROPIC_FALLBACK_MODELS } from '../llm/providers/anthropic'

const RETIRED = /claude-(3|instant|2)[-.]|claude-sonnet-4-20250514/

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (name === '__tests__' || name === 'node_modules') return []
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|vue)$/.test(name) ? [path] : []
  })
}

describe('the Anthropic models the application names', () => {
  it('default to a current model', () => {
    expect(ANTHROPIC_DEFAULT_MODEL).toBe('claude-opus-5-5')
    expect(new AnthropicProvider().getConfig().model).toBe(ANTHROPIC_DEFAULT_MODEL)
  })

  it('are current models when the model list cannot be read', async () => {
    mockHttpFetch.mockRejectedValue(new Error('offline'))
    const provider = new AnthropicProvider()
    provider.configure({ apiKey: 'test-key' })

    const offered = await provider.listModels()

    expect(offered).toEqual(ANTHROPIC_FALLBACK_MODELS)
    expect(offered.map(m => m.id)).toContain(ANTHROPIC_DEFAULT_MODEL)
    for (const { id } of offered) expect(id).not.toMatch(RETIRED)
  })

  it('name no retired model anywhere in the source', () => {
    const named = sourceFiles(resolve(__dirname, '..')).filter(f => RETIRED.test(readFileSync(f, 'utf-8')))
    expect(named).toEqual([])
  })

  it('have one default, which the settings panel reads', () => {
    const panel = readFileSync(resolve(__dirname, '../components/settings/LLMSettingsPanel.vue'), 'utf-8')
    expect(panel).toContain('ANTHROPIC_DEFAULT_MODEL')
    expect(panel).not.toMatch(/'claude-[a-z0-9-]+'/)
  })
})
