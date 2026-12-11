/**
 * gitleaks scans every commit before it is made, every push and pull request
 * in CI, and every release tag (development.md > Conventions > Secrets). The
 * pre-commit hook ran lint, types and tests but no secret scan, and nothing in
 * CI scanned pushes made straight to main.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

const root = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')

interface Step {
  uses?: string
  with?: Record<string, unknown>
  run?: string
}
interface Job {
  name?: string
  steps: Step[]
}

const HISTORY_SCAN = 'gitleaks detect --redact --no-banner --verbose'

/** Whether a job checks out the full history and scans it after installing gitleaks */
function scansHistory(job: Job | undefined): boolean {
  if (!job) return false
  const checkout = job.steps.find(s => s.uses?.startsWith('actions/checkout'))
  const fullHistory = checkout?.with?.['fetch-depth'] === 0
  const runs = job.steps.map(s => s.run ?? '').join('\n')
  const installs = /sudo apt-get install -y[^\n]*\bgitleaks\b/.test(runs)
  return fullHistory && installs && runs.includes(HISTORY_SCAN)
}

describe('secret scanning', () => {
  it('runs on every push and pull request in CI, over the whole history', () => {
    const ci = parse(read('.github/workflows/ci.yml')) as { jobs: Record<string, Job> }
    expect(scansHistory(ci.jobs['secret-scan'])).toBe(true)
    expect(ci.jobs['secret-scan'].name).toBe('Secret Scan')
  })

  it('runs in the release workflow before anything is built', () => {
    const release = parse(read('.github/workflows/release.yml')) as { jobs: Record<string, Job> }
    expect(scansHistory(release.jobs.test)).toBe(true)
  })

  it('runs in the pre-commit hook on the staged changes, and fails without gitleaks', () => {
    const hook = read('.githooks/pre-commit')
    expect(hook).toContain('gitleaks protect --staged --redact --no-banner')
    expect(hook).toMatch(/command -v gitleaks[^\n]*\|\|[\s\S]{0,200}exit 1/)
  })

  it('runs in the local CI check over the whole history', () => {
    expect(read('scripts/ci-check.sh')).toContain(HISTORY_SCAN)
  })

  it('ignores findings only by fingerprint, never by path or rule', () => {
    expect(existsSync(resolve(root, '.gitleaks.toml'))).toBe(false)
    const entries = read('.gitleaksignore')
      .split('\n')
      .filter(l => l.trim() && !l.startsWith('#'))
    expect(entries.length).toBeGreaterThan(0)
    for (const entry of entries) expect(entry).toMatch(/^[0-9a-f]{40}:[^:]+:[a-z0-9-]+:\d+$/)
  })
})
