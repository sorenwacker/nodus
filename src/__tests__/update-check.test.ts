/**
 * Update checking (PRODUCT_DESIGN.md > Updates).
 *
 * An installed copy that never learns about a newer release is frozen on
 * whatever version its user first downloaded, so every fix reaches only the
 * people who happen to revisit the download page. Until updater signing
 * exists the app does not install in place: it links to the release page.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const { invokeMock, openExternalMock } = vi.hoisted(() => ({ invokeMock: vi.fn(), openExternalMock: vi.fn() }))

vi.mock('../lib/tauri', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
  openExternal: (url: string) => openExternalMock(url),
}))

const NEWER = {
  version: '2.0.0',
  current_version: '1.3.0',
  url: 'https://github.com/sorenwacker/nodus/releases/tag/v2.0.0',
}

async function loadComposable() {
  vi.resetModules()
  const module = await import('../composables/useUpdateCheck')
  return module.useUpdateCheck()
}

describe('update check', () => {
  beforeEach(() => {
    localStorage.clear()
    invokeMock.mockReset()
    openExternalMock.mockReset()
  })

  it('reports the newer version when one exists', async () => {
    invokeMock.mockResolvedValue(NEWER)

    const updater = await loadComposable()
    await updater.checkForUpdate()

    expect(invokeMock).toHaveBeenCalledWith('check_for_newer_release')
    expect(updater.available.value).toEqual({ version: '2.0.0', currentVersion: '1.3.0', url: NEWER.url })
  })

  it('reports nothing when the installed copy is current', async () => {
    invokeMock.mockResolvedValue(null)

    const updater = await loadComposable()
    await updater.checkForUpdate()

    expect(updater.available.value).toBeNull()
  })

  it('stays silent when the release list cannot be reached', async () => {
    // Being offline is the normal case for a local-first app, not a fault
    invokeMock.mockRejectedValue(new Error('network unreachable'))

    const updater = await loadComposable()
    await expect(updater.checkForUpdate()).resolves.toBeUndefined()
    expect(updater.available.value).toBeNull()
  })

  it('does not ask when the user turned checks off', async () => {
    localStorage.setItem('nodus-update-check-enabled', 'false')

    const updater = await loadComposable()
    await updater.checkForUpdate()

    expect(invokeMock).not.toHaveBeenCalled()
  })

  it('remembers that preference', async () => {
    const updater = await loadComposable()
    expect(updater.enabled.value).toBe(true)

    updater.setEnabled(false)
    expect(localStorage.getItem('nodus-update-check-enabled')).toBe('false')

    const reopened = await loadComposable()
    expect(reopened.enabled.value).toBe(false)
  })

  it('opens the release page only when asked, and installs nothing', async () => {
    invokeMock.mockResolvedValue(NEWER)

    const updater = await loadComposable()
    await updater.checkForUpdate()
    expect(openExternalMock).not.toHaveBeenCalled()

    await updater.openDownloadPage()
    expect(openExternalMock).toHaveBeenCalledWith(NEWER.url)
  })

  it('dismisses a version so it is not offered again this session', async () => {
    invokeMock.mockResolvedValue(NEWER)

    const updater = await loadComposable()
    await updater.checkForUpdate()
    updater.dismiss()

    expect(updater.available.value).toBeNull()
  })
})

describe('the updater plugin', () => {
  const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8')
  const registered = () => /tauri_plugin_updater/.test(read('src-tauri/src/main.rs'))

  it('is not registered while no signing key exists', () => {
    const conf = JSON.parse(read('src-tauri/tauri.conf.json')) as { plugins?: { updater?: { pubkey?: string } } }
    const keyed = Boolean(conf.plugins?.updater?.pubkey)
    expect(registered() && !keyed, 'the updater is registered with no public key').toBe(false)
  })

  it('leaves no updater configuration in place while the app registers none', () => {
    if (registered()) return
    const conf = JSON.parse(read('src-tauri/tauri.conf.json')) as {
      plugins?: { updater?: unknown }
      bundle?: { createUpdaterArtifacts?: boolean }
    }
    expect(conf.plugins?.updater, 'tauri.conf.json configures an updater').toBeUndefined()
    expect(conf.bundle?.createUpdaterArtifacts, 'tauri.conf.json builds updater artifacts').toBeUndefined()
  })

  it('gives the release build no update-signing key and publishes no update manifest while the app registers none', () => {
    // A key handed to a build that does not use it is exposure without purpose
    if (registered()) return
    const release = read('.github/workflows/release.yml')
    expect(release).not.toMatch(/TAURI_SIGNING_PRIVATE_KEY/)
    expect(release).not.toMatch(/latest\.json/)
  })
})
