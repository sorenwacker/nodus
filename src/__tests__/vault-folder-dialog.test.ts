/**
 * Vault folders are chosen in the backend's dialog
 * (PRODUCT_DESIGN.md > Validating caller-supplied paths).
 *
 * The backend accepts a vault folder only when its own dialog returned it, so
 * a folder picked with the dialog plugin in the interface would be refused.
 * Every folder picker therefore asks the backend.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SRC = resolve(__dirname, '..')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return entry === '__tests__' ? [] : sources(path)
    return /\.(ts|vue)$/.test(entry) ? [path] : []
  })
}

describe('folder pickers', () => {
  it('never open a folder dialog in the interface', () => {
    const offenders = sources(SRC).filter(path => /directory:\s*true/.test(readFileSync(path, 'utf8')))
    expect(offenders.map(p => p.slice(SRC.length + 1))).toEqual([])
  })

  it('ask the backend for the folder', () => {
    expect(readFileSync(join(SRC, 'lib/tauri.ts'), 'utf8')).toMatch(/invoke<string \| null>\('pick_folder'/)
    const app = readFileSync(join(SRC, 'App.vue'), 'utf8')
    expect(app.match(/pickFolder\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
  })
})
