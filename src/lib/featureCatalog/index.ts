/**
 * Feature catalog: one entry per feature on the Features page, the single
 * source of the starter note "What Nodus can do" and of the assistant's list
 * of features (PRODUCT_DESIGN.md > Starter Content). A test holds the entries
 * to the sections of docs/content/features.md.
 */
import type { StarterTitleKey, StarterTitles, SupportedLocale } from '../templates'
import type { FeatureId, FeatureNeed, FeatureTexts } from './types'
import { en } from './en'
import { de } from './de'
import { fr } from './fr'
import { es } from './es'
import { it } from './it'

export { FEATURE_NEEDS, FEATURE_IDS } from './types'
export type { FeatureId, FeatureNeed, FeatureText, FeatureTexts } from './types'

export interface FeatureEntry {
  id: FeatureId
  /** Headings of docs/content/features.md that describe the feature */
  docSections: string[]
  /** Starter note to try the feature on; required when nothing from outside is needed */
  tryOn?: StarterTitleKey
  /** What the feature needs from outside the app before it can be tried */
  needs?: FeatureNeed
}

export const FEATURE_CATALOG: FeatureEntry[] = [
  { id: 'canvas', docSections: ['Infinite Canvas'], tryOn: 'gettingStarted' },
  { id: 'nodeTypes', docSections: ['Node Types'], tryOn: 'demoTerm' },
  { id: 'tags', docSections: ['Tags'], tryOn: 'projectKickoff' },
  { id: 'selection', docSections: ['Selection & Multi-Select'], tryOn: 'researchIdea' },
  { id: 'snapToGrid', docSections: ['Snap to grid'], tryOn: 'researchIdea' },
  { id: 'editing', docSections: ['Editing Notes'], tryOn: 'gettingStarted' },
  { id: 'fullscreenEditor', docSections: ['Fullscreen Editor'], tryOn: 'mathReference' },
  { id: 'edgeTypes', docSections: ['Edge Types'], tryOn: 'researchIdea' },
  { id: 'wikilinks', docSections: ['Wikilink Edges'], tryOn: 'gettingStarted' },
  { id: 'edgeRouting', docSections: ['Edge Routing'], tryOn: 'researchIdea' },
  { id: 'neighborhood', docSections: ['Neighbor Highlighting', 'Neighborhood View'], tryOn: 'researchIdea' },
  { id: 'physics', docSections: ['Physics Mode'], tryOn: 'researchIdea' },
  { id: 'layouts', docSections: ['Layout Algorithms'], tryOn: 'researchIdea' },
  { id: 'storylines', docSections: ['Storylines'], tryOn: 'projectKickoff' },
  { id: 'comments', docSections: ['Anchored notes and comments'], tryOn: 'demoComment' },
  { id: 'readNode', docSections: ['Reading a long node'], tryOn: 'mathReference' },
  { id: 'edgeGestures', docSections: ['Storyline Panel', 'Learning the edge gestures'], tryOn: 'projectKickoff' },
  { id: 'timelines', docSections: ['Timelines'], tryOn: 'projectKickoff' },
  { id: 'exportDocument', docSections: ['Exporting a document', 'Typst Export', 'PDF Generation'], tryOn: 'keyFindings' },
  { id: 'typstMath', docSections: ['Math with Typst'], tryOn: 'mathReference' },
  { id: 'mermaid', docSections: ['Diagrams with Mermaid'], tryOn: 'mermaidDemo' },
  { id: 'workspaces', docSections: ['Workspace Separation'], tryOn: 'gettingStarted' },
  { id: 'printPdf', docSections: ['Print to PDF'], tryOn: 'researchIdea' },
  { id: 'exportImage', docSections: ['Export as PNG or PDF'], tryOn: 'researchIdea' },
  { id: 'okfExport', docSections: ['Markdown Export', 'Open Knowledge Format Export'], tryOn: 'gettingStarted' },
  { id: 'shortcuts', docSections: ['Keyboard Shortcuts'], tryOn: 'gettingStarted' },
  { id: 'appearance', docSections: ['Themes', 'Dashed border'], tryOn: 'evidence' },
  { id: 'smartLayout', docSections: ['Smart Layout'], needs: 'llm' },
  { id: 'pdfImport', docSections: ['Watching a PDF import work'], needs: 'pdf' },
  { id: 'pdfGraph', docSections: ['Expanding a PDF into a graph'], needs: 'pdf' },
  { id: 'pdfHighlights', docSections: ['Importing PDF highlights'], needs: 'annotatedPdf' },
  { id: 'okfBackfill', docSections: ['Bringing a vault to OKF'], needs: 'folder' },
  { id: 'ontologyImport', docSections: ['Importing an ontology'], needs: 'ontology' },
  { id: 'vaultImport', docSections: ['Vault Import'], needs: 'folder' },
  { id: 'folderSync', docSections: ['Bi-directional Sync'], needs: 'folder' },
  { id: 'zotero', docSections: ['Zotero Integration'], needs: 'zotero' },
  { id: 'citationGraph', docSections: ['Semantic Scholar Integration', 'Citation Graph'], needs: 'internet' },
  { id: 'bibtex', docSections: ['BibTeX Import'], needs: 'bibtex' },
  { id: 'llmProviders', docSections: ['Supported Providers'], needs: 'llm' },
  {
    id: 'agent',
    docSections: ['Agent Features', 'Ask AI on the canvas vs. on a node', 'Plan-first approval', 'Agent log'],
    needs: 'llm',
  },
  { id: 'sshSync', docSections: ['Sync between computers'], needs: 'secondComputer' },
]

const TEXTS: Record<SupportedLocale, FeatureTexts> = { en, de, fr, es, it }

export function getFeatureTexts(locale: string): FeatureTexts {
  return TEXTS[locale as SupportedLocale] || TEXTS.en
}

/** What a feature does, where it is, and the note to try it on or what it needs */
function featureSentences(entry: FeatureEntry, texts: FeatureTexts, note: string): string {
  const { what, where } = texts.features[entry.id]
  const tail = entry.needs
    ? texts.needsLine.replace('{need}', texts.needs[entry.needs])
    : texts.tryOn.replace('{note}', note)
  return `${what} ${texts.whereLabel}: ${where}. ${tail}`
}

/** One catalog entry as app_guide returns it, to the in-app agent and to MCP clients */
export interface FeatureDescription {
  id: FeatureId
  name: string
  description: string
}

/**
 * One catalog entry in the given language: its name, and what it does, where
 * it is, and the note to try it on or what it needs. Null for an id the
 * catalog does not have.
 */
export function describeFeature(id: string, locale: string, titles: StarterTitles): FeatureDescription | null {
  const entry = FEATURE_CATALOG.find(e => e.id === id)
  if (!entry) return null
  const texts = getFeatureTexts(locale)
  const note = entry.tryOn ? `"${titles[entry.tryOn]}"` : ''
  return { id: entry.id, name: texts.features[entry.id].name, description: featureSentences(entry, texts, note) }
}

/** Every catalog id with its name in the given language */
export function featureNames(locale: string): Array<{ id: FeatureId; name: string }> {
  const texts = getFeatureTexts(locale)
  return FEATURE_CATALOG.map(entry => ({ id: entry.id, name: texts.features[entry.id].name }))
}

/** The catalog for the agent's system prompt: each id with its English name */
export function featureIndex(): string {
  return FEATURE_CATALOG.map(entry => `${entry.id} (${en.features[entry.id].name})`).join(', ')
}

/**
 * The starter note "What Nodus can do": one line per catalog entry, those that
 * can be tried on the starter notes first, those that need something from
 * outside after them. Starter titles come in as an argument so the catalog
 * does not import the templates that import it.
 */
export function buildFeatureOverview(locale: string, titles: StarterTitles): string {
  const texts = getFeatureTexts(locale)
  const line = (entry: FeatureEntry): string =>
    `- **${texts.features[entry.id].name}**: ${featureSentences(entry, texts, entry.tryOn ? `[[${titles[entry.tryOn]}]]` : '')}`
  const local = FEATURE_CATALOG.filter(entry => !entry.needs).map(line)
  const outside = FEATURE_CATALOG.filter(entry => entry.needs).map(line)
  return [
    `# ${texts.title}`,
    '',
    texts.intro,
    '',
    `## ${texts.localHeading}`,
    '',
    ...local,
    '',
    `## ${texts.outsideHeading}`,
    '',
    ...outside,
  ].join('\n')
}
