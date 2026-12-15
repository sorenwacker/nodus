/**
 * A dependency with a known vulnerability fails the release
 * (development.md > Continuous integration and releases > Dependency audit).
 * The release workflow audited the lockfiles, but no test held it to that,
 * and the accepted advisories in audit.toml had no check that each one says why.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

const root = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')

interface Step {
  run?: string
  'working-directory'?: string
}
interface Job {
  steps: Step[]
}

const releaseSteps = (parse(read('.github/workflows/release.yml')) as { jobs: Record<string, Job> }).jobs.test.steps

/** The release test job's step that runs `command` in `directory` */
function auditStep(directory: string, command: RegExp): Step | undefined {
  return releaseSteps.find(s => (s['working-directory'] ?? '.') === directory && command.test(s.run ?? ''))
}

describe('dependency audit', () => {
  it('audits the Rust lockfile in the release workflow, and an outage reports "not checked"', () => {
    const step = auditStep('src-tauri', /^\s*cargo audit\b/m)
    expect(step).toBeDefined()
    expect(step!.run).toMatch(/if ! cargo audit fetch; then[\s\S]*?exit 0\s*fi/)
    expect(step!.run).toMatch(/^\s*cargo audit --no-fetch\s*$/m)
  })

  it('audits the run-time npm packages of the app and the MCP server', () => {
    for (const directory of ['.', 'packages/nodus-mcp-server']) {
      const step = auditStep(directory, /^\s*npm audit --omit=dev\s*$/m)
      expect(step, directory).toBeDefined()
      expect(step!.run, directory).toMatch(/metadata \? 0 : 1[\s\S]*?not checked[\s\S]*?exit 0/)
    }
  })

  it('accepts an advisory only by id, under a comment that gives the reason', () => {
    const list = read('src-tauri/.cargo/audit.toml').match(/ignore = \[([\s\S]*?)\]/)?.[1] ?? ''
    const blocks = list.split(/\n\s*\n/).filter(b => b.trim())
    expect(blocks.length).toBeGreaterThan(0)
    for (const block of blocks) {
      const lines = block.split('\n').map(l => l.trim()).filter(Boolean)
      const reason = lines.filter(l => l.startsWith('#')).join(' ')
      const ids = lines.filter(l => !l.startsWith('#'))
      expect(ids.length, block).toBeGreaterThan(0)
      for (const id of ids) expect(id).toMatch(/^"RUSTSEC-\d{4}-\d{4}",?$/)
      expect(reason.length, ids.join(' ')).toBeGreaterThan(40)
      expect(lines[0], ids.join(' ')).toMatch(/^#/)
    }
  })
})
