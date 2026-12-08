/**
 * A version goes through betas, then release candidates, then a full release
 * (development.md > Continuous integration and releases). Betas may add
 * features; a release candidate follows the feature freeze and carries fixes
 * only. rc.1 to rc.10 of 1.7.0 each added features, which is not what a
 * release candidate is.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = resolve(__dirname, '../..')
const script = resolve(root, 'scripts/next-prerelease.sh')

function next(kind: string, current: string): { version: string; ok: boolean } {
  const run = spawnSync('bash', [script, kind, current], { encoding: 'utf8' })
  return { version: run.stdout.trim(), ok: run.status === 0 }
}

describe('the next pre-release version', () => {
  it('counts betas up, and starts the next minor version after a full release', () => {
    expect(next('beta', '1.8.0-beta.2')).toEqual({ version: '1.8.0-beta.3', ok: true })
    expect(next('beta', '1.7.0')).toEqual({ version: '1.8.0-beta.1', ok: true })
  })

  it('refuses a beta while the version is in release candidates', () => {
    expect(next('beta', '1.7.0-rc.10').ok).toBe(false)
  })

  it('starts release candidates after the last beta and counts them up', () => {
    expect(next('rc', '1.8.0-beta.4')).toEqual({ version: '1.8.0-rc.1', ok: true })
    expect(next('rc', '1.7.0-rc.10')).toEqual({ version: '1.7.0-rc.11', ok: true })
  })

  it('refuses a release candidate after the full release, before any beta', () => {
    expect(next('rc', '1.7.0').ok).toBe(false)
  })

  it('refuses anything else', () => {
    expect(next('alpha', '1.7.0').ok).toBe(false)
    expect(next('beta', 'nonsense').ok).toBe(false)
  })
})

/** Headings of each release candidate section from 1.8.0 on that a candidate may not carry */
function featuresInCandidates(changelog: string): string[] {
  const found: string[] = []
  const sections = changelog.split(/^## /m).slice(1)
  for (const section of sections) {
    const m = section.match(/^\[(\d+)\.(\d+)\.(\d+)-rc\.\d+\]/)
    if (!m) continue
    const [major, minor] = [Number(m[1]), Number(m[2])]
    if (major < 1 || (major === 1 && minor < 8)) continue
    for (const h of section.matchAll(/^### (Added|Changed)\s*$/gm)) found.push(`${section.split('\n')[0]}: ${h[1]}`)
  }
  return found
}

describe('a release candidate in the changelog', () => {
  it('is caught carrying a feature', () => {
    const sample = '## [1.8.0-rc.2] - 2027-01-10\n\n### Added\n- a feature\n\n## [1.7.0-rc.3] - 2026-11-01\n\n### Added\n- before the rule\n'
    expect(featuresInCandidates(sample)).toEqual(['[1.8.0-rc.2] - 2027-01-10: Added'])
  })

  it('carries fixes and security patches only', () => {
    expect(featuresInCandidates(readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8'))).toEqual([])
  })
})

describe('the Makefile', () => {
  const makefile = readFileSync(resolve(root, 'Makefile'), 'utf8')

  it('cuts betas and release candidates through the same script', () => {
    expect(makefile).toMatch(/^beta:\n\t\.\/scripts\/prerelease\.sh beta$/m)
    expect(makefile).toMatch(/^rc:\n\t\.\/scripts\/prerelease\.sh rc$/m)
  })
})
