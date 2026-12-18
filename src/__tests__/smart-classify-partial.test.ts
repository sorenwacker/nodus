/**
 * smart_move and smart_connect act only on the nodes the model classified,
 * and not at all once the run is stopped (features.md > Agent tools).
 *
 * A node the classification did not cover was put in a group named "other"
 * and treated like any other group: smart_connect chained every such node
 * into one line of edges, which is what an empty groups argument or a stop
 * during classification produced for the whole graph. smart_move moved every
 * node after a stop.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'

const classify = vi.hoisted(() => vi.fn())
vi.mock('../llm/batchClassifier', () => ({
  batchClassifyForMove: classify,
  batchClassifyForConnect: classify,
}))

import { useLLMTools, type LLMToolsContext } from '../canvas/composables/agent/useLLMTools'

function context(running = true) {
  const nodes = ['a', 'b', 'c', 'd'].map(id => ({ id, title: id, markdown_content: '', canvas_x: 0, canvas_y: 0 }))
  const isRunning = ref(running)
  const store = {
    getFilteredNodes: () => nodes,
    getFilteredEdges: () => [],
    updateNodePosition: vi.fn(async () => {}),
    createEdge: vi.fn(async (data: { source_node_id: string; target_node_id: string }) => data),
  }
  const ctx = { llmQueue: {}, callOllama: vi.fn(), store, log: vi.fn(), isRunning } as unknown as LLMToolsContext
  return { tools: useLLMTools(ctx), store, isRunning }
}

describe('smart_connect', () => {
  beforeEach(() => classify.mockReset())

  it('connects only the nodes the model classified', async () => {
    const { tools, store } = context()
    classify.mockResolvedValue(new Map([['a', 'soil'], ['b', 'soil']]))

    await tools.executeLLMTool('smart_connect', { groups: 'soil, water' })

    expect(store.createEdge.mock.calls).toEqual([[{ source_node_id: 'a', target_node_id: 'b' }]])
  })

  it('creates no edge when the run was stopped during classification', async () => {
    const { tools, store, isRunning } = context()
    classify.mockImplementation(async () => {
      isRunning.value = false
      return new Map([['a', 'soil'], ['b', 'soil']])
    })

    const result = await tools.executeLLMTool('smart_connect', { groups: 'soil' })

    expect(store.createEdge).not.toHaveBeenCalled()
    expect(result).toMatch(/stopped/i)
  })
})

describe('smart_move', () => {
  beforeEach(() => classify.mockReset())

  it('moves only the nodes the model classified', async () => {
    const { tools, store } = context()
    classify.mockResolvedValue(new Map([['a', 'left'], ['c', 'right']]))

    await tools.executeLLMTool('smart_move', { instruction: 'split' })

    expect(store.updateNodePosition.mock.calls.map(c => (c as unknown[])[0])).toEqual(['a', 'c'])
  })

  it('moves nothing when the run was stopped during classification', async () => {
    const { tools, store, isRunning } = context()
    classify.mockImplementation(async () => {
      isRunning.value = false
      return new Map([['a', 'left']])
    })

    const result = await tools.executeLLMTool('smart_move', { instruction: 'split' })

    expect(store.updateNodePosition).not.toHaveBeenCalled()
    expect(result).toMatch(/stopped/i)
  })
})
