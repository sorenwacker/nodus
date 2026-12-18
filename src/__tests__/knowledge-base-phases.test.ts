/**
 * A run that works in phases reports what all of them found.
 *
 * The accumulator was reassigned each phase, so the completion payload carried
 * only the last phase's results - typically the smallest - and everything the
 * earlier phases found was dropped without a word
 * (PRODUCT_DESIGN.md > Reporting what a multi-phase run found).
 *
 * The same loss happened when a later phase came back incomplete: that
 * phase's findings were sent and the completed phases' were not. And the build
 * stopped once the workspace held its target number of nodes, though it
 * creates none itself: in a workspace of fifty notes it ran one phase.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const deepResearch = vi.fn()

vi.mock('../llm/research', () => ({
  deepResearch: (...args: unknown[]) => deepResearch(...args),
  assessCompleteness: () => ({ score: 1, missing: [], suggestions: [] }),
}))

/**
 * A phase counts as complete only when its findings reach its minimum, and the
 * largest phase asks for fifteen. Fewer, and the run stops early to ask for
 * more research instead of reaching the completion payload under test.
 */
function phaseResult(tag: string) {
  return {
    findings: Array.from({ length: 15 }, (_, i) => ({
      claim: `${tag} finding ${i + 1}`,
      sources: [],
      confidence: 1,
    })),
    concepts: [`${tag} concept`],
    sources: [],
    completenessScore: 1,
    suggestedFollowUps: [`${tag} follow-up`],
    queriesPerformed: [],
  }
}

describe('a knowledge base built in phases', () => {
  beforeEach(() => {
    deepResearch.mockReset()
  })

  it('reports the findings of every phase, not only the last', async () => {
    const { toolRegistry } = await import('../llm/registry')
    const { registerCoreTools } = await import('../llm/tools')
    registerCoreTools()

    let phase = 0
    deepResearch.mockImplementation(async () => phaseResult(`phase-${++phase}`))

    const ctx = {
      store: {
        filteredNodes: [],
        filteredEdges: [],
      },
      log: () => {},
    } as never

    const result = await toolRegistry.execute(
      'build_knowledge_base',
      { topic: 'photosynthesis', target_nodes: 1000 },
      ctx
    )

    expect(result.startsWith('__KB_BUILD_COMPLETE__:'), result.slice(0, 60)).toBe(true)
    const payload = JSON.parse(result.replace('__KB_BUILD_COMPLETE__:', ''))
    const claims = payload.findings.map((f: { claim: string }) => f.claim)

    expect(phase, 'the test needs more than one phase to be meaningful').toBeGreaterThan(1)

    // The payload is capped, so the point is not how many findings survive but
    // that no phase is cut out of the report by where the cap falls
    const represented = new Set(claims.map((c: string) => c.split(' ')[0]))
    expect(represented.size, `phases missing from the report: ${[...represented].join(', ')}`).toBe(
      phase
    )
  })

  async function build(ctx: object, args: Record<string, unknown> = {}) {
    const { toolRegistry } = await import('../llm/registry')
    const { registerCoreTools } = await import('../llm/tools')
    registerCoreTools()
    return toolRegistry.execute('build_knowledge_base', { topic: 'photosynthesis', ...args }, ctx as never)
  }

  it('reports what the completed phases found when a later one is incomplete (M64)', async () => {
    let phase = 0
    deepResearch.mockImplementation(async () => {
      phase++
      if (phase < 3) return phaseResult(`phase-${phase}`)
      // An incomplete phase with nothing in its findings field
      return { ...phaseResult(`phase-${phase}`), findings: undefined }
    })

    const result = await build({ store: { filteredNodes: [], filteredEdges: [] }, log: () => {} })

    expect(result.startsWith('__KB_PHASE_INCOMPLETE__:'), result.slice(0, 60)).toBe(true)
    const claims = JSON.parse(result.replace('__KB_PHASE_INCOMPLETE__:', '')).findings.map((f: { claim: string }) => f.claim)
    expect(new Set(claims.map((c: string) => c.split(' ')[0]))).toEqual(new Set(['phase-1', 'phase-2']))
  })

  it('runs every phase however many nodes the workspace already has (M65)', async () => {
    let phase = 0
    deepResearch.mockImplementation(async () => phaseResult(`phase-${++phase}`))
    const fiftyNotes = Array.from({ length: 50 }, (_, i) => ({ id: `n${i}`, title: `Note ${i}` }))

    const result = await build({ store: { filteredNodes: fiftyNotes, filteredEdges: [] }, log: () => {} }, { target_nodes: 50 })

    expect(phase).toBe(5)
    const payload = JSON.parse(result.replace('__KB_BUILD_COMPLETE__:', ''))
    // What the run found and was asked for, not what the workspace holds
    expect(payload).toMatchObject({ targetNodes: 50, findingsFound: 75 })
    expect(payload).not.toHaveProperty('totalNodes')
  })

  it('hands the findings to the agent whatever the size of the workspace (M65)', async () => {
    const { useMarkerHandlers } = await import('../canvas/composables/agent/useMarkerHandlers')
    const markers = useMarkerHandlers({ planState: {} as never, nodes: { value: [] } as never, log: () => {} })
    const payload = { topic: 'photosynthesis', targetNodes: 40, findingsFound: 2, findings: [{ claim: 'Light reactions' }, { claim: 'Calvin cycle' }], suggestedFollowUps: [] }

    const reply = await markers.handleMarker('__KB_BUILD_COMPLETE__:' + JSON.stringify(payload))

    expect(reply).toContain('Light reactions')
    expect(reply).toContain('40')
  })
})
