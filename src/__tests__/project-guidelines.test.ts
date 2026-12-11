/**
 * The project's rules have one tracked copy, in development.md > Conventions
 * and > Continuous integration and releases. CLAUDE.md was ignored by git and
 * restated the release rules: they existed on one machine only, and the two
 * copies already disagreed (it told an agent to cut a release candidate where
 * the scripts require a beta).
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = resolve(__dirname, '../..')

describe('CLAUDE.md', () => {
  it('exists and is not ignored by git', () => {
    expect(existsSync(resolve(root, 'CLAUDE.md'))).toBe(true)
    const ignored = spawnSync('git', ['check-ignore', '-q', '--no-index', 'CLAUDE.md'], {
      cwd: root,
    })
    expect(ignored.status).toBe(1)
  })

  it('points to the development guide instead of restating its rules', () => {
    const text = readFileSync(resolve(root, 'CLAUDE.md'), 'utf8')
    expect(text).toContain('docs/content/development.md')
    expect(text).not.toMatch(/full release per month|make beta|make rc|release candidate/i)
  })
})

describe('CHANGELOG.md', () => {
  it('dates every version heading as ISO 8601', () => {
    const changelog = readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8')
    const undated = [...changelog.matchAll(/^## \[(?!Unreleased\]).*$/gm)]
      .map(m => m[0])
      .filter(h => !/^## \[[^\]]+\] - \d{4}-\d{2}-\d{2}$/.test(h))
    expect(undated).toEqual([])
  })
})
