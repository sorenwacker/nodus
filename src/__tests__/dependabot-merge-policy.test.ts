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
