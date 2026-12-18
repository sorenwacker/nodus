/**
 * What a reply does to the run, whatever shape its tool calls arrive in
 * (PRODUCT_DESIGN.md > One path for a tool call).
 *
 * - Stop takes effect before the next tool call of the same reply: the other
 *   calls of a reply ran after Stop, deletions included.
 * - A recovered call that asks for approval pauses the run, as a native one
 *   does: only AGENT_DONE was handled for calls written into the text, so a
 *   plan-mode model without native calls never paused for approval.
 * - The agent's own answer or question is part of the conversation the next
 *   run sees: only done() answers were, so the user's answer to a question
 *   reached the model without the question.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import type { ToolDefinition } from '../llm/types'

const chat = vi.fn()

vi.mock('../llm/queue', () => ({
  llmQueue: {
    chat: (...args: unknown[]) => chat(...args),
    cancelCurrent: vi.fn(),
    generate: vi.fn(async () => ''),
  },
}))

vi.mock('../lib/storage', () => ({
  llmStorage: { getAgentPrompt: (fallback: string) => fallback },
  agentMemoryStorage: { getAgentMemory: () => ({ session: null, stack: [], facts: [] }) },
}))

function toolNamed(name: string): ToolDefinition {
  return {
    type: 'function',
    function: { name, description: name, parameters: { type: 'object', properties: {} } },
  } as unknown as ToolDefinition
}

function makeContext(executeAgentTool: (name: string, args: Record<string, unknown>) => Promise<string>) {
  return {
    filteredNodes: () => [],
    filteredEdges: () => [],
    cleanupOrphanEdges: () => {},
    workspaceId: () => 'workspace-1',
    selectedNodeIds: () => [],
    model: ref('test-model'),
    contextLength: ref(8192),
    getProviderId: () => 'test-provider',
    isRunning: ref(false),
    log: ref<string[]>([]),
    tasks: ref([]),
    conversationHistory: ref([]),
    transcript: ref([]),
    agentTools: ['create_node', 'think', 'delete_node', 'request_approval'].map(toolNamed),
    executeAgentTool,
  }
}

async function settle() {
  for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 0))
}

describe('what a reply does to the run', () => {
  beforeEach(() => {
    chat.mockReset()
    chat.mockImplementation(() => new Promise(() => {}))
  })

  it('runs no further tool call of a reply once the user stopped the run (M18)', async () => {
    const { useAgentRunner } = await import('../canvas/composables/agent/useAgentRunner')
    const deleted: unknown[] = []
    // eslint-disable-next-line prefer-const
    let runner: ReturnType<typeof useAgentRunner>
    const ctx = makeContext(async (_name, args) => {
      deleted.push(args.id)
      runner.stop() // the user clicks Stop while the first deletion runs
      return 'Deleted'
    })
    runner = useAgentRunner(ctx as never)
    const call = (id: string) => ({ id: `call-${id}`, function: { name: 'delete_node', arguments: JSON.stringify({ id }) } })
    chat.mockReturnValueOnce(Promise.resolve({
      message: { role: 'assistant', content: '', tool_calls: ['a', 'b', 'c'].map(call) },
    }))

    const result = await runner.run('delete these', 'execute')

    expect(deleted).toEqual(['a'])
    expect(result.status).toBe('stopped')
  })

  it('pauses for approval when the request arrives in the reply text (M19)', async () => {
    const { useAgentRunner } = await import('../canvas/composables/agent/useAgentRunner')
    const planData = { title: 'Plan', steps: [{ description: 'Step one' }] }
    const ctx = makeContext(async () => '__REQUEST_APPROVAL__:' + JSON.stringify({ planData }))
    const runner = useAgentRunner(ctx as never)
    chat.mockReturnValueOnce(Promise.resolve({
      message: { role: 'assistant', content: '```json\n' + JSON.stringify({ name: 'request_approval', arguments: {} }) + '\n```' },
    }))

    const result = await runner.run('plan this')

    expect(result).toMatchObject({ status: 'paused', pauseReason: 'approval_requested', planData })
    expect(runner.isPaused.value).toBe(true)
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('keeps a question the agent asked in the conversation (M20)', async () => {
    const { useAgentRunner } = await import('../canvas/composables/agent/useAgentRunner')
    const ctx = makeContext(async () => '')
    const runner = useAgentRunner(ctx as never)
    chat.mockReturnValueOnce(Promise.resolve({
      message: { role: 'assistant', content: 'Which nodes should I connect?' },
    }))

    await runner.run('connect them')

    expect(ctx.conversationHistory.value.at(-1)).toEqual({ role: 'assistant', content: 'Which nodes should I connect?' })
  })

  it('keeps a prose answer in the conversation when the run ends on it (M20)', async () => {
    const { useAgentRunner } = await import('../canvas/composables/agent/useAgentRunner')
    const ctx = makeContext(async () => '')
    const runner = useAgentRunner(ctx as never)
    const prose = (content: string) => Promise.resolve({ message: { role: 'assistant', content } })
    chat.mockReturnValueOnce(prose('The graph has three clusters about soil.'))
    chat.mockReturnValueOnce(prose('There is nothing more to change here.'))

    await runner.run('what is here')
    await settle()

    expect(ctx.conversationHistory.value.filter((m: { role: string }) => m.role === 'assistant')).toEqual([
      { role: 'assistant', content: 'The graph has three clusters about soil.' },
      { role: 'assistant', content: 'There is nothing more to change here.' },
    ])
  })
})
