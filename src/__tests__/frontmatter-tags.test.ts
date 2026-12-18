/**
 * The tags a note's frontmatter declares, in the three forms Obsidian writes
 * (features.md > Tags).
 *
 * After `tags:` the inline form matched any whitespace, a line break included,
 * so a note with an empty tags property took its next line as a tag:
 * `tags:` then `title: Foo` gave the tag "title: Foo".
 */
import { describe, it, expect } from 'vitest'
import { extractFrontmatterTags } from '../lib/extraction'

const note = (frontmatter: string) => `---\n${frontmatter}\n---\nbody`

describe('extractFrontmatterTags', () => {
  it('reads the inline, bracketed and list forms', () => {
    expect(extractFrontmatterTags(note('tags: alpha, "beta"'))).toEqual(['alpha', 'beta'])
    expect(extractFrontmatterTags(note('tags: [alpha, beta]'))).toEqual(['alpha', 'beta'])
    expect(extractFrontmatterTags(note('tags:\n  - alpha\n  - beta'))).toEqual(['alpha', 'beta'])
  })

  it('reads no tag from an empty tags property', () => {
    expect(extractFrontmatterTags(note('tags:\ntitle: Foo'))).toBeNull()
    expect(extractFrontmatterTags(note('tags:   \ntitle: Foo'))).toBeNull()
    expect(extractFrontmatterTags(note('tags:\n[not, tags]'))).toBeNull()
  })

  it('reads a list after the tags property, whatever follows it', () => {
    expect(extractFrontmatterTags(note('tags:\n  - alpha\ntitle: Foo'))).toEqual(['alpha'])
  })
})
