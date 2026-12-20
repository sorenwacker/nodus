// @vitest-environment node
/**
 * The feature catalog is held to the Features page: every section of the page
 * is in the catalog, and the starter note "What Nodus can do" lists every
 * entry in every locale (PRODUCT_DESIGN.md > Starter Content).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  FEATURE_CATALOG,
  FEATURE_NEEDS,
  getFeatureTexts,
  buildFeatureOverview,
} from '../lib/featureCatalog'
import {
  getStarterTemplates,
  getStarterTitles,
  getStarterNodeConfigs,
} from '../lib/templates'
import type { SupportedLocale } from '../lib/templates'

const LOCALES: SupportedLocale[] = ['en', 'de', 'fr', 'es', 'it']

/**
 * Headings of the Features page that are not a feature of their own. Each
 * needs a reason; a heading listed here that the page no longer has fails.
 */
const NOT_FEATURES: Record<string, string> = {
  Canvas: 'groups the canvas sections',
  Connections: 'groups the edge sections',
  'Obsidian Integration': 'groups the vault sections',
  'Citation Management': 'groups the citation sections',
  'LLM Integration': 'groups the AI sections',
  'Export Options': 'groups the export sections',
  'Data Storage': 'groups the storage sections',
  Examples: 'examples of Typst syntax, under Math with Typst',
  'Local-First Architecture': 'a property of the app, not something to use',
  Privacy: 'a property of the app, not something to use',
}

/** Level-2 and level-3 headings of the Features page, outside code fences */
function featurePageHeadings(): string[] {
  const text = readFileSync(resolve(__dirname, '../../docs/content/features.md'), 'utf8')
  const headings: string[] = []
  let inFence = false
  for (const line of text.split('\n')) {
    if (/^(```|~~~)/.test(line)) inFence = !inFence
    if (inFence) continue
    const match = /^#{2,3} (.+)$/.exec(line)
    if (match) headings.push(match[1].trim())
  }
  return headings
}

describe('feature catalog against the Features page', () => {
  const headings = featurePageHeadings()
  const named = FEATURE_CATALOG.flatMap(entry => entry.docSections)

  it('names every section of the page in one entry, or as not a feature', () => {
    for (const heading of headings) {
      if (heading in NOT_FEATURES) continue
      const count = named.filter(section => section === heading).length
      expect(count, `"${heading}" in ${count} catalog entries`).toBe(1)
    }
  })

  it('names only sections the page has', () => {
    for (const section of [...named, ...Object.keys(NOT_FEATURES)]) {
      expect(headings, `"${section}" is not a heading of features.md`).toContain(section)
    }
  })

  it('gives every feature that needs nothing from outside a starter note to try it on', () => {
    const starterKeys = new Set(getStarterNodeConfigs().map(config => config.key))
    for (const entry of FEATURE_CATALOG) {
      if (entry.needs) {
        expect(FEATURE_NEEDS, `${entry.id} needs ${entry.needs}`).toContain(entry.needs)
        continue
      }
      expect(entry.tryOn, `${entry.id} has no starter note to try it on`).toBeDefined()
      expect(starterKeys.has(entry.tryOn!), `${entry.id} tries on ${entry.tryOn}`).toBe(true)
      for (const locale of LOCALES) {
        expect(getStarterTitles(locale)[entry.tryOn!], `${entry.tryOn} title in ${locale}`).not.toBe('')
      }
    }
  })

  it('has unique ids', () => {
    const ids = FEATURE_CATALOG.map(entry => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('feature texts in every locale', () => {
  it('has a name, a description and a place for every entry and every need', () => {
    for (const locale of LOCALES) {
      const texts = getFeatureTexts(locale)
      for (const entry of FEATURE_CATALOG) {
        const text = texts.features[entry.id]
        expect(text, `${entry.id} in ${locale}`).toBeDefined()
        expect(text.name.trim(), `${entry.id} name in ${locale}`).not.toBe('')
        expect(text.what.trim(), `${entry.id} what in ${locale}`).not.toBe('')
        expect(text.where.trim(), `${entry.id} where in ${locale}`).not.toBe('')
      }
      for (const need of FEATURE_NEEDS) {
        expect(texts.needs[need]?.trim(), `need ${need} in ${locale}`).toBeTruthy()
      }
    }
  })
})

describe('the "What Nodus can do" starter note', () => {
  it('is a starter note in every locale, generated from the catalog', () => {
    const keys = getStarterNodeConfigs().map(config => config.key)
    expect(keys).toContain('featureOverview')
    for (const locale of LOCALES) {
      expect(getStarterTemplates(locale).featureOverview).toBe(
        buildFeatureOverview(locale, getStarterTitles(locale))
      )
      expect(getStarterTitles(locale).featureOverview).toBe(getFeatureTexts(locale).title)
    }
  })

  it('lists every feature once, with a link to its starter note or what it needs', () => {
    for (const locale of LOCALES) {
      const titles = getStarterTitles(locale)
      const texts = getFeatureTexts(locale)
      const note = buildFeatureOverview(locale, titles)
      const lines = note.split('\n')
      for (const entry of FEATURE_CATALOG) {
        const name = texts.features[entry.id].name
        const line = lines.filter(l => l.startsWith(`- **${name}**`))
        expect(line, `${entry.id} lines in ${locale}`).toHaveLength(1)
        if (entry.needs) {
          expect(line[0], `${entry.id} in ${locale}`).toContain(texts.needs[entry.needs])
        } else {
          expect(line[0], `${entry.id} in ${locale}`).toContain(`[[${titles[entry.tryOn!]}]]`)
        }
      }
    }
  })

  it('lists the features that work locally before those that need outside material', () => {
    const texts = getFeatureTexts('en')
    const note = buildFeatureOverview('en', getStarterTitles('en'))
    const lastLocal = Math.max(
      ...FEATURE_CATALOG.filter(e => !e.needs).map(e => note.indexOf(`- **${texts.features[e.id].name}**`))
    )
    const firstOutside = Math.min(
      ...FEATURE_CATALOG.filter(e => e.needs).map(e => note.indexOf(`- **${texts.features[e.id].name}**`))
    )
    expect(lastLocal).toBeLessThan(firstOutside)
    expect(note.indexOf(`## ${texts.outsideHeading}`)).toBeGreaterThan(lastLocal)
  })
})
