/**
 * Markdown templates for default workspace content
 * Supports multiple languages
 */
import { buildFeatureOverview, getFeatureTexts } from './featureCatalog'
import { en } from './starterNotes/en'
import { de } from './starterNotes/de'
import { fr } from './starterNotes/fr'
import { es } from './starterNotes/es'
import { it } from './starterNotes/it'

export type SupportedLocale = 'en' | 'de' | 'fr' | 'es' | 'it'

interface StarterTemplates {
  gettingStarted: string
  importingFiles: string
  mathReference: string
  mermaidDemo: string
  researchIdea: string
  quickNote: string
  counterpoint: string
  evidence: string
  projectKickoff: string
  experimentRun: string
  keyFindings: string
  demoCitation: string
  demoComment: string
  demoCharacter: string
  demoLocation: string
  demoTerm: string
  demoItem: string
  /** "What Nodus can do", generated from the feature catalog */
  featureOverview: string
}

/** Texts of the starter notes written by hand; "What Nodus can do" is generated */
export type StarterNoteTexts = Omit<StarterTemplates, 'featureOverview'>

const templates: Record<SupportedLocale, StarterNoteTexts> = { en, de, fr, es, it }

/**
 * Get starter templates for a given locale
 */
export function getStarterTemplates(locale: string): StarterTemplates {
  const supported = locale as SupportedLocale
  return {
    ...(templates[supported] || templates.en),
    featureOverview: buildFeatureOverview(locale, getStarterTitles(locale)),
  }
}

/**
 * Starter node title keys - some nodes intentionally have empty titles
 */
export type StarterTitleKey = keyof StarterTemplates

export interface StarterTitles {
  gettingStarted: string
  importingFiles: string
  mathReference: string
  mermaidDemo: string
  researchIdea: string
  quickNote: string  // Empty title - demonstrates untitled node
  counterpoint: string
  evidence: string
  projectKickoff: string
  experimentRun: string
  keyFindings: string
  demoCitation: string
  demoComment: string
  demoCharacter: string
  demoLocation: string
  demoTerm: string
  demoItem: string
  featureOverview: string
}

/**
 * Get localized node titles
 */
export function getStarterTitles(locale: string): StarterTitles {
  const titles: Record<SupportedLocale, Omit<StarterTitles, 'featureOverview'>> = {
    en: {
      gettingStarted: 'Getting Started',
      importingFiles: 'Importing Files',
      mathReference: 'Typst Math Reference',
      mermaidDemo: 'Mermaid Diagrams',
      researchIdea: 'Research Hypothesis',
      quickNote: '',  // Untitled node
      counterpoint: 'Alternative View',
      evidence: 'Supporting Evidence',
      projectKickoff: 'Project Kickoff',
      experimentRun: 'Experiment Run',
      keyFindings: 'Key Findings',
      demoCitation: 'Doe et al. 2024',
      demoComment: 'Reviewer Comment',
      demoCharacter: 'Dr. Ada Example',
      demoLocation: 'Field Station North',
      demoTerm: 'Knowledge Graph',
      demoItem: 'Sensor Kit A',
    },
    de: {
      gettingStarted: 'Erste Schritte mit Nodus',
      importingFiles: 'Dateien importieren',
      mathReference: 'Typst Mathe-Referenz',
      mermaidDemo: 'Mermaid-Diagramme',
      researchIdea: 'Forschungshypothese',
      quickNote: '',
      counterpoint: 'Alternative Sicht',
      evidence: 'Unterstutzende Belege',
      projectKickoff: 'Projektstart',
      experimentRun: 'Experimentlauf',
      keyFindings: 'Zentrale Ergebnisse',
      demoCitation: 'Doe et al. 2024',
      demoComment: 'Gutachterkommentar',
      demoCharacter: 'Dr. Ada Beispiel',
      demoLocation: 'Feldstation Nord',
      demoTerm: 'Wissensgraph',
      demoItem: 'Sensorkit A',
    },
    fr: {
      gettingStarted: 'Premiers pas avec Nodus',
      importingFiles: 'Importer des fichiers',
      mathReference: 'Reference Typst Math',
      mermaidDemo: 'Diagrammes Mermaid',
      researchIdea: 'Hypothese de Recherche',
      quickNote: '',
      counterpoint: 'Vue Alternative',
      evidence: 'Preuves de Support',
      projectKickoff: 'Lancement du Projet',
      experimentRun: 'Phase de Test',
      keyFindings: 'Resultats Cles',
      demoCitation: 'Doe et al. 2024',
      demoComment: 'Commentaire du Relecteur',
      demoCharacter: 'Dr Ada Exemple',
      demoLocation: 'Station de Terrain Nord',
      demoTerm: 'Graphe de Connaissances',
      demoItem: 'Kit de Capteurs A',
    },
    es: {
      gettingStarted: 'Primeros pasos con Nodus',
      importingFiles: 'Importar archivos',
      mathReference: 'Referencia Typst Math',
      mermaidDemo: 'Diagramas Mermaid',
      researchIdea: 'Hipotesis de Investigacion',
      quickNote: '',
      counterpoint: 'Vista Alternativa',
      evidence: 'Evidencia de Apoyo',
      projectKickoff: 'Inicio del Proyecto',
      experimentRun: 'Fase de Experimento',
      keyFindings: 'Hallazgos Clave',
      demoCitation: 'Doe et al. 2024',
      demoComment: 'Comentario del Revisor',
      demoCharacter: 'Dra. Ada Ejemplo',
      demoLocation: 'Estacion de Campo Norte',
      demoTerm: 'Grafo de Conocimiento',
      demoItem: 'Kit de Sensores A',
    },
    it: {
      gettingStarted: 'Primi passi con Nodus',
      importingFiles: 'Importare file',
      mathReference: 'Riferimento Typst Math',
      mermaidDemo: 'Diagrammi Mermaid',
      researchIdea: 'Ipotesi di Ricerca',
      quickNote: '',
      counterpoint: 'Vista Alternativa',
      evidence: 'Prove di Supporto',
      projectKickoff: 'Avvio del Progetto',
      experimentRun: 'Fase Sperimentale',
      keyFindings: 'Risultati Chiave',
      demoCitation: 'Doe et al. 2024',
      demoComment: 'Commento del Revisore',
      demoCharacter: 'Dr.ssa Ada Esempio',
      demoLocation: 'Stazione di Campo Nord',
      demoTerm: 'Grafo della Conoscenza',
      demoItem: 'Kit Sensori A',
    },
  }
  const supported = locale as SupportedLocale
  return { ...(titles[supported] || titles.en), featureOverview: getFeatureTexts(locale).title }
}

/**
 * Get starter node configurations (positions, sizes, and optional colors)
 */
export interface StarterNodeConfig {
  key: keyof StarterTemplates
  canvas_x: number
  canvas_y: number
  width: number
  height: number
  color_theme?: string | null  // Node background color
  node_type?: string  // note (default), citation, character, location, term, item
}

export function getStarterNodeConfigs(): StarterNodeConfig[] {
  return [
    // Every feature with where to find it, left of the tutorial
    { key: 'featureOverview', canvas_x: -800, canvas_y: 100, width: 800, height: 1550 },
    // Main tutorial nodes (no color)
    { key: 'gettingStarted', canvas_x: 100, canvas_y: 100, width: 500, height: 600 },
    { key: 'importingFiles', canvas_x: 700, canvas_y: 100, width: 520, height: 720 },
    { key: 'mathReference', canvas_x: 100, canvas_y: 780, width: 560, height: 620 },
    { key: 'mermaidDemo', canvas_x: 700, canvas_y: 900, width: 520, height: 800 },
    // Colored example nodes
    { key: 'researchIdea', canvas_x: 1340, canvas_y: 100, width: 400, height: 320, color_theme: 'rgba(59, 130, 246, 0.18)' },  // blue
    { key: 'quickNote', canvas_x: 1340, canvas_y: 480, width: 300, height: 150, color_theme: 'rgba(234, 179, 8, 0.18)' },  // yellow (no title)
    { key: 'counterpoint', canvas_x: 1340, canvas_y: 700, width: 380, height: 280, color_theme: 'rgba(249, 115, 22, 0.18)' },  // orange
    { key: 'evidence', canvas_x: 1340, canvas_y: 1040, width: 380, height: 280, color_theme: 'rgba(34, 197, 94, 0.18)' },  // green
    // Dated project notes (tagged and threaded by the demo storyline)
    { key: 'projectKickoff', canvas_x: 1860, canvas_y: 180, width: 380, height: 240 },
    { key: 'experimentRun', canvas_x: 1860, canvas_y: 470, width: 380, height: 240 },
    { key: 'keyFindings', canvas_x: 1860, canvas_y: 760, width: 380, height: 240 },
    // Dated citation outside the storyline - shows the timeline's unassigned lane
    { key: 'demoCitation', canvas_x: 2400, canvas_y: 760, width: 400, height: 240, node_type: 'citation' },
    // A question about the research example
    { key: 'demoComment', canvas_x: 1340, canvas_y: 1380, width: 360, height: 140 },
    // One node per entity type, grouped by the entity-types tag
    { key: 'demoCharacter', canvas_x: 1860, canvas_y: 1350, width: 340, height: 170, node_type: 'character' },
    { key: 'demoLocation', canvas_x: 2240, canvas_y: 1350, width: 340, height: 170, node_type: 'location' },
    { key: 'demoTerm', canvas_x: 1860, canvas_y: 1560, width: 340, height: 170, node_type: 'term' },
    { key: 'demoItem', canvas_x: 2240, canvas_y: 1560, width: 340, height: 170, node_type: 'item' },
  ]
}

/**
 * Starter tag groups: nodes that belong together share a tag
 * (docs/design/remove-frames.md)
 */
export interface StarterTagGroup {
  tag: string
  nodeKeys: Array<keyof StarterTemplates>
}

export function getStarterTagGroups(): StarterTagGroup[] {
  return [
    { tag: 'demo-project', nodeKeys: ['projectKickoff', 'experimentRun', 'keyFindings'] },
    { tag: 'entity-types', nodeKeys: ['demoCharacter', 'demoLocation', 'demoTerm', 'demoItem'] },
  ]
}

/**
 * Starter storyline configuration (threads the dated project notes, giving
 * the storyline panel, reader, and timelines sheet content out of the box)
 */
export interface StarterStorylineConfig {
  nodeKeys: Array<keyof StarterTemplates>
  color: string
}

export function getStarterStorylineConfig(): StarterStorylineConfig {
  return {
    nodeKeys: ['projectKickoff', 'experimentRun', 'keyFindings'],
    color: '#8b5cf6',
  }
}

const storylineTitles: Record<SupportedLocale, { title: string; description: string }> = {
  en: { title: 'Project Story', description: 'From kickoff to findings' },
  de: { title: 'Projektgeschichte', description: 'Vom Start zu den Ergebnissen' },
  fr: { title: 'Recit du Projet', description: 'Du lancement aux resultats' },
  es: { title: 'Historia del Proyecto', description: 'Del inicio a los hallazgos' },
  it: { title: 'Storia del Progetto', description: "Dall'avvio ai risultati" },
}

export function getStarterStorylineTitle(locale: string): string {
  const supported = locale as SupportedLocale
  return (storylineTitles[supported] || storylineTitles.en).title
}

export function getStarterStorylineDescription(locale: string): string {
  const supported = locale as SupportedLocale
  return (storylineTitles[supported] || storylineTitles.en).description
}

/**
 * Get starter edge configurations (connections between starter nodes)
 * Demonstrates all edge types and directed/undirected options
 */
export interface StarterEdgeConfig {
  sourceKey: keyof StarterTemplates
  targetKey: keyof StarterTemplates
  linkType: string  // related (gray), cites (blue), blocks (red), supports (green), contradicts (orange)
  labelKey: string  // Key for localized label lookup
  directed: boolean  // true = arrow, false = no arrow
}

/**
 * Edge label translations
 */
export type EdgeLabelKey = 'seeAlso' | 'diagrams' | 'references' | 'backedBy' | 'challenges' | 'disputes' | 'example' | 'source'

interface EdgeLabels {
  seeAlso: string
  diagrams: string
  references: string
  backedBy: string
  challenges: string
  disputes: string
  example: string
  source: string
}

const edgeLabels: Record<SupportedLocale, EdgeLabels> = {
  en: {
    seeAlso: 'see also',
    diagrams: 'diagrams',
    references: 'references',
    backedBy: 'backed by',
    challenges: 'challenges',
    disputes: 'disputes',
    example: 'example',
    source: 'source',
  },
  de: {
    seeAlso: 'siehe auch',
    diagrams: 'Diagramme',
    references: 'Referenzen',
    backedBy: 'gestützt durch',
    challenges: 'widerspricht',
    disputes: 'bestreitet',
    example: 'Beispiel',
    source: 'Quelle',
  },
  fr: {
    seeAlso: 'voir aussi',
    diagrams: 'diagrammes',
    references: 'références',
    backedBy: 'soutenu par',
    challenges: 'contredit',
    disputes: 'conteste',
    example: 'exemple',
    source: 'source',
  },
  es: {
    seeAlso: 'ver también',
    diagrams: 'diagramas',
    references: 'referencias',
    backedBy: 'respaldado por',
    challenges: 'contradice',
    disputes: 'disputa',
    example: 'ejemplo',
    source: 'fuente',
  },
  it: {
    seeAlso: 'vedi anche',
    diagrams: 'diagrammi',
    references: 'riferimenti',
    backedBy: 'supportato da',
    challenges: 'contraddice',
    disputes: 'contesta',
    example: 'esempio',
    source: 'fonte',
  },
}

/**
 * Get localized edge label
 */
export function getEdgeLabel(labelKey: string, locale: string): string {
  if (!labelKey) return ''
  const supported = locale as SupportedLocale
  const labels = edgeLabels[supported] || edgeLabels.en
  return labels[labelKey as EdgeLabelKey] || ''
}

export function getStarterEdgeConfigs(): StarterEdgeConfig[] {
  return [
    // Tutorial connections (undirected - bidirectional relationships)
    { sourceKey: 'gettingStarted', targetKey: 'importingFiles', linkType: 'related', labelKey: 'seeAlso', directed: false },
    { sourceKey: 'gettingStarted', targetKey: 'mathReference', linkType: 'related', labelKey: '', directed: false },
    { sourceKey: 'gettingStarted', targetKey: 'mermaidDemo', linkType: 'related', labelKey: 'diagrams', directed: false },

    // Directed edges showing information flow
    { sourceKey: 'importingFiles', targetKey: 'mathReference', linkType: 'cites', labelKey: 'references', directed: true },  // blue arrow
    { sourceKey: 'mathReference', targetKey: 'mermaidDemo', linkType: 'cites', labelKey: '', directed: true },  // blue arrow

    // Research example edges - demonstrating all link types
    { sourceKey: 'researchIdea', targetKey: 'evidence', linkType: 'supports', labelKey: 'backedBy', directed: true },  // green arrow
    { sourceKey: 'evidence', targetKey: 'researchIdea', linkType: 'supports', labelKey: '', directed: true },  // green arrow back

    { sourceKey: 'counterpoint', targetKey: 'researchIdea', linkType: 'contradicts', labelKey: 'challenges', directed: true },  // orange arrow
    { sourceKey: 'counterpoint', targetKey: 'evidence', linkType: 'blocks', labelKey: 'disputes', directed: true },  // red arrow

    // Undirected association
    { sourceKey: 'quickNote', targetKey: 'researchIdea', linkType: 'related', labelKey: '', directed: false },  // gray, no arrow

    // Cross-reference between tutorial and examples
    { sourceKey: 'gettingStarted', targetKey: 'researchIdea', linkType: 'cites', labelKey: 'example', directed: true },  // blue arrow

    // Demo project: findings cite the dated citation node
    { sourceKey: 'keyFindings', targetKey: 'demoCitation', linkType: 'cites', labelKey: 'source', directed: true },
    // Comment node annotating the research example
    { sourceKey: 'demoComment', targetKey: 'researchIdea', linkType: 'related', labelKey: '', directed: false },
  ]
}

// Legacy exports for backwards compatibility
