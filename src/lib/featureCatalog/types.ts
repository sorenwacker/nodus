/**
 * Types of the feature catalog (PRODUCT_DESIGN.md > Starter Content).
 */

/** Something from outside the app that a feature needs before it can be tried */
export const FEATURE_NEEDS = [
  'llm',
  'pdf',
  'annotatedPdf',
  'folder',
  'ontology',
  'bibtex',
  'zotero',
  'internet',
  'secondComputer',
] as const

export type FeatureNeed = (typeof FEATURE_NEEDS)[number]

export const FEATURE_IDS = [
  'canvas',
  'nodeTypes',
  'tags',
  'selection',
  'snapToGrid',
  'editing',
  'fullscreenEditor',
  'edgeTypes',
  'wikilinks',
  'edgeRouting',
  'neighborhood',
  'physics',
  'layouts',
  'storylines',
  'comments',
  'readNode',
  'edgeGestures',
  'timelines',
  'exportDocument',
  'typstMath',
  'mermaid',
  'workspaces',
  'printPdf',
  'exportImage',
  'okfExport',
  'shortcuts',
  'appearance',
  'smartLayout',
  'pdfImport',
  'pdfGraph',
  'pdfHighlights',
  'okfBackfill',
  'ontologyImport',
  'vaultImport',
  'folderSync',
  'zotero',
  'citationGraph',
  'bibtex',
  'llmProviders',
  'agent',
  'sshSync',
] as const

export type FeatureId = (typeof FEATURE_IDS)[number]

/** One feature, as a reader of the starter note or the assistant meets it */
export interface FeatureText {
  /** Short name, as the note's list shows it in bold */
  name: string
  /** What it does, one sentence */
  what: string
  /** Where it is in the app, without a closing full stop */
  where: string
}

/** Every string of the starter note in one locale */
export interface FeatureTexts {
  /** Title of the starter note */
  title: string
  intro: string
  localHeading: string
  outsideHeading: string
  whereLabel: string
  /** Sentence naming the starter note to try a feature on; `{note}` is its link */
  tryOn: string
  /** Sentence naming what a feature needs; `{need}` is the need */
  needsLine: string
  needs: Record<FeatureNeed, string>
  features: Record<FeatureId, FeatureText>
}
