/**
 * A tag starts a word: its `#` does not follow a letter, a digit, `_`, `/`,
 * `#` or `&`, nor open a link target, and a wikilink holds no tag
 * (PRODUCT_DESIGN.md > Tags start a word).
 *
 * The `#` was matched anywhere, so the heading of a wikilink such as
 * `[[Page#Section]]` and the fragment of a URL became tags, tag nodes and
 * edges between every note that linked to a heading or a page anchor.
 */
import { describe, it, expect } from 'vitest'
import { EditorState, EditorSelection } from '@codemirror/state'
import type { Decoration } from '@codemirror/view'
import { extractHashtags } from '../lib/contentParser'
import { livePreviewState, livePreviewDecorations } from '../lib/livePreview'

describe('extractHashtags', () => {
  it('reads a tag at the start of a line and after whitespace', () => {
    expect(extractHashtags('#first then #second\n\t#third')).toEqual(['first', 'second', 'third'])
  })

  it('does not read the heading of a wikilink', () => {
    expect(extractHashtags('see [[Page#Section]] and [[#Local heading]]')).toEqual([])
  })

  it('does not read the fragment of a URL or a Markdown link', () => {
    expect(extractHashtags('https://example.org/a#frag and [x](https://example.org/#top) and [y](#anchor)')).toEqual([])
  })

  it('does not read a # inside a word', () => {
    expect(extractHashtags('C#sharp, issue#12, ##double')).toEqual([])
  })

  it('reads a tag after punctuation, as in brackets or bold', () => {
    expect(extractHashtags('(#Findable, #Accessible) and **#AIRegulation** and "#quoted"')).toEqual([
      'Findable',
      'Accessible',
      'AIRegulation',
      'quoted',
    ])
  })

  it('does not read an ontology IRI', () => {
    expect(extractHashtags('<http://www.w3.org/2002/07/owl#Thing> and oeso#Leaf')).toEqual([])
  })

  it('reads the tags beside a link that is not one', () => {
    expect(extractHashtags('#kept [[Page#Section]] #also')).toEqual(['kept', 'also'])
  })
})

/** The text of every span live preview marks as a tag */
function markedTags(doc: string): string[] {
  const s = EditorState.create({
    doc,
    selection: EditorSelection.cursor(doc.length),
    extensions: livePreviewState({ wikilinkExists: () => true }),
  })
  const tags: string[] = []
  s.field(livePreviewDecorations).between(0, s.doc.length, (from, to, deco: Decoration) => {
    if ((deco.spec as { class?: string }).class === 'cm-lp-tag') tags.push(s.sliceDoc(from, to))
  })
  return tags
}

describe('live preview tags', () => {
  it('marks what the extractor reads and nothing else', () => {
    const doc = 'C#sharp, issue#12, [y](#anchor) and example.org/a#frag with #idea (#also)\n\nmore'
    expect(markedTags(doc)).toEqual(['#idea', '#also'])
    expect(extractHashtags(doc)).toEqual(['idea', 'also'])
  })
})
