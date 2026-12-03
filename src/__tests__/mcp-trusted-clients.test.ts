/**
 * Settings lists each trusted MCP client and forgets one at a time
 * (PRODUCT_DESIGN.md > MCP Server).
 *
 * Revocation was all or nothing: to drop one client the user had to forget
 * every client and approve the others again.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ref } from 'vue'
import en from '../i18n/locales/en.json'

const invokeMock = vi.fn()
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invokeMock(...args) }))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

const DAY = 24 * 60 * 60
const CLIENTS = [
  { id: 1, label: 'nodus-mcp-server', created_at: 1_780_000_000, last_used_at: 1_780_000_000 + DAY },
  { id: 2, label: 'nodus-mcp-server', created_at: 1_781_000_000, last_used_at: 1_781_000_000 + DAY },
]

function commands(): string[] {
  return invokeMock.mock.calls.map(([command]) => command as string)
}

async function mountPanel() {
  const McpSettingsPanel = (await import('../components/settings/McpSettingsPanel.vue')).default
  const wrapper = mount(McpSettingsPanel, {
    global: {
      plugins: [i18n],
      provide: {
        mcpRunning: ref(false),
        mcpConnections: ref([]),
        mcpPort: ref(null),
        mcpError: ref(null),
        mcpStartServer: vi.fn(),
        mcpStopServer: vi.fn(),
        mcpGetStatus: vi.fn().mockResolvedValue({ running: false, port: null }),
      },
    },
  })
  await flushPromises()
  return wrapper
}

describe('trusted MCP clients in Settings', () => {
  let stored: typeof CLIENTS

  beforeEach(() => {
    stored = [...CLIENTS]
    invokeMock.mockReset()
    invokeMock.mockImplementation(async (command: string, args?: { id: number }) => {
      if (command === 'list_mcp_trusted_clients') return stored
      if (command === 'forget_mcp_trusted_client') {
        stored = stored.filter(c => c.id !== args?.id)
        return true
      }
      if (command === 'forget_mcp_trusted_clients') {
        stored = []
        return 2
      }
      return undefined
    })
  })

  it('lists each client with its name, when it was approved and when it last connected', async () => {
    const wrapper = await mountPanel()
    const rows = wrapper.findAll('.trusted-client')

    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('nodus-mcp-server')
    expect(rows[0].find('.trusted-approved').exists()).toBe(true)
    expect(rows[0].find('.trusted-last-used').exists()).toBe(true)
    expect(rows[0].find('.trusted-approved').text()).not.toBe(rows[1].find('.trusted-approved').text())
  })

  it('forgets one client and keeps the others', async () => {
    const wrapper = await mountPanel()
    await wrapper.findAll('.trusted-client')[0].find('.forget-one').trigger('click')
    await flushPromises()

    expect(invokeMock).toHaveBeenCalledWith('forget_mcp_trusted_client', { id: 1 })
    expect(commands()).not.toContain('forget_mcp_trusted_clients')
    expect(wrapper.findAll('.trusted-client')).toHaveLength(1)
  })

  it('still forgets all clients at once', async () => {
    const wrapper = await mountPanel()
    await wrapper.find('.forget-btn').trigger('click')
    await flushPromises()

    expect(commands()).toContain('forget_mcp_trusted_clients')
    expect(wrapper.findAll('.trusted-client')).toHaveLength(0)
  })
})
