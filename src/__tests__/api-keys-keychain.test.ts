/**
 * API keys live in the operating system's credential store, never in
 * localStorage (PRODUCT_DESIGN.md > API keys).
 *
 * localStorage is a plain file in the app's data folder: a backup or a
 * synchronised home folder carried the LLM, web search and Zotero keys with it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const invokeMock = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invokeMock(...args) }))

const SECRET = 'sk-test-0000'

async function load() {
  vi.resetModules()
  const apiKeys = await import('../lib/apiKeys')
  const storage = await import('../lib/storage')
  return { ...apiKeys, ...storage }
}

function storedKeyCalls() {
  return invokeMock.mock.calls.filter(([command]) => command === 'set_api_key').map(([, args]) => args)
}

function localStorageText(): string {
  return Object.keys(localStorage)
    .map(key => `${key}=${localStorage.getItem(key)}`)
    .join('\n')
}

describe('API keys in the credential store', () => {
  beforeEach(() => {
    localStorage.clear()
    invokeMock.mockReset()
    invokeMock.mockImplementation(async (command: string) => (command === 'get_api_keys' ? {} : undefined))
  })

  it('keeps an LLM provider key out of localStorage and in the store', async () => {
    const { llmStorage, flushApiKeys } = await load()
    llmStorage.setProviderConfig('openai', { apiKey: SECRET, model: 'gpt-test' })
    await flushApiKeys()

    expect(localStorageText()).not.toContain(SECRET)
    expect(llmStorage.getProviderConfig('openai')).toMatchObject({ apiKey: SECRET, model: 'gpt-test' })
    expect(storedKeyCalls()).toContainEqual({ name: 'llm-openai', value: SECRET })
  })

  it('keeps the web search key out of localStorage and in the store', async () => {
    const { llmStorage, flushApiKeys } = await load()
    llmStorage.setSearchApiKey(SECRET)
    await flushApiKeys()

    expect(localStorageText()).not.toContain(SECRET)
    expect(llmStorage.getSearchApiKey()).toBe(SECRET)
    expect(storedKeyCalls()).toContainEqual({ name: 'web-search', value: SECRET })
  })

  it('keeps the Zotero key out of localStorage and in the store', async () => {
    const { zoteroStorage, flushApiKeys } = await load()
    zoteroStorage.setApiKey(SECRET)
    await flushApiKeys()

    expect(localStorageText()).not.toContain(SECRET)
    expect(zoteroStorage.getApiKey()).toBe(SECRET)
    expect(storedKeyCalls()).toContainEqual({ name: 'zotero', value: SECRET })
  })

  it('writes a key typed one character at a time to the store once', async () => {
    const { llmStorage, flushApiKeys } = await load()
    for (let i = 1; i <= SECRET.length; i++) llmStorage.setSearchApiKey(SECRET.slice(0, i))
    await flushApiKeys()

    expect(storedKeyCalls()).toEqual([{ name: 'web-search', value: SECRET }])
  })

  it('reads the keys held in the store at startup', async () => {
    invokeMock.mockImplementation(async (command: string) =>
      command === 'get_api_keys' ? { 'llm-anthropic': SECRET, zotero: 'zotero-key', 'web-search': 'search-key' } : undefined
    )
    const { loadApiKeys, llmStorage, zoteroStorage } = await load()
    await loadApiKeys()

    expect(llmStorage.getProviderConfig('anthropic').apiKey).toBe(SECRET)
    llmStorage.setProvider('anthropic')
    expect(llmStorage.isLLMConfigured()).toBe(true)
    expect(zoteroStorage.getApiKey()).toBe('zotero-key')
    expect(llmStorage.getSearchApiKey()).toBe('search-key')
  })

  it('moves keys an earlier version left in localStorage into the store', async () => {
    localStorage.setItem('nodus_search_api_key', 'old-search')
    localStorage.setItem('nodus_zotero_api_key', 'old-zotero')
    localStorage.setItem('nodus_llm_provider_configs', JSON.stringify({ openai: { apiKey: 'old-llm', model: 'm' } }))

    const { loadApiKeys, llmStorage, zoteroStorage } = await load()
    await loadApiKeys()

    expect(storedKeyCalls()).toEqual(
      expect.arrayContaining([
        { name: 'web-search', value: 'old-search' },
        { name: 'zotero', value: 'old-zotero' },
        { name: 'llm-openai', value: 'old-llm' },
      ])
    )
    expect(localStorageText()).not.toMatch(/old-search|old-zotero|old-llm/)
    expect(llmStorage.getProviderConfig('openai')).toMatchObject({ apiKey: 'old-llm', model: 'm' })
    expect(llmStorage.getSearchApiKey()).toBe('old-search')
    expect(zoteroStorage.getApiKey()).toBe('old-zotero')
  })

  it('leaves a key in localStorage when the store refuses it, and still uses it', async () => {
    localStorage.setItem('nodus_zotero_api_key', 'old-zotero')
    invokeMock.mockImplementation(async (command: string) => {
      if (command === 'get_api_keys') return {}
      throw new Error('no secret service')
    })

    const { loadApiKeys, zoteroStorage, keyStoreAvailable } = await load()
    await loadApiKeys()

    expect(localStorage.getItem('nodus_zotero_api_key')).toBe('old-zotero')
    expect(zoteroStorage.getApiKey()).toBe('old-zotero')
    expect(keyStoreAvailable.value).toBe(false)
  })

  it('reports an unreachable store instead of failing the start', async () => {
    invokeMock.mockRejectedValue(new Error('no secret service'))
    const { loadApiKeys, keyStoreAvailable } = await load()

    await expect(loadApiKeys()).resolves.toBeUndefined()
    expect(keyStoreAvailable.value).toBe(false)
  })
})

describe('no key reaches localStorage', () => {
  const SRC = resolve(__dirname, '..')
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap(entry => {
      const path = join(dir, entry)
      if (statSync(path).isDirectory()) return entry === '__tests__' ? [] : files(path)
      return /\.(ts|vue)$/.test(entry) ? [path] : []
    })
  }

  it('writes no key to localStorage, and names the old locations only where keys are moved out', () => {
    const offenders: string[] = []
    for (const file of files(SRC)) {
      const text = readFileSync(file, 'utf8')
      const where = file.replace(SRC, 'src')
      for (const call of text.match(/localStorage\.setItem\(\s*[^,]+/g) ?? []) {
        if (/api_?key|token|secret/i.test(call)) offenders.push(`${where}: ${call}`)
      }
      if (!file.endsWith(join('lib', 'apiKeys.ts')) && /nodus_(search|zotero)_api_key/.test(text)) {
        offenders.push(`${where}: names an old key location`)
      }
    }
    expect(offenders).toEqual([])
  })
})
