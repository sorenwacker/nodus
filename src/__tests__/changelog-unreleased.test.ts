/**
 * An unreleased change is listed once, under Unreleased.
 *
 * Inserting an entry under every "### Added" heading put the export entries
 * into twenty released sections, where they claimed versions that never had
 * them. A full release's summary repeats its candidates' entries on purpose, so
 * the check is narrower than "no duplicates": nothing under Unreleased may also
 * appear under a released version.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const CHANGELOG = readFileSync(resolve(__dirname, '../../CHANGELOG.md'), 'utf8')

function sections(text: string): { heading: string; entries: string[] }[] {
  return text.split(/^## /m).slice(1).map(block => {
    const [heading, ...rest] = block.split('\n')
    return { heading, entries: rest.filter(line => line.startsWith('- ')) }
  })
}

describe('CHANGELOG.md', () => {
  it('lists no unreleased entry under a released version', () => {
    const all = sections(CHANGELOG)
    const unreleased = all.find(s => s.heading.startsWith('[Unreleased]'))
    expect(unreleased).toBeDefined()
    const pending = new Set(unreleased!.entries)
    const misplaced = all
      .filter(s => s !== unreleased)
      .flatMap(s => s.entries.filter(e => pending.has(e)).map(e => `${s.heading}: ${e.slice(0, 80)}`))
    expect(misplaced).toEqual([])
  })
})
