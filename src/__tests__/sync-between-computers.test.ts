/**
 * Sync between computers over SSH, from the settings
 * (docs/content/features.md > Sync between computers;
 * PRODUCT_DESIGN.md > Sync between computers over SSH).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import en from '../i18n/locales/en.json'

const invoke = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

const { syncNow, syncAtStartup, readSyncSettings, writeSyncSettings, readLastSync } = await import('../lib/peerSync')

async function mountPanel(reloadData = vi.fn()) {
  const SyncSettingsPanel = (await import('../components/settings/SyncSettingsPanel.vue')).default
  const wrapper = mount(SyncSettingsPanel, {
    global: { plugins: [i18n], provide: { reloadData } },
  })
  return { wrapper, reloadData }
}

beforeEach(() => {
  localStorage.clear()
  invoke.mockReset()
})

describe('syncNow', () => {
  it('does nothing while no other computer is set', async () => {
    const reload = vi.fn()
    expect(await syncNow(reload)).toBeNull()
    expect(invoke).not.toHaveBeenCalled()
  })

  it('syncs with the host and command from the settings and records the result', async () => {
    writeSyncSettings('y2', '')
    invoke.mockResolvedValue({ sent: 3, received: 0, peer_version: '1.9.0' })
    const status = await syncNow(vi.fn())
    expect(invoke).toHaveBeenCalledWith('sync_now', { host: 'y2', command: null })
    expect(status).toMatchObject({ sent: 3, received: 0, peerVersion: '1.9.0' })
    expect(readLastSync()).toMatchObject({ sent: 3, received: 0 })
  })

  it('passes a command for a Mac on the other end', async () => {
    writeSyncSettings('mac', '/Applications/Nodus.app/Contents/MacOS/nodus')
    invoke.mockResolvedValue({ sent: 0, received: 0, peer_version: '1.9.0' })
    await syncNow(vi.fn())
    expect(invoke).toHaveBeenCalledWith('sync_now', {
      host: 'mac',
      command: '/Applications/Nodus.app/Contents/MacOS/nodus',
    })
  })

  it('reloads the graph when it received changes, and only then', async () => {
    writeSyncSettings('y2', '')
    const reload = vi.fn()
    invoke.mockResolvedValue({ sent: 1, received: 0, peer_version: '1.9.0' })
    await syncNow(reload)
    expect(reload).not.toHaveBeenCalled()
    invoke.mockResolvedValue({ sent: 0, received: 4, peer_version: '1.9.0' })
    await syncNow(reload)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('records why a sync failed', async () => {
    writeSyncSettings('y2', '')
    invoke.mockRejectedValue('y2: Permission denied (publickey).')
    const status = await syncNow(vi.fn())
    expect(status?.error).toContain('Permission denied')
    expect(readLastSync()?.error).toContain('Permission denied')
  })
})

describe('syncAtStartup', () => {
  it('syncs once when another computer is set', async () => {
    writeSyncSettings('y2', '')
    invoke.mockResolvedValue({ sent: 0, received: 0, peer_version: '1.9.0' })
    await syncAtStartup(vi.fn())
    expect(invoke).toHaveBeenCalledOnce()
  })

  it('does nothing when none is set', async () => {
    await syncAtStartup(vi.fn())
    expect(invoke).not.toHaveBeenCalled()
  })
})

describe('the Sync settings', () => {
  it('saves the host and command and syncs on Sync now', async () => {
    invoke.mockResolvedValue({ sent: 2, received: 5, peer_version: '1.9.0' })
    const { wrapper, reloadData } = await mountPanel()

    await wrapper.find('[data-test="sync-host"]').setValue('y2')
    await wrapper.find('[data-test="sync-now"]').trigger('click')
    await flushPromises()

    expect(readSyncSettings()).toEqual({ host: 'y2', command: '' })
    expect(invoke).toHaveBeenCalledWith('sync_now', { host: 'y2', command: null })
    expect(reloadData).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('2')
    expect(wrapper.text()).toContain('5')
  })

  it('shows why the last sync failed', async () => {
    invoke.mockRejectedValue('The other computer runs Nodus 1.8.0, which syncs different data.')
    const { wrapper } = await mountPanel()
    await wrapper.find('[data-test="sync-host"]').setValue('y2')
    await wrapper.find('[data-test="sync-now"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="sync-error"]').text()).toContain('runs Nodus 1.8.0')
  })

  it('cannot sync without a host', async () => {
    const { wrapper } = await mountPanel()
    expect(wrapper.find('[data-test="sync-now"]').attributes('disabled')).toBeDefined()
  })

  it('is shown under Integrations', () => {
    const modal = readFileSync(resolve(__dirname, '../components/SettingsModal.vue'), 'utf8')
    const integrations = modal.slice(modal.indexOf("activeTab === 'integrations'"))
    expect(integrations).toContain('<SyncSettingsPanel')
  })
})

describe('the other computer is set only in Settings', () => {
  // PRODUCT_DESIGN.md > Sync between computers over SSH > Transport: a tool
  // call must not be able to make Nodus log in to another computer
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? files(path) : [path]
    })
  }

  it('no MCP or agent tool reaches the sync command or its settings', () => {
    const root = resolve(__dirname, '..')
    const toolDirs = ['mcp', 'llm', 'canvas/composables/agent'].map(d => join(root, d)).filter(d => {
      try {
        return statSync(d).isDirectory()
      } catch {
        return false
      }
    })
    expect(toolDirs).toHaveLength(3)
    const offenders = toolDirs
      .flatMap(files)
      .filter(f => /\.(ts|vue)$/.test(f) && !f.includes('__tests__'))
      .filter(f => /sync_now|peerSync|nodus-sync-host/.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})

describe('the startup sync', () => {
  it('runs from the app start, after the graph is loaded', () => {
    const app = readFileSync(resolve(__dirname, '../App.vue'), 'utf8')
    const start = app.indexOf('onMounted(async () => {')
    const initialized = app.indexOf('await store.initialize()', start)
    const synced = app.indexOf('syncAtStartup(', start)
    expect(synced).toBeGreaterThan(initialized)
  })
})
