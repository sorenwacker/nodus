/**
 * Whether Zotero is connected follows the credentials as they change
 * (PRODUCT_DESIGN.md > Zotero connection state).
 *
 * The state was a computed over localStorage and a plain Map, which Vue does
 * not track: it was evaluated once and kept. A user who entered a user id and
 * key in Settings did not see the library sections until the panel was
 * opened again, and clearing them left the sections showing.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn().mockResolvedValue(true) }))

import { useZotero } from '../composables/useZotero'
import { zoteroStorage } from '../lib/storage'

beforeEach(() => {
  localStorage.clear()
  zoteroStorage.clear()
})

describe('the Zotero connection state', () => {
  it('turns on once a user id and key are entered', () => {
    const { isConnected } = useZotero()
    expect(isConnected.value).toBe(false)

    zoteroStorage.setUserId('12345')
    zoteroStorage.setApiKey('example-key')

    expect(isConnected.value).toBe(true)
  })

  it('turns off when the credentials are cleared', () => {
    zoteroStorage.setUserId('12345')
    zoteroStorage.setApiKey('example-key')
    const { isConnected } = useZotero()
    expect(isConnected.value).toBe(true)

    zoteroStorage.setApiKey('')

    expect(isConnected.value).toBe(false)
  })

  it('turns off when the user id is removed', () => {
    zoteroStorage.setUserId('12345')
    zoteroStorage.setApiKey('example-key')
    const { isConnected } = useZotero()
    expect(isConnected.value).toBe(true)

    zoteroStorage.setUserId('')

    expect(isConnected.value).toBe(false)
  })
})
