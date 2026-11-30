import { describe, it, expect } from 'vitest'
import { AGENT_MODES, DEFAULT_AGENT_MODE, getAgentMode } from '../llm/agentModes'

// Tools that change the graph. Plan mode must offer none of them: the user
// approves the plan before anything is written.
const WRITING_TOOLS = [
  'create_node',
  'create_nodes_batch',
  'create_edge',
  'create_edges_batch',
  'update_node',
  'batch_update',
  'delete_node',
  'delete_edges',
  'delete_matching',
  'for_each_node',
  'auto_layout',
  'smart_move',
  'smart_layout',
  'smart_connect',
  'smart_color',
  'color_matching',
  'reset_edge_colors',
]

describe('agent modes', () => {
  it('are plan and execute only, since a run always starts in plan', () => {
    // An explore mode existed that no code path could start (AGENT_ARCHITECTURE.md > Modes)
    expect([...AGENT_MODES]).toEqual(['plan', 'execute'])
    expect(DEFAULT_AGENT_MODE).toBe('plan')
  })

  it('offer no writing tool before the plan is approved', () => {
    const offered = getAgentMode('plan').toolWhitelist.filter(name => WRITING_TOOLS.includes(name))
    expect(offered).toEqual([])
  })
})
