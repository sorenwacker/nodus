/**
 * The declared version has one value.
 *
 * The release workflow refuses a tag whose version disagrees with either
 * manifest, which is correct but late: the mismatch is found after the tag is
 * pushed and the release has already failed. This finds it at commit time.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')

describe('version consistency', () => {
  it('declares the same version in package.json and Cargo.toml', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf-8')).version
    const cargo = readFileSync(resolve(ROOT, 'src-tauri/Cargo.toml'), 'utf-8')
      .split('\n')
      .find(line => line.startsWith('version'))
      ?.replace(/.*"(.*)".*/, '$1')

    expect(cargo, 'src-tauri/Cargo.toml declares no version').toBeTruthy()
    expect(cargo).toBe(pkg)
  })

  it('has a changelog entry for the declared version', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf-8')).version
    const changelog = readFileSync(resolve(ROOT, 'CHANGELOG.md'), 'utf-8')

    expect(changelog).toContain(`## [${pkg}]`)
  })
})
