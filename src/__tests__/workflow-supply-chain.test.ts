/**
 * The workflows run only code whose identity is fixed in the repository
 * (development.md > Continuous integration and releases).
 *
 * The release jobs hold the credentials for the download bucket and the
 * release. A script piped from a website, an action addressed by a movable
 * tag, or an unpinned generator runs whatever its publisher serves that day,
 * with those credentials in reach.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { execSync } from 'node:child_process'
import { parse } from 'yaml'

const ROOT = resolve(__dirname, '../..')
const WORKFLOWS = resolve(ROOT, '.github/workflows')

interface Step {
  name?: string
  uses?: string
  run?: string
  env?: Record<string, string>
}
interface Job {
  env?: Record<string, string>
  steps?: Step[]
  'timeout-minutes'?: number
}

const workflows = readdirSync(WORKFLOWS)
  .filter(f => f.endsWith('.yml') || f.endsWith('.yaml'))
  .map(file => {
    const text = readFileSync(resolve(WORKFLOWS, file), 'utf8')
    return { file, text, parsed: parse(text) as { env?: Record<string, string>; jobs: Record<string, Job> } }
  })

const steps = workflows.flatMap(w =>
  Object.entries(w.parsed.jobs).flatMap(([job, j]) =>
    (j.steps ?? []).map((step, index) => ({ where: `${w.file} ${job} step ${index + 1}`, job: j, workflow: w.parsed, step }))
  )
)

const usesSecret = (env?: Record<string, string>) => Object.values(env ?? {}).some(v => String(v).includes('secrets.'))

describe('the workflows', () => {
  // A hung job otherwise runs for GitHub's six-hour default, holding up the
  // pull request it gates (development.md > Continuous integration and releases)
  it('give every job a time limit of at most two hours', () => {
    const unbounded = workflows.flatMap(w =>
      Object.entries(w.parsed.jobs)
        .filter(([, j]) => !(Number(j['timeout-minutes']) > 0 && Number(j['timeout-minutes']) <= 120))
        .map(([job]) => `${w.file} ${job}`)
    )
    expect(unbounded).toEqual([])
  })

  it('never pipe a download into a shell', () => {
    const piped = steps.filter(s => /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/.test(s.step.run ?? ''))
    expect(piped.map(s => s.where)).toEqual([])
  })

  it('pin actions from outside the actions organisation to a commit', () => {
    const unpinned = steps
      .filter(s => s.step.uses && !s.step.uses.startsWith('actions/') && !s.step.uses.startsWith('./'))
      .filter(s => !/@[0-9a-f]{40}$/.test(s.step.uses!))
    expect(unpinned.map(s => `${s.where}: ${s.step.uses}`)).toEqual([])
  })

  it('pin every package they install with pip to an exact version', () => {
    const loose = steps.flatMap(s =>
      [...(s.step.run ?? '').matchAll(/pip install ([^\n]+)/g)]
        .map(m => m[1].trim())
        .filter(args => args.split(/\s+/).some(arg => !arg.startsWith('-') && !arg.includes('==')))
        .map(args => `${s.where}: pip install ${args}`)
    )
    expect(loose).toEqual([])
  })

  it('give secrets only to steps, never to a whole job or workflow', () => {
    const wide = [
      ...workflows.filter(w => usesSecret(w.parsed.env)).map(w => `${w.file} (workflow env)`),
      ...workflows.flatMap(w =>
        Object.entries(w.parsed.jobs)
          .filter(([, j]) => usesSecret(j.env))
          .map(([job]) => `${w.file} ${job} (job env)`)
      ),
    ]
    expect(wide).toEqual([])
  })

  it('install nothing in a step that holds a secret', () => {
    const installs = /\b(apt-get install|apt install|pip install|npm install -g|cargo install|install\.sh)\b/
    const mixed = steps.filter(s => usesSecret(s.step.env) && installs.test(s.step.run ?? ''))
    expect(mixed.map(s => s.where)).toEqual([])
  })
})

describe('the release', () => {
  it('publishes the checksums of its installers', () => {
    const release = workflows.find(w => w.file === 'release.yml')!.text
    expect(release).toMatch(/sha256sum[^\n]*SHA256SUMS\.txt/)
    expect(release).toMatch(/gh release upload[^\n]*SHA256SUMS\.txt/)
  })

  // validate-r2 is skipped on a release candidate, and a job without its own
  // condition is skipped whenever any job it depends on was, however indirectly
  it('publishes the checksums for a release candidate too', () => {
    const jobs = workflows.find(w => w.file === 'release.yml')!.parsed.jobs as Record<string, Job & { if?: string }>
    const condition = jobs.checksums.if ?? ''
    expect(condition).toMatch(/!cancelled\(\)|always\(\)/)
    expect(condition).toMatch(/needs\.release\.result\s*==\s*'success'/)
    expect(condition).not.toMatch(/'rc'/)
  })
})

describe('built documentation', () => {
  it('is not committed, so it cannot drift from its source', () => {
    const tracked = execSync('git ls-files site docs/public', { cwd: ROOT, encoding: 'utf8' }).trim()
    expect(tracked).toBe('')
  })
})
