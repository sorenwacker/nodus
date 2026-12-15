/**
 * A test never passes by skipping its work (development.md > Conventions >
 * Tests that need outside files). Ontology tests returned early when a file
 * under one developer's home folder was missing, so CI passed them without
 * parsing anything.
 */
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const root = resolve(__dirname, '../..')

function rustFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return entry === 'target' ? [] : rustFiles(path)
    return path.endsWith('.rs') ? [path] : []
  })
}

/** The test code of a Rust file: everything after its first #[cfg(test)], or all of an integration test */
function testCode(path: string): string {
  const text = readFileSync(path, 'utf8')
  if (path.includes('/src-tauri/tests/')) return text
  const start = text.indexOf('#[cfg(test)]')
  return start < 0 ? '' : text.slice(start)
}

/** `if !<path>.exists() { ... return/continue ... }`: a test that stops when a file is absent */
const SKIP_WHEN_MISSING = /if\s*!\s*[\w.:()]+\.(exists|is_file|is_dir)\(\)\s*\{[^{}]*\b(return|continue)\b/

describe('Rust tests', () => {
  it('do not return early when a file they read is missing', () => {
    const skipping = [...rustFiles(resolve(root, 'src-tauri/src')), ...rustFiles(resolve(root, 'src-tauri/tests'))]
      .filter(path => SKIP_WHEN_MISSING.test(testCode(path)))
      .map(path => relative(root, path))
    expect(skipping).toEqual([])
  })
})
