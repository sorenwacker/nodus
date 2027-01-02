/**
 * Nothing in Nodus is paid (PRODUCT_DESIGN.md > Executive Summary).
 *
 * The design document described pricing tiers, a paid EU-hosted sync, revenue
 * targets and enterprise sales that were never built or planned. This gate
 * fails if a paid tier, a price or a revenue plan is described again in the
 * documentation or the README.
 */
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = process.cwd()
const DOCS = resolve(ROOT, 'docs/content')

function markdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return markdownFiles(path)
    return entry.name.endsWith('.md') ? [path] : []
  })
}

const PAID = [
  /\b(EUR|USD)\s?\d/,
  /[$€]\s?\d+(-\d+)?\s?\/\s?(mo|month|user|year)/i,
  /\bpricing\b/i,
  /\brevenue\b/i,
  /\bmonetiz/i,
  /willingness to pay/i,
  /\b(pro|team|free) tier\b/i,
  /\bopen core\b/i,
  /\bMRR\b/,
  /\bpaid (EU|sync|tier|plan|service)/i,
]

describe('nothing in Nodus is paid', () => {
  it('is stated in the design document', () => {
    const design = readFileSync(join(DOCS, 'PRODUCT_DESIGN.md'), 'utf8')
    expect(design).toMatch(/Nothing in it is paid, and nothing paid is planned\./)
  })

  it('no price, paid tier or revenue plan is described in the documentation or the README', () => {
    const files = [...markdownFiles(DOCS), resolve(ROOT, 'README.md')]
    const found = files.flatMap(file => {
      const text = readFileSync(file, 'utf8')
      return PAID.filter(pattern => pattern.test(text)).map(pattern => `${file}: ${pattern}`)
    })
    expect(found).toEqual([])
  })
})
