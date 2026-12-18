/**
 * The steps of an approved plan advance as the agent reports them
 * (PRODUCT_DESIGN.md > Showing agent progress).
 *
 * update_task checked the step index against a second task list that every
 * run empties and that approving a plan never fills, so every report on an
 * approved plan was refused as an invalid index and the panel did not move.
 */
import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { setActivePinia, createPinia } from 'pinia'
import { useAgentTasksStore } from '../stores/agentTasks'
import { useLLMTools, type LLMToolsContext } from '../canvas/composables/agent/useLLMTools'

describe('update_task on an approved plan', () => {
  it('advances the step the panel shows', async () => {
    setActivePinia(createPinia())
    const panel = useAgentTasksStore()
    // What approving a plan does; the runner had emptied the other list
    panel.setTasks([{ description: 'Collect sources' }, { description: 'Link them' }])
    const ctx = { store: {}, tasks: ref([]), agentTasksStore: panel, log: vi.fn() } as unknown as LLMToolsContext

    const result = await useLLMTools(ctx).executeLLMTool('update_task', { task_index: 0, status: 'done' })

    expect(result).not.toMatch(/invalid/i)
    expect(panel.tasks[0].status).toBe('done')
    expect(result).toContain('Collect sources')
  })

  it('refuses a step the plan does not have', async () => {
    setActivePinia(createPinia())
    const panel = useAgentTasksStore()
    panel.setTasks([{ description: 'Only step' }])
    const ctx = { store: {}, tasks: ref([]), agentTasksStore: panel, log: vi.fn() } as unknown as LLMToolsContext

    expect(await useLLMTools(ctx).executeLLMTool('update_task', { task_index: 3, status: 'done' })).toMatch(/invalid task index/i)
  })
})
