/**
 * Dependency updates arrive grouped, a week after release, and merge once the
 * required checks pass (development.md > Continuous integration and releases).
 *
 * Single pull requests per package left dependencies behind until an advisory
 * failed a release's audit gate. Merging without review is safe only behind
 * two conditions: the release has been out for 7 days, so a hijacked one is
 * usually withdrawn before it is proposed, and `main` requires passing checks.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

const root = resolve(__dirname, '../..')

interface Update {
  'package-ecosystem': string
  directory: string
  cooldown?: { 'default-days'?: number }
  ignore?: Array<{ 'dependency-name': string; 'update-types'?: string[] }>
  groups?: Record<string, { patterns?: string[]; 'applies-to'?: string }>
}

const config = parse(readFileSync(resolve(root, '.github/dependabot.yml'), 'utf8')) as { updates: Update[] }
const workflow = parse(readFileSync(resolve(root, '.github/workflows/dependabot-auto-merge.yml'), 'utf8')) as {
  jobs: Record<string, { if?: string; steps: Array<{ run?: string; if?: string }> }>
}

const MANIFESTS = [
  { ecosystem: 'npm', directory: '/' },
  { ecosystem: 'npm', directory: '/packages/nodus-mcp-server' },
  { ecosystem: 'cargo', directory: '/src-tauri' },
  { ecosystem: 'github-actions', directory: '/' },
]

describe('Dependabot', () => {
  it('covers every manifest', () => {
    for (const { ecosystem, directory } of MANIFESTS) {
      expect(
        config.updates.some(u => u['package-ecosystem'] === ecosystem && u.directory === directory),
        `${ecosystem} ${directory}`
      ).toBe(true)
    }
  })

  it('groups each ecosystem into one pull request, security updates included', () => {
    for (const update of config.updates) {
      const groups = Object.values(update.groups ?? {})
      const where = `${update['package-ecosystem']} ${update.directory}`
      expect(groups.some(g => g.patterns?.includes('*') && g['applies-to'] !== 'security-updates'), where).toBe(true)
      expect(groups.some(g => g.patterns?.includes('*') && g['applies-to'] === 'security-updates'), where).toBe(true)
    }
  })

  it('waits 7 days after a release before proposing it', () => {
    for (const update of config.updates) {
      expect(update.cooldown?.['default-days'] ?? 0, `${update['package-ecosystem']} ${update.directory}`).toBeGreaterThanOrEqual(7)
    }
  })
})

describe('Dependabot holds back what the build cannot take', () => {
  const appNpm = config.updates.find(u => u['package-ecosystem'] === 'npm' && u.directory === '/')!

  // typescript-eslint names the TypeScript it accepts as a peer range; a
  // TypeScript major beyond it fails to install
  it('skips TypeScript majors typescript-eslint does not accept', () => {
    const peer = JSON.parse(readFileSync(resolve(root, 'node_modules/typescript-eslint/package.json'), 'utf8'))
      .peerDependencies.typescript as string
    const ceiling = Number(peer.match(/<\s*(\d+)\./)?.[1] ?? Infinity)
    const installed = Number(JSON.parse(readFileSync(resolve(root, 'node_modules/typescript/package.json'), 'utf8')).version.split('.')[0])
    const skipsMajors = (appNpm.ignore ?? []).some(
      i => i['dependency-name'] === 'typescript' && i['update-types']?.includes('version-update:semver-major')
    )
    if (ceiling <= installed + 1) expect(skipsMajors, `typescript-eslint accepts ${peer}`).toBe(true)
  })

  // The ontology parser hands our oxiri::Iri to rio's parsers, which take the
  // oxiri version they were built against; another oxiri does not compile
  it("keeps oxiri at the version rio's parsers take", () => {
    const lock = readFileSync(resolve(root, 'src-tauri/Cargo.lock'), 'utf8')
    const packages = lock.split('[[package]]').slice(1)
    const rioTakesOxiri = packages.some(p => /^name = "rio_turtle"$/m.test(p) && /^ "oxiri",?$/m.test(p))
    const cargo = config.updates.find(u => u['package-ecosystem'] === 'cargo')!
    const holdsOxiri = (cargo.ignore ?? []).some(i => i['dependency-name'] === 'oxiri')
    if (rioTakesOxiri) expect(holdsOxiri).toBe(true)
  })

  // notify 9's Linux watcher hung CI: watching and unwatching a temporary
  // folder never returned (development.md > Continuous integration and releases)
  it('keeps notify below 9, whose Linux watcher hangs', () => {
    const manifest = readFileSync(resolve(root, 'src-tauri/Cargo.toml'), 'utf8')
    expect(manifest).toMatch(/^notify = "8\./m)
    const cargo = config.updates.find(u => u['package-ecosystem'] === 'cargo')!
    const held = (cargo.ignore ?? []).find(i => i['dependency-name'] === 'notify') as { versions?: string[] } | undefined
    expect(held?.versions).toEqual(['>= 9'])
  })

  // A range starting at a prerelease makes later prereleases eligible updates
  it('proposes no prereleases, since package.json ranges name stable versions', () => {
    for (const manifest of ['package.json', 'packages/nodus-mcp-server/package.json']) {
      const pkg = JSON.parse(readFileSync(resolve(root, manifest), 'utf8'))
      const ranges = { ...pkg.dependencies, ...pkg.devDependencies } as Record<string, string>
      const prerelease = Object.entries(ranges).filter(([, range]) => /\d-[0-9A-Za-z]/.test(range))
      expect(prerelease, manifest).toEqual([])
    }
  })
})

describe('Dependabot auto-merge', () => {
  const job = Object.values(workflow.jobs)[0]
  const merge = job.steps.find(step => step.run?.includes('gh pr merge'))

  it('applies only to pull requests Dependabot opened', () => {
    expect(job.if ?? '').toMatch(/github\.actor\s*==\s*'dependabot\[bot\]'/)
  })

  it("waits for the checks main requires, rather than merging at once", () => {
    expect(merge?.run ?? '').toMatch(/gh pr merge --auto /)
  })
})
