/**
 * Every imported package is declared, and so are the types of an import that
 * ships none (development.md > Continuous integration and releases > Imported
 * packages are declared, with their types).
 *
 * A package that arrives only as a dependency of another one disappears when
 * that one changes: `@types/d3-force` came in through mermaid 12, and the
 * update to mermaid 13 failed the type check. The opposite direction, a
 * declared package nothing imports, is unused-dependencies.test.ts.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')

function sources(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(entry => {
    if (entry === 'node_modules' || entry === 'dist') return []
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.(ts|vue|js|mjs|cjs)$/.test(entry) ? [path] : []
  })
}

/** The package an import specifier names, or null for a file, alias or builtin */
function packageOf(specifier: string): string | null {
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.startsWith('@/')) return null
  if (specifier.startsWith('node:') || specifier.startsWith('virtual:')) return null
  const parts = specifier.split('/')
  const name = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
  return builtinModules.includes(name) ? null : name
}

function importedPackages(files: string[]): Map<string, string> {
  const found = new Map<string, string>()
  // Statements only: an import, export or require inside a string or a
  // comment is not one. A specifier is a quoted package path.
  const spec = `['"]([@\\w][\\w.@/-]*)['"]`
  const patterns = [
    new RegExp(`^\\s*(?:import|export)\\b[^;'"]*?\\bfrom\\s*${spec}`, 'gm'),
    new RegExp(`^\\s*import\\s*${spec}`, 'gm'),
    new RegExp(`\\bimport\\(\\s*${spec}\\s*\\)`, 'g'),
    new RegExp(`\\brequire\\(\\s*${spec}\\s*\\)`, 'g'),
  ]
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const match of patterns.flatMap(pattern => [...text.matchAll(pattern)])) {
      const name = packageOf(match[1])
      if (name && !found.has(name)) found.set(name, file.slice(ROOT.length + 1))
    }
  }
  return found
}

function shipsTypes(packageDir: string, name: string): boolean {
  const dir = join(packageDir, 'node_modules', name)
  if (!existsSync(join(dir, 'package.json'))) {
    throw new Error(`${name} is not installed in ${packageDir}: run npm ci there first`)
  }
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  if (manifest.types || manifest.typings) return true
  if (JSON.stringify(manifest.exports ?? {}).includes('"types"')) return true
  // Otherwise TypeScript looks for a declaration file beside the entry file
  const root = manifest.exports?.['.'] ?? manifest.exports
  const entries = [JSON.stringify(root ?? ''), manifest.module, manifest.main, 'index.js']
    .flatMap(value => String(value ?? '').match(/[^"]+\.[cm]?js/g) ?? [])
  return entries.some(entry => {
    const base = join(dir, entry).replace(/\.([cm]?)js$/, '.d.$1ts')
    return existsSync(base)
  })
}

function typesPackage(name: string): string {
  return `@types/${name.startsWith('@') ? name.slice(1).replace('/', '__') : name}`
}

function check(packageDir: string, sourceDirs: string[], configFiles: string[]) {
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
  const declared = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ])
  const files = [
    ...sourceDirs.flatMap(dir => sources(join(packageDir, dir))),
    ...configFiles.map(file => join(packageDir, file)).filter(existsSync),
  ]
  const imported = importedPackages(files)
  const undeclared = [...imported].filter(([name]) => !declared.has(name)).map(([name, file]) => `${name} (${file})`)
  const untyped = [...imported]
    .filter(([name]) => declared.has(name) && !shipsTypes(packageDir, name) && !declared.has(typesPackage(name)))
    .map(([name, file]) => `${typesPackage(name)} for ${name} (${file})`)
  return { imported, undeclared, untyped }
}

describe('imported npm packages', () => {
  const configs = readdirSync(ROOT).filter(f => /\.config\.(ts|js|mjs|cjs)$/.test(f))
  const app = check(ROOT, ['src', 'scripts'], configs)
  const server = check(join(ROOT, 'packages/nodus-mcp-server'), ['src'], ['vite.bundle.config.mjs'])

  it('finds the imports it checks', () => {
    expect(app.imported.has('vue')).toBe(true)
    expect(app.imported.has('d3-force')).toBe(true)
    expect(server.imported.size).toBeGreaterThan(0)
  })

  it('are each declared by the app', () => {
    expect(app.undeclared).toEqual([])
  })

  it('have their types declared by the app when they ship none', () => {
    expect(app.untyped).toEqual([])
  })

  it('are each declared by the MCP server', () => {
    expect(server.undeclared).toEqual([])
  })

  it('have their types declared by the MCP server when they ship none', () => {
    expect(server.untyped).toEqual([])
  })
})
