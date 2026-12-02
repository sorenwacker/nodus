/**
 * Only patch updates of development-only dependencies merge without review
 * (development.md > Continuous integration and releases).
 *
 * `main` requires passing checks but no review. A Dependabot pull request
 * set to auto-merge therefore lands unread, and a dependency that ships in
 * the app reaches the next build with whatever its new release contains.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

const workflow = parse(
  readFileSync(resolve(__dirname, '../../.github/workflows/dependabot-auto-merge.yml'), 'utf8')
) as { jobs: Record<string, { steps: Array<{ id?: string; run?: string; if?: string }> }> }

const steps = Object.values(workflow.jobs).flatMap(job => job.steps)
const merge = steps.find(step => step.run?.includes('gh pr merge --auto'))

describe('Dependabot auto-merge', () => {
  it('is conditioned on a patch update', () => {
    expect(merge?.if ?? '').toMatch(/steps\.metadata\.outputs\.update-type\s*==\s*'version-update:semver-patch'/)
  })

  it('is conditioned on a development-only dependency', () => {
    expect(merge?.if ?? '').toMatch(/steps\.metadata\.outputs\.dependency-type\s*==\s*'direct:development'/)
  })
})
