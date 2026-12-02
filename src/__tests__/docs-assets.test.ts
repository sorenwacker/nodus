/**
 * Every asset a documentation page references must exist in the directory
 * the site is built from.
 *
 * The site is built from `docs/content` only, by `docs.yml` on each deploy;
 * the built site is not committed (development.md > Continuous integration
 * and releases). Assets kept outside `docs/content` are silently left out of
 * the build, so the pages ship with broken images - which is exactly what
 * happened when the toolchain changed and the screenshots still lived in
 * `docs/assets`. The references are therefore checked in the source.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, normalize, dirname } from 'node:path'

const DOCS = resolve(__dirname, '../../docs')
const CONTENT = resolve(DOCS, 'content')

function walk(dir: string, match: (name: string) => boolean): string[] {
  if (!existsSync(dir)) return []
  const found: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) {
      if (entry !== 'public') found.push(...walk(path, match))
    } else if (match(entry)) found.push(path)
  }
  return found
}

const ASSET = /\.(?:png|jpg|jpeg|svg|webp|gif|css|js)$/

describe('documentation assets', () => {
  it('has pages to check', () => {
    expect(walk(CONTENT, name => name.endsWith('.md')).length).toBeGreaterThan(0)
  })

  it('resolves every local asset a page references inside docs/content', () => {
    const missing: string[] = []
    for (const page of walk(CONTENT, name => name.endsWith('.md'))) {
      const text = readFileSync(page, 'utf8')
      const refs = [
        ...[...text.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]),
        ...[...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)].map(m => m[1]),
      ].filter(ref => !/^[a-z]+:/i.test(ref) && ASSET.test(ref.split(/[?#]/)[0]))
      for (const ref of refs) {
        const target = normalize(join(dirname(page), ref.split(/[?#]/)[0]))
        if (!target.startsWith(CONTENT) || !existsSync(target)) {
          missing.push(`${page.replace(DOCS, 'docs')} -> ${ref}`)
        }
      }
    }
    expect(missing, `assets referenced but not in docs/content: ${missing.join(', ')}`).toEqual([])
  })

  it('finds the stylesheets the site configuration names', () => {
    const config = readFileSync(resolve(DOCS, 'zensical.toml'), 'utf8')
    const sheets = [...(config.match(/extra_css\s*=\s*\[([^\]]*)\]/)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(m => m[1])
    expect(sheets.filter(sheet => !existsSync(join(CONTENT, sheet)))).toEqual([])
  })

  it('keeps assets inside the directory the site is built from', () => {
    // Anything referenced as ./assets/... must live under docs/content
    const strays = walk(DOCS, name => /\.(png|jpg|jpeg|svg|webp|gif)$/.test(name)).filter(
      path => !path.startsWith(CONTENT)
    )

    expect(
      strays.map(p => p.replace(DOCS, 'docs')),
      'these images sit outside docs/content and will not be published'
    ).toEqual([])
  })
})
