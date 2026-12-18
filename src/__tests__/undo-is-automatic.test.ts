/**
 * Undo is recorded by the store, not by whoever remembered to ask.
 *
 * Recording used to be opt-in at each call site. Writers kept forgetting - the
 * batch tools, the inline date editor, the agent's own writes - and every
 * omission was found only when a user pressed undo and nothing happened. That
 * is an architectural flaw, not a series of bugs
 * (PRODUCT_DESIGN.md > Recording an undo step).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  setUndoSink,
  recordContentBefore,
  asOneUndoStep,
  type UndoGroup,
} from '../stores/nodes/undoRecorder'

const invoke = vi.fn()
vi.mock('../lib/tauri', () => ({ invoke: (...a: unknown[]) => invoke(...a), isTauri: () => true }))
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...a: unknown[]) => invoke(...a) }))

describe('the undo recorder', () => {
  let pushContentsUndo: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setActivePinia(createPinia())
    pushContentsUndo = vi.fn()
    setUndoSink({ pushContentsUndo: pushContentsUndo as never })
    invoke.mockReset()
    invoke.mockResolvedValue(null)
  })

  it('records a single write as one step', () => {
    recordContentBefore({ nodeId: 'a', content: 'before', title: 'Alpha' })

    expect(pushContentsUndo).toHaveBeenCalledWith([
      { nodeId: 'a', content: 'before', title: 'Alpha' },
    ])
  })

  it('records a group of writes as one step', async () => {
    await asOneUndoStep(async group => {
      recordContentBefore({ nodeId: 'a', content: 'a0', title: 'A' }, group)
      recordContentBefore({ nodeId: 'b', content: 'b0', title: 'B' }, group)
      recordContentBefore({ nodeId: 'c', content: 'c0', title: 'C' }, group)
    })

    expect(pushContentsUndo).toHaveBeenCalledOnce()
    expect(pushContentsUndo.mock.calls[0][0]).toHaveLength(3)
  })

  it('keeps a node original state when it is written twice in one group', async () => {
    // Undo must return to where the group started, not to an intermediate value
    await asOneUndoStep(async group => {
      recordContentBefore({ nodeId: 'a', content: 'original', title: 'A' }, group)
      recordContentBefore({ nodeId: 'a', content: 'intermediate', title: 'A' }, group)
    })

    expect(pushContentsUndo.mock.calls[0][0]).toEqual([
      { nodeId: 'a', content: 'original', title: 'A' },
    ])
  })

  it('joins a group run within another to the outer one', async () => {
    await asOneUndoStep(async outer => {
      recordContentBefore({ nodeId: 'a', content: 'a0', title: 'A' }, outer)
      await asOneUndoStep(async inner => {
        recordContentBefore({ nodeId: 'b', content: 'b0', title: 'B' }, inner)
      }, outer)
    })

    expect(pushContentsUndo).toHaveBeenCalledOnce()
    expect(pushContentsUndo.mock.calls[0][0]).toHaveLength(2)
  })

  // A group can wait for seconds on a model. The user typing in another card
  // meanwhile made a step of its own, and undoing the group reverted it (M84)
  it('keeps a write made while a group waits out of that group', async () => {
    let release!: () => void
    const agent = asOneUndoStep(async group => {
      recordContentBefore({ nodeId: 'a', content: 'a0', title: 'A' }, group)
      await new Promise<void>(resolve => { release = resolve })
      recordContentBefore({ nodeId: 'b', content: 'b0', title: 'B' }, group)
    })

    recordContentBefore({ nodeId: 'typed', content: 'draft', title: 'T' })
    expect(pushContentsUndo).toHaveBeenCalledWith([{ nodeId: 'typed', content: 'draft', title: 'T' }])

    release()
    await agent
    expect(pushContentsUndo).toHaveBeenLastCalledWith([
      { nodeId: 'a', content: 'a0', title: 'A' },
      { nodeId: 'b', content: 'b0', title: 'B' },
    ])
  })

  it('records nothing for a group that wrote nothing', async () => {
    await asOneUndoStep(async () => {})

    expect(pushContentsUndo).not.toHaveBeenCalled()
  })
})

describe('the store records without being asked', () => {
  let pushContentsUndo: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setActivePinia(createPinia())
    pushContentsUndo = vi.fn()
    setUndoSink({ pushContentsUndo: pushContentsUndo as never })
    invoke.mockReset()
    invoke.mockResolvedValue(null)
  })

  it('records the previous content when a node is written', async () => {
    const { useNodesStore } = await import('../stores/nodes')
    const store = useNodesStore()
    store.nodes.push({
      id: 'a',
      title: 'Alpha',
      markdown_content: 'before',
      node_type: 'note',
      canvas_x: 0,
      canvas_y: 0,
      created_at: 0,
      updated_at: 0,
    } as never)

    await store.updateNodeContent('a', 'after')

    expect(pushContentsUndo).toHaveBeenCalledWith([
      { nodeId: 'a', content: 'before', title: 'Alpha' },
    ])
  })

  it('does not record while undo itself is replaying', async () => {
    // Replaying a step must not push a new step, or undo could never finish
    const { useNodesStore } = await import('../stores/nodes')
    const store = useNodesStore()
    store.nodes.push({
      id: 'a',
      title: 'Alpha',
      markdown_content: 'before',
      node_type: 'note',
      canvas_x: 0,
      canvas_y: 0,
      created_at: 0,
      updated_at: 0,
    } as never)

    await store.updateNodeContent('a', 'after', { skipUndo: true })

    expect(pushContentsUndo).not.toHaveBeenCalled()
  })
})

describe('the recorder is connected', () => {
  // An unconnected recorder makes every content change unundoable, silently.
  // The connection lives inside provideUndoHandlers so that wiring the handlers
  // and wiring the recorder cannot be done by halves.
  it('is connected by the same call that provides the handlers', async () => {
    setUndoSink(null)

    const { provideUndoHandlers } = await import('../composables/provideUndoHandlers')
    const pushContentsUndo = vi.fn()
    provideUndoHandlers(() => {}, { pushContentsUndo })

    recordContentBefore({ nodeId: 'a', content: 'before', title: 'Alpha' })

    expect(pushContentsUndo).toHaveBeenCalledOnce()
  })

  it('records nothing rather than crashing when there is no stack', () => {
    setUndoSink(null)

    expect(() =>
      recordContentBefore({ nodeId: 'a', content: 'before', title: 'Alpha' })
    ).not.toThrow()
  })
})

describe('an agent tool call is one undo step', () => {
  // A tool author does nothing to make their tool undoable: the group is made
  // where the agent calls a tool, and handed to every path the call takes -
  // the registry and handler tools, the marker actions that write after the
  // tool returns, and the model-driven tools (PRODUCT_DESIGN.md > Recording
  // an undo step). Writes made without it are steps of their own.
  let pushContentsUndo: ReturnType<typeof vi.fn>
  beforeEach(() => {
    pushContentsUndo = vi.fn()
    setUndoSink({ pushContentsUndo: pushContentsUndo as never })
  })

  it('records every write of one call, marker actions included, as one step', async () => {
    const { agentToolDispatch } = await import('../canvas/composables/agent/agentToolDispatch')
    const run = agentToolDispatch({
      // A registry tool rewriting two nodes, then a marker action rewriting a third
      buildContext: undoGroup => ({ undoGroup }) as never,
      executeTool: async (_name, _args, ctx) => {
        const { undoGroup } = ctx as unknown as { undoGroup: UndoGroup }
        recordContentBefore({ nodeId: 'a', content: 'a0', title: 'A' }, undoGroup)
        recordContentBefore({ nodeId: 'b', content: 'b0', title: 'B' }, undoGroup)
        return '__MARKER__'
      },
      handleMarker: async (_result, undoGroup) => {
        recordContentBefore({ nodeId: 'c', content: 'c0', title: 'C' }, undoGroup)
        return 'done'
      },
      executeLLMTool: async () => null,
    })

    expect(await run('for_each_node', {})).toBe('done')
    expect(pushContentsUndo).toHaveBeenCalledOnce()
    expect(pushContentsUndo.mock.calls[0][0].map((e: { nodeId: string }) => e.nodeId)).toEqual(['a', 'b', 'c'])
  })

  it('is how the canvas runs an agent tool', () => {
    const canvas = readFileSync(resolve(__dirname, '../canvas/GraphCanvas.vue'), 'utf-8')
    expect(canvas).toMatch(/const executeAgentTool = agentToolDispatch\(/)
  })

  it('binds the tool context writes to the group', async () => {
    const { buildAgentToolContext } = await import('../canvas/composables/agent/agentToolContext')
    const store = { updateNodeContent: vi.fn(), updateNodeTitle: vi.fn(), deleteEdge: vi.fn() }
    let group!: Parameters<Parameters<typeof asOneUndoStep>[0]>[0]
    await asOneUndoStep(async g => { group = g })
    const ctx = buildAgentToolContext({ store, undoGroup: group, getOllamaModel: () => '', getOllamaContextLength: () => 0, getRunSelection: () => null, getEditingNodeId: () => null } as never)

    await ctx.store.updateNodeContent('a', 'new')
    await ctx.store.updateNodeTitle('a', 'Title')
    await ctx.store.deleteEdge('e1')

    expect(store.updateNodeContent).toHaveBeenCalledWith('a', 'new', { undoGroup: group })
    expect(store.updateNodeTitle).toHaveBeenCalledWith('a', 'Title', { undoGroup: group })
    expect(store.deleteEdge).toHaveBeenCalledWith('e1', { undoGroup: group })
  })

  it('binds the marker actions\' writes to the group (M23)', async () => {
    const { useMarkerHandlers } = await import('../canvas/composables/agent/useMarkerHandlers')
    const store = { updateNodeContent: vi.fn(async () => {}), getNode: () => undefined }
    const markers = useMarkerHandlers({ planState: {} as never, nodes: { value: [] } as never, log: () => {}, store })
    let group!: Parameters<Parameters<typeof asOneUndoStep>[0]>[0]
    await asOneUndoStep(async g => { group = g })

    await markers.handleMarker('__SELECTION_UPDATE_CONTENT__:' + JSON.stringify({ nodeIds: ['a', 'b'], content: 'x' }), group)

    expect(store.updateNodeContent.mock.calls).toEqual([
      ['a', 'x', { undoGroup: group }],
      ['b', 'x', { undoGroup: group }],
    ])
  })
})
