/**
 * The release gate audits the npm packages that run on a user's machine
 * (PRODUCT_DESIGN.md > Dependency advisories).
 *
 * Only the Rust crates were audited, so a critical advisory in the MCP
 * server's cross-spawn reached main unnoticed.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

interface Step {
  name?: string
  run?: string
  'working-directory'?: string
}

const release = parse(readFileSync(resolve(__dirname, '../../.github/workflows/release.yml'), 'utf8')) as {
  jobs: Record<string, { steps?: Step[] }>
}
const testSteps = release.jobs.test.steps ?? []

function auditStepIn(directory: string): Step | undefined {
  return testSteps.find(step => /npm audit/.test(step.run ?? '') && (step['working-directory'] ?? '.') === directory)
}

describe('release npm audit', () => {
  it.each(['.', 'packages/nodus-mcp-server'])('audits the run-time packages of %s', directory => {
    const step = auditStepIn(directory)
    expect(step, `no npm audit step in ${directory}`).toBeDefined()
    expect(step!.run).toMatch(/npm audit[^\n]*--omit=dev/)
  })

  it('reports an unreachable advisory service as not checked rather than failing', () => {
    for (const directory of ['.', 'packages/nodus-mcp-server']) {
      expect(auditStepIn(directory)?.run ?? '').toMatch(/not checked/)
    }
  })
})
