/**
 * API keys, kept in the operating system's credential store through the
 * backend (PRODUCT_DESIGN.md > API keys).
 *
 * The keys are read once at startup into memory and read from there, so the
 * settings getters stay synchronous. A key typed into Settings is written to
 * the store once typing pauses, not on every keystroke.
 */
import { ref, reactive } from 'vue'
import { invoke } from '@tauri-apps/api/core'

/** The names the backend accepts */
export type ApiKeyName = `llm-${string}` | 'web-search' | 'zotero'

/** Where earlier versions kept keys in localStorage; read only to move them out */
const OLD_SEARCH_KEY = 'nodus_search_api_key'
const OLD_ZOTERO_KEY = 'nodus_zotero_api_key'
const PROVIDER_CONFIGS = 'nodus_llm_provider_configs'

/** Debounce for writes from a key field, so a key is stored once, not per keystroke */
const WRITE_DELAY_MS = 600

/** Reactive, so state derived from a key - Zotero being connected - follows it as it changes */
const keys = reactive(new Map<string, string>())
const pendingWrites = new Map<string, ReturnType<typeof setTimeout>>()
const inFlight = new Set<Promise<boolean>>()

/** Whether the credential store could be reached; Settings warns when it could not */
export const keyStoreAvailable = ref(true)

export function getApiKey(name: ApiKeyName): string {
  return keys.get(name) ?? ''
}

/** Names of the LLM providers that have a key */
export function llmProvidersWithKeys(): string[] {
  return [...keys.keys()].filter(name => name.startsWith('llm-')).map(name => name.slice(4))
}

/** Use a key at once and store it once typing pauses; an empty value removes it */
export function setApiKey(name: ApiKeyName, value: string): void {
  if (getApiKey(name) === value && !pendingWrites.has(name)) return
  remember(name, value)
  clearTimeout(pendingWrites.get(name))
  pendingWrites.set(
    name,
    setTimeout(() => {
      pendingWrites.delete(name)
      void write(name, value)
    }, WRITE_DELAY_MS)
  )
}

/** Write every pending key now and wait for the store */
export async function flushApiKeys(): Promise<void> {
  for (const [name, timer] of pendingWrites) {
    clearTimeout(timer)
    pendingWrites.delete(name)
    void write(name as ApiKeyName, getApiKey(name as ApiKeyName))
  }
  await Promise.all(inFlight)
}

/** Read the stored keys, then move any key an earlier version left in localStorage */
export async function loadApiKeys(): Promise<void> {
  try {
    const stored = await invoke<Record<string, string>>('get_api_keys')
    for (const [name, value] of Object.entries(stored ?? {})) keys.set(name, value)
    keyStoreAvailable.value = true
  } catch {
    keyStoreAvailable.value = false
  }
  await moveOldKeys()
}

function remember(name: string, value: string): void {
  if (value) keys.set(name, value)
  else keys.delete(name)
}

function write(name: ApiKeyName, value: string): Promise<boolean> {
  const request = invoke('set_api_key', { name, value }).then(
    () => {
      keyStoreAvailable.value = true
      return true
    },
    () => {
      keyStoreAvailable.value = false
      return false
    }
  )
  inFlight.add(request)
  void request.finally(() => inFlight.delete(request))
  return request
}

/** A key is removed from localStorage only once the store holds it */
async function moveOldKeys(): Promise<void> {
  for (const [location, name] of [
    [OLD_SEARCH_KEY, 'web-search'],
    [OLD_ZOTERO_KEY, 'zotero'],
  ] as const) {
    const value = localStorage.getItem(location)
    if (!value) continue
    remember(name, value)
    if (await write(name, value)) localStorage.removeItem(location)
  }

  let configs: Record<string, Record<string, unknown>>
  try {
    configs = JSON.parse(localStorage.getItem(PROVIDER_CONFIGS) || '{}')
  } catch {
    return
  }
  let changed = false
  for (const [provider, config] of Object.entries(configs)) {
    const value = config?.apiKey
    if (typeof value !== 'string' || !value) continue
    const name: ApiKeyName = `llm-${provider}`
    remember(name, value)
    if (await write(name, value)) {
      delete config.apiKey
      changed = true
    }
  }
  if (changed) localStorage.setItem(PROVIDER_CONFIGS, JSON.stringify(configs))
}
