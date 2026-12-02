/**
 * The webview holds only the plugin permissions the interface uses
 * (PRODUCT_DESIGN.md > Webview permissions).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')
const SRC = resolve(ROOT, 'src')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return entry === '__tests__' ? [] : sources(path)
    return /\.(ts|vue)$/.test(entry) ? [path] : []
  })
}

const imported = new Set(
  sources(SRC).flatMap(path =>
    [...readFileSync(path, 'utf8').matchAll(/@tauri-apps\/plugin-([a-z-]+)/g)].map(m => m[1])
  )
)

const capability = JSON.parse(readFileSync(resolve(ROOT, 'src-tauri/capabilities/default.json'), 'utf8')) as {
  permissions: string[]
}

describe('webview permissions', () => {
  it('name only plugins the interface imports', () => {
    const plugins = capability.permissions.map(p => p.split(':')[0]).filter(plugin => plugin !== 'core')
    expect([...new Set(plugins.filter(plugin => !imported.has(plugin)))]).toEqual([])
  })

  it('register no plugin the interface and the backend leave unused', () => {
    const main = readFileSync(resolve(ROOT, 'src-tauri/src/main.rs'), 'utf8')
    expect(main).not.toMatch(/tauri_plugin_fs::init/)
  })
})
