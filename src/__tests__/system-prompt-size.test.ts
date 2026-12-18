/**
 * The canvas state in the agent's system prompt is bounded however large the
 * graph (PRODUCT_DESIGN.md > Agent architecture).
 *
 * The node and edge lists were capped, but the list of nodes without edges
 * named every one: after importing two thousand unlinked notes the prompt
 * carried two thousand titles and the run ended on a context-length error.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('../lib/storage', () => ({
  llmStorage: { getAgentPrompt: (fallback: string) => fallback },
  agentMemoryStorage: { getAgentMemory: () => ({ session: null, stack: [], facts: [] }) },
}))

import { buildSystemPrompt } from '../canvas/composables/agent/systemPrompt'

const unlinked = (count: number) => Array.from({ length: count }, (_, i) => ({
  id: `n${i}`, title: `Unlinked note number ${i}`, canvas_x: 0, canvas_y: 0, markdown_content: null,
}))

describe('the disconnected nodes in the system prompt', () => {
  it('are named up to a limit, with the total', () => {
    const prompt = buildSystemPrompt(unlinked(2000), [], 'w', 'execute').content

    expect(prompt).toContain('DISCONNECTED NODES (2000)')
    expect(prompt).toContain('Unlinked note number 19"')
    expect(prompt).not.toContain('Unlinked note number 20"')
    expect(prompt).toContain('... (2000 total)')
  })

  it('are all named when they are few', () => {
    const prompt = buildSystemPrompt(unlinked(5), [], 'w', 'execute').content

    expect(prompt).toContain('Unlinked note number 4"')
    expect(prompt).not.toMatch(/DISCONNECTED NODES[^\n]*total\)/)
  })
})
