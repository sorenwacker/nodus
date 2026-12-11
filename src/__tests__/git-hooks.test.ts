/**
 * Git runs the tracked hooks themselves, through core.hooksPath
 * (development.md > Commands). setup-hooks.sh used to copy the hook into
 * .git/hooks, so a checkout kept running the copy it was given: the secret scan
 * added to the tracked hook never reached a machine that had installed it
 * before.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')

describe('git hooks', () => {
  it('are tracked in .githooks and executable', () => {
    const hook = resolve(root, '.githooks/pre-commit')
    expect(existsSync(hook)).toBe(true)
    expect(statSync(hook).mode & 0o111).not.toBe(0)
    expect(existsSync(resolve(root, 'scripts/pre-commit'))).toBe(false)
  })

  it('are installed by pointing core.hooksPath at them, not by copying', () => {
    const setup = read('scripts/setup-hooks.sh')
    expect(setup).toMatch(/git config core\.hooksPath \.githooks/)
    expect(setup).not.toMatch(/\bcp\b|\.git\/hooks/)
  })

  it('are installed by npm install', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
    expect(pkg.scripts.prepare).toBe('./scripts/setup-hooks.sh')
  })
})
