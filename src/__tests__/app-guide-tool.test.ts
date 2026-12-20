/**
 * The agent answers "how do I..." from the feature catalog
 * (PRODUCT_DESIGN.md > Answering questions about the app).
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { toolRegistry, type ToolContext } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import { getAgentMode } from '../llm/agentModes'
import { buildSystemPrompt } from '../canvas/composables/agent/systemPrompt'
import { FEATURE_CATALOG, getFeatureTexts } from '../lib/featureCatalog'
import { getStarterTitles } from '../lib/templates'

registerCoreTools()

const context = { store: { filteredNodes: [] }, log: () => {} } as unknown as ToolContext

describe('app_guide tool', () => {
  beforeEach(() => localStorage.removeItem('nodus-locale'))

  it('is offered while planning and while executing', () => {
    expect(toolRegistry.has('app_guide')).toBe(true)
    expect(getAgentMode('plan').toolWhitelist).toContain('app_guide')
    expect(getAgentMode('execute').toolWhitelist).toContain('app_guide')
  })

  it('returns what a feature does, where it is and what it needs, in the app language', async () => {
    localStorage.setItem('nodus-locale', 'de')
    const zotero = getFeatureTexts('de').features.zotero
    const result = await toolRegistry.execute('app_guide', { feature: 'zotero' }, context)
    expect(result).toContain(zotero.name)
    expect(result).toContain(zotero.what)
    expect(result).toContain(zotero.where)
    expect(result).toContain(getFeatureTexts('de').needs.zotero)
  })

  it('names the starter note to try a local feature on', async () => {
    const result = await toolRegistry.execute('app_guide', { feature: 'timelines' }, context)
    expect(result).toContain(getFeatureTexts('en').features.timelines.where)
    expect(result).toContain(getStarterTitles('en').projectKickoff)
  })

  it('lists the ids for a feature it does not know', async () => {
    const result = await toolRegistry.execute('app_guide', { feature: 'teleport' }, context)
    for (const entry of FEATURE_CATALOG) expect(result).toContain(entry.id)
  })
})

describe('system prompt', () => {
  it('lists every feature of the catalog and how to look one up', () => {
    const prompt = buildSystemPrompt([], [], 'ws', 'plan').content
    const en = getFeatureTexts('en')
    for (const entry of FEATURE_CATALOG) {
      expect(prompt, entry.id).toContain(`${entry.id} (${en.features[entry.id].name})`)
    }
    expect(prompt).toContain('app_guide(feature)')
    expect(prompt).toMatch(/at most one feature/i)
  })
})
