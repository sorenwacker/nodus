/**
 * Every declared dependency is used (development.md > Continuous integration
 * and releases > Declared dependencies are used).
 *
 * A dependency nothing uses is still updated, audited and shipped with its
 * advisories. Rust crates are gated by Cargo's `unused_dependencies` lint;
 * npm packages by this test.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')

/** Packages used without an import, and how they are used */
const USED_WITHOUT_IMPORT: Record<string, string> = {
  '@tauri-apps/cli': 'the `tauri` script',
  'vue-tsc': 'the `typecheck` script',
  eslint: 'the `lint` scripts',
  prettier: 'the `fmt` script',
  typescript: 'the `build` script of the MCP server, and vue-tsc',
  '@types/node': 'types for node: imports in tests and configs',
  '@types/ws': 'types for the ws import',
  '@types/d3-force': 'types for the d3-force import',
}

function sources(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(entry => {
    if (entry === 'node_modules' || entry === 'dist') return []
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.(ts|vue|js|mjs|cjs)$/.test(entry) ? [path] : []
  })
}

function unusedIn(packageDir: string, sourceDirs: string[], configFiles: string[]): string[] {
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
  const declared = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})]
  const text = [
    ...sourceDirs.flatMap(dir => sources(join(packageDir, dir))),
    ...configFiles.map(file => join(packageDir, file)).filter(existsSync),
  ]
    .map(file => readFileSync(file, 'utf8'))
    .join('\n')
  return declared.filter(name => {
    if (name in USED_WITHOUT_IMPORT) return false
    const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    return !new RegExp(`['"\`]${escaped}(?:/[^'"\`]*)?['"\`]`).test(text)
  })
}

describe('declared npm dependencies', () => {
  it('are each imported by the app, its tests or its build configuration', () => {
    const configs = readdirSync(ROOT).filter(f => /\.config\.(ts|js|mjs|cjs)$/.test(f))
    expect(unusedIn(ROOT, ['src', 'scripts'], configs)).toEqual([])
  })

  it('are each imported by the MCP server', () => {
    expect(unusedIn(join(ROOT, 'packages/nodus-mcp-server'), ['src'], [])).toEqual([])
  })
})
