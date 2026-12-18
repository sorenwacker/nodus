/**
 * The agent's prompt names the nodes its tools act on: the selection captured
 * when the run started (PRODUCT_DESIGN.md > What the agent acts on).
 *
 * When the user approved a plan, the prompt for the execution was rebuilt
 * from the live selection. A node clicked while the approval dialog was open
 * was listed as selected, while the selection tools wrote to the captured
 * nodes.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { agentRunScope } from '../canvas/composables/agent/agentRunScope'

const nodes = ['a', 'b', 'c'].map(id => ({ id }))

describe('the nodes the agent prompt names', () => {
  it('are the run capture while a run is in progress, not the selection the user has now', () => {
    const scope = agentRunScope({ getNodes: () => nodes, getLiveSelection: () => ['b'], getRunSelection: () => ['a'] })

    expect(scope.selectedNodeIds()).toEqual(['a'])
    expect(scope.filteredNodes()).toEqual([{ id: 'a' }])
  })

  it('are the live selection between runs, or every node when nothing is selected', () => {
    const selected = agentRunScope({ getNodes: () => nodes, getLiveSelection: () => ['b'], getRunSelection: () => null })
    const none = agentRunScope({ getNodes: () => nodes, getLiveSelection: () => [], getRunSelection: () => null })

    expect(selected.filteredNodes()).toEqual([{ id: 'b' }])
    expect(none.filteredNodes()).toEqual(nodes)
  })

  it('is how the canvas scopes the agent context', () => {
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')
    expect(canvas).toMatch(/agentRunScope\(\{[\s\S]*?getRunSelection: \(\) => runSelection\.value/)
    expect(canvas).not.toMatch(/selectedNodeIds: \(\) => \[\.\.\.store\.selectedNodeIds\]/)
  })
})
