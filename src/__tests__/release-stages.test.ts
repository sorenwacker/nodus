/**
 * A version goes through betas, then release candidates, then a full release
 * (development.md > Continuous integration and releases). Betas may add
 * features; a release candidate follows the feature freeze and carries fixes
 * only. rc.1 to rc.10 of 1.7.0 each added features, which is not what a
 * release candidate is.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = resolve(__dirname, '../..')
const script = resolve(root, 'scripts/next-version.sh')

function next(kind: string, current: string, ...rest: string[]): { version: string; ok: boolean } {
  const run = spawnSync('bash', [script, kind, current, ...rest], { encoding: 'utf8' })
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

  it('releases the last release candidate in full once 30 days have passed', () => {
    expect(next('release', '1.9.0-rc.2', '30')).toEqual({ version: '1.9.0', ok: true })
    expect(next('release', '1.9.0-rc.2', '29').ok).toBe(false)
  })

  it('refuses a full release that does not follow a release candidate', () => {
    expect(next('release', '1.9.0-beta.3', '45').ok).toBe(false)
    expect(next('release', '1.9.0', '45').ok).toBe(false)
  })

  it('lets a named exception release early, skip the candidates, or fix a full release', () => {
    expect(next('release', '1.9.0-rc.1', '3', 'security')).toEqual({ version: '1.9.0', ok: true })
    expect(next('release', '1.9.0-beta.1', '3', 'owner')).toEqual({ version: '1.9.0', ok: true })
    expect(next('release', '1.9.0', '3', 'critical-bugfix')).toEqual({ version: '1.9.1', ok: true })
    expect(next('release', '1.9.0-rc.1', '3', 'impatience').ok).toBe(false)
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
    for (const h of section.matchAll(/^### (Added|Changed)\s*$/gm))
      found.push(`${section.split('\n')[0]}: ${h[1]}`)
  }
  return found
}

describe('a release candidate in the changelog', () => {
  it('is caught carrying a feature', () => {
    const sample =
      '## [1.8.0-rc.2] - 2027-01-10\n\n### Added\n- a feature\n\n## [1.7.0-rc.3] - 2026-11-01\n\n### Added\n- before the rule\n'
    expect(featuresInCandidates(sample)).toEqual(['[1.8.0-rc.2] - 2027-01-10: Added'])
  })

  it('carries fixes and security patches only', () => {
    expect(featuresInCandidates(readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8'))).toEqual([])
  })
})

describe('cutting a version', () => {
  const makefile = readFileSync(resolve(root, 'Makefile'), 'utf8')
  const cut = readFileSync(resolve(root, 'scripts/cut-release.sh'), 'utf8')

  it('goes through one script for betas, release candidates and full releases', () => {
    expect(makefile).toMatch(/^beta:\n\t\.\/scripts\/cut-release\.sh beta$/m)
    expect(makefile).toMatch(/^rc:\n\t\.\/scripts\/cut-release\.sh rc$/m)
    expect(makefile).toMatch(/^release:\n\t\.\/scripts\/cut-release\.sh release$/m)
  })

  it('has no other way to tag a version', () => {
    expect(makefile).not.toMatch(/git tag|bump-version/)
    expect(existsSync(resolve(root, 'scripts/release.sh'))).toBe(false)
    expect(existsSync(resolve(root, 'scripts/prerelease.sh'))).toBe(false)
  })

  it('commits only the release files and pushes only its own tag', () => {
    expect(cut).not.toMatch(/git add (-A|--all|\.)/)
    expect(cut).not.toMatch(/git push.*--tags/)
    expect(cut).toMatch(/^git push origin main "v\$VERSION"$/m)
  })

  it('makes an early full release state its exception in the changelog', () => {
    expect(cut).toMatch(/Exception: /)
    expect(cut).toContain('EXCEPTION')
  })
})
