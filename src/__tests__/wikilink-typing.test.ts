/**
 * Linking while typing: the link being typed, what the list offers, and the
 * text a choice writes (PRODUCT_DESIGN.md > Live preview editing > Linking
 * while typing).
 */
import { describe, it, expect } from 'vitest'
import { openLinkAt, suggestionsFor, linkReplacement } from '../lib/wikilinkSuggest'

const nodes = [
  { id: 'a', title: 'Alpha' },
  { id: 'b', title: 'Beta' },
  { id: 'c', title: 'Alphabet soup' },
  { id: 'd', title: 'The alpha test' },
]

describe('the link being typed', () => {
  it('is what follows an open [[ on the cursor line', () => {
    expect(openLinkAt('See [[Be', 8)).toEqual({ start: 4, query: 'Be' })
    expect(openLinkAt('See [[', 6)).toEqual({ start: 4, query: '' })
  })

  it('is closed by ]], a bracket, or a line break', () => {
    expect(openLinkAt('See [[Beta]] and', 16)).toBeNull()
    expect(openLinkAt('See [[Be]', 9)).toBeNull()
    expect(openLinkAt('See [[Be\nnext', 13)).toBeNull()
    expect(openLinkAt('no link', 7)).toBeNull()
  })
})

describe('the list', () => {
  it('ranks an exact title first, then titles starting with the text, then the rest', () => {
    expect(suggestionsFor('alpha', nodes).map(s => s.title)).toEqual(['Alpha', 'Alphabet soup', 'The alpha test'])
  })

  it('ends with Create when no node has exactly the typed title', () => {
    const list = suggestionsFor('alph', nodes)
    expect(list.at(-1)).toEqual({ title: 'alph', create: true })
    expect(list.filter(s => s.create)).toHaveLength(1)
    expect(suggestionsFor('ALPHA', nodes).some(s => s.create)).toBe(false)
  })

  it('offers only Create when nothing matches, so it is the one highlighted', () => {
    expect(suggestionsFor('new note', nodes)).toEqual([{ title: 'new note', create: true }])
  })

  it('leaves out the note being edited, and offers no Create for an empty text', () => {
    expect(suggestionsFor('', nodes, { excludeId: 'a' }).map(s => s.title)).toEqual(['Alphabet soup', 'Beta', 'The alpha test'])
  })
})

describe('the text a choice writes', () => {
  it('replaces the [[ and the typed text with the whole link', () => {
    expect(linkReplacement('See [[Be', 8, { start: 4, query: 'Be' }, 'Beta')).toEqual({ from: 4, to: 8, insert: '[[Beta]]' })
  })

  it('takes in a closing ]] already after the cursor', () => {
    expect(linkReplacement('[[Be]] more', 4, { start: 0, query: 'Be' }, 'Beta')).toEqual({ from: 0, to: 6, insert: '[[Beta]]' })
  })
})
