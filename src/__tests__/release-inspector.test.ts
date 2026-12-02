/**
 * Released builds do not carry the web inspector
 * (development.md > Measuring canvas performance).
 *
 * The inspector reaches every backend command and the page's storage. A
 * measurement build opts in through the `inspector` feature.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const cargo = readFileSync(resolve(__dirname, '../../src-tauri/Cargo.toml'), 'utf8')

describe('the web inspector', () => {
  it('is not a feature of the tauri dependency itself', () => {
    const tauriLine = cargo.split('\n').find(line => /^tauri\s*=/.test(line)) ?? ''
    expect(tauriLine).not.toMatch(/devtools/)
  })

  it('is available to a build that asks for it', () => {
    expect(cargo).toMatch(/^inspector\s*=\s*\["tauri\/devtools"\]/m)
    expect(readFileSync(resolve(__dirname, '../../Makefile'), 'utf8')).toMatch(/build-inspect:[\s\S]*--features inspector/)
  })
})
