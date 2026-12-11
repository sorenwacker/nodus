/**
 * The documentation is updated before a version is tagged
 * (development.md > Continuous integration and releases > Documentation
 * before a release). From 1.9.0 on, every Added or Changed entry of a
 * version's CHANGELOG section names the user guide section describing it.
 * 1.8.0 was tagged while the Features page still described the old editor.
 */
import { afterAll, describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = resolve(__dirname, '../..')
const script = resolve(root, 'scripts/check-changelog-docs.mjs')

function check(args: string[], at = root): { ok: boolean; stderr: string } {
  const run = spawnSync('node', [script, '--root', at, ...args], { encoding: 'utf8' })
  return { ok: run.status === 0, stderr: run.stderr }
}

const sampleDirs: string[] = []
afterAll(() => sampleDirs.forEach(dir => rmSync(dir, { recursive: true, force: true })))

/** A repository with one user guide page and the given changelog */
function sampleRepo(changelog: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'release-docs-'))
  sampleDirs.push(dir)
  mkdirSync(join(dir, 'docs/content'), { recursive: true })
  writeFileSync(
    join(dir, 'docs/content/features.md'),
    '# Features\n\n## Notes\n\n### Editing Notes\n\nText.\n\n```bash\n## Not a heading\n```\n'
  )
  writeFileSync(
    join(dir, 'docs/content/getting-started.md'),
    '# Getting Started\n\n## Installation\n'
  )
  writeFileSync(join(dir, 'CHANGELOG.md'), changelog)
  return dir
}

describe('the changelog documentation check', () => {
  it('passes entries that name an existing user guide section', () => {
    const dir = sampleRepo(
      '## [1.9.0-beta.1] - 2027-01-02\n\n### Added\n- Live preview in cards (#58; Features > Editing Notes)\n\n### Changed\n- Installer layout (Getting Started > Installation)\n\n### Fixed\n- A fix needs no section\n'
    )
    expect(check(['1.9.0-beta.1'], dir).ok).toBe(true)
  })

  it('refuses an Added or Changed entry without a section, naming it', () => {
    const dir = sampleRepo('## [1.9.0-beta.1] - 2027-01-02\n\n### Added\n- Undocumented feature\n')
    const run = check(['1.9.0-beta.1'], dir)
    expect(run.ok).toBe(false)
    expect(run.stderr).toContain('Undocumented feature')
  })

  it('refuses a section heading that does not exist', () => {
    const dir = sampleRepo(
      '## [1.9.0] - 2027-01-12\n\n### Changed\n- Renamed (Features > Editing Cards)\n'
    )
    const run = check(['1.9.0'], dir)
    expect(run.ok).toBe(false)
    expect(run.stderr).toContain('Features > Editing Cards')
  })

  it('does not take a line in a code block for a heading', () => {
    const dir = sampleRepo(
      '## [1.9.0] - 2027-01-12\n\n### Added\n- Shell tip (Features > Not a heading)\n'
    )
    expect(check(['1.9.0'], dir).ok).toBe(false)
  })

  it('refuses a malformed --since with a usage message, not a crash', () => {
    const run = check(['--since', 'latest'], sampleRepo('## [1.9.0] - 2027-01-12\n'))
    expect(run.ok).toBe(false)
    expect(run.stderr).toContain('Usage')
    expect(run.stderr).not.toMatch(/\n\s+at /)
  })

  it('refuses a version with no changelog section', () => {
    expect(check(['9.9.9'], sampleRepo('## [1.9.0] - 2027-01-12\n')).ok).toBe(false)
  })

  it('checks every section from a version on, and none before it', () => {
    const dir = sampleRepo(
      '## [Unreleased]\n\n### Added\n- not yet released\n\n## [1.9.0-beta.1] - 2027-01-02\n\n### Added\n- Missing\n\n## [1.8.0] - 2026-12-11\n\n### Added\n- Before the rule\n'
    )
    const run = check(['--since', '1.9.0'], dir)
    expect(run.ok).toBe(false)
    expect(run.stderr).toContain('Missing')
    expect(run.stderr).not.toContain('Before the rule')
    expect(run.stderr).not.toContain('not yet released')
  })

  it('holds for every released section of CHANGELOG.md from 1.9.0 on', () => {
    const run = check(['--since', '1.9.0'])
    expect(run.stderr).toBe('')
    expect(run.ok).toBe(true)
  })
})

describe('make beta, make rc and make release', () => {
  it('run the check on the new version before they commit', () => {
    const prerelease = readFileSync(resolve(root, 'scripts/cut-release.sh'), 'utf8')
    const checkAt = prerelease.indexOf('node scripts/check-changelog-docs.mjs "$VERSION"')
    expect(checkAt).toBeGreaterThan(-1)
    expect(checkAt).toBeLessThan(prerelease.indexOf('git commit'))
  })
})
