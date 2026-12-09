/**
 * The MCP client ships with the app, and Settings shows how to run it on this
 * machine (PRODUCT_DESIGN.md > MCP Server > Connecting a client).
 *
 * Settings named `npx nodus-mcp-server`, a package that was never published,
 * so a user who followed the setup could not connect.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '../i18n/locales/en.json'
import McpSettingsPanel from '../components/settings/McpSettingsPanel.vue'

const { invokeMock, writeTextMock } = vi.hoisted(() => ({ invokeMock: vi.fn(), writeTextMock: vi.fn() }))

vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }))
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ writeText: writeTextMock }))

const root = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')

const CLIENT = '/home/user/.nodus/mcp/nodus-mcp-server.mjs'
const NODE = '/home/user/.local/node/bin/node'

async function panel(setup: { client_path: string | null; node_path: string | null }) {
  invokeMock.mockImplementation(async (command: string) => (command === 'mcp_client_setup' ? setup : []))
  const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
  const wrapper = mount(McpSettingsPanel, {
    global: {
      plugins: [i18n],
      provide: {
        mcpRunning: ref(true),
        mcpConnections: ref([]),
        mcpPort: ref(9742),
        mcpError: ref(null),
      },
    },
  })
  await flushPromises()
  return wrapper
}

describe('the setup in Settings > Integrations', () => {
  beforeEach(() => {
    invokeMock.mockReset()
    writeTextMock.mockReset()
  })

  it('gives Claude Desktop an entry naming Node and the client by their paths', async () => {
    const entry = JSON.parse((await panel({ client_path: CLIENT, node_path: NODE })).find('.setup-desktop pre').text())
    expect(entry).toEqual({ mcpServers: { nodus: { command: NODE, args: [CLIENT] } } })
  })

  it('gives Claude Code a command naming the same paths', async () => {
    const command = (await panel({ client_path: CLIENT, node_path: NODE })).find('.setup-code pre').text()
    expect(command).toBe(`claude mcp add nodus -- "${NODE}" "${CLIENT}"`)
  })

  it('says node, and that Node.js must be installed, when Node was not found', async () => {
    const wrapper = await panel({ client_path: CLIENT, node_path: null })
    expect(JSON.parse(wrapper.find('.setup-desktop pre').text()).mcpServers.nodus.command).toBe('node')
    expect(wrapper.find('.node-missing').exists()).toBe(true)
  })

  it('says the build has no client instead of showing a setup that cannot work', async () => {
    const wrapper = await panel({ client_path: null, node_path: NODE })
    expect(wrapper.find('.client-missing').exists()).toBe(true)
    expect(wrapper.find('.setup-desktop').exists()).toBe(false)
  })

  it('states that the app must be running', async () => {
    expect((await panel({ client_path: CLIENT, node_path: NODE })).find('.app-must-run').exists()).toBe(true)
  })

  it('copies the setup', async () => {
    const wrapper = await panel({ client_path: CLIENT, node_path: NODE })
    await wrapper.find('.setup-code .copy-btn').trigger('click')
    expect(writeTextMock).toHaveBeenCalledWith(`claude mcp add nodus -- "${NODE}" "${CLIENT}"`)
  })
})

describe('the client is never named as an npm package', () => {
  const unpublished = /npx\s+(-y\s+)?nodus-mcp-server|npm install -g nodus-mcp-server|\["nodus-mcp-server"\]/

  it.each([
    'src/components/settings/McpSettingsPanel.vue',
    'packages/nodus-mcp-server/README.md',
    'packages/nodus-mcp-server/src/index.ts',
  ])('%s', path => {
    expect(read(path)).not.toMatch(unpublished)
  })

  it('the package cannot be published by mistake', () => {
    expect(JSON.parse(read('packages/nodus-mcp-server/package.json')).private).toBe(true)
  })
})

describe('a packaged build carries the client', () => {
  const BUNDLE_CONFIG = 'src-tauri/tauri.bundle.conf.json'

  it('the bundle config declares the client where the app looks for it, and builds it', () => {
    const config = JSON.parse(read(BUNDLE_CONFIG))
    const resource = read('src-tauri/src/mcp_client.rs').match(/pub const RESOURCE: &str = "([^"]+)"/)![1]
    expect(Object.values(config.bundle.resources)).toEqual([resource])
    expect(config.build.beforeBuildCommand).toMatch(/npm run build(?!:).*npm run build:mcp-client/)
  })

  it('the bundled file is the one the client build writes', () => {
    const config = JSON.parse(read(BUNDLE_CONFIG))
    const bundle = read('packages/nodus-mcp-server/vite.bundle.config.mjs')
    const [source] = Object.keys(config.bundle.resources)
    expect(bundle).toContain(source.split('/').pop())
    expect(read('.gitignore')).toMatch(/^src-tauri\/resources\/mcp\/$/m)
  })

  it('the client build installs the locked dependencies it bundles', () => {
    const script = JSON.parse(read('package.json')).scripts['build:mcp-client']
    expect(script).toMatch(/npm ci --prefix packages\/nodus-mcp-server/)
    expect(script).toMatch(/vite build --config packages\/nodus-mcp-server\/vite\.bundle\.config\.mjs/)
  })

  // Tauri refuses to compile when a declared resource is missing, which would
  // break cargo test and every check that does not build the client first
  it('the everyday config declares no resource', () => {
    expect(JSON.parse(read('src-tauri/tauri.conf.json')).bundle.resources).toBeUndefined()
  })

  it('every make target that bundles the app passes the bundle config', () => {
    const builds = read('Makefile').split('\n').filter(line => /tauri build/.test(line))
    expect(builds.length).toBeGreaterThan(0)
    for (const line of builds) expect(line).toContain(`--config ${BUNDLE_CONFIG}`)
  })

  it('the release passes the bundle config', () => {
    const args = read('.github/workflows/release.yml').split('\n').find(line => /^\s+args: /.test(line))!
    expect(args).toMatch(new RegExp(`^\\s+args: --config ${BUNDLE_CONFIG.replace(/\./g, '\\.')} \\$\\{\\{`))
  })
})
