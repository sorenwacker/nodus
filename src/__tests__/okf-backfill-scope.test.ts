/**
 * An OKF backfill applies only to the workspace that was surveyed
 * (features.md > Bringing a vault to OKF).
 *
 * The survey report outlived the workspace editor: survey workspace A, close
 * the editor, open it on workspace B, and A's counts were shown with an Apply
 * button that rewrote B's files without B ever being surveyed.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))
vi.mock('../lib/tauri', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/tauri')>()),
  surveyOkfBackfill: (workspaceId: string | null) => invokeMock('survey_okf_backfill', { workspaceId }),
  applyOkfBackfill: (workspaceId: string | null) => invokeMock('apply_okf_backfill', { workspaceId }),
}))

const report = { total_nodes: 3, without_file: 0, already_conformant: 1, would_add: 2, unreadable: 0, would_add_titles: [] }

describe('OKF backfill', () => {
  beforeEach(() => {
    invokeMock.mockReset().mockImplementation(async (command: string) =>
      command === 'survey_okf_backfill' ? report : command === 'apply_okf_backfill' ? 2 : undefined,
    )
  })

  async function backfillFor(workspace: { value: string | null | undefined }) {
    const { useOkfBackfill } = await import('../composables/useOkfBackfill')
    return useOkfBackfill(() => workspace.value, { applied: vi.fn(), failed: vi.fn() })
  }

  it('shows no report and applies nothing for a workspace that was not surveyed', async () => {
    const workspace = ref<string | null | undefined>('wa')
    const backfill = await backfillFor(workspace)
    await backfill.survey()
    expect(backfill.report.value?.would_add).toBe(2)

    workspace.value = 'wb'
    expect(backfill.report.value).toBeNull()
    await backfill.apply()
    expect(invokeMock.mock.calls.map(([c]) => c)).not.toContain('apply_okf_backfill')
  })

  it('applies to the surveyed workspace and clears the report', async () => {
    const workspace = ref<string | null | undefined>(null)
    const backfill = await backfillFor(workspace)
    await backfill.survey()
    await backfill.apply()
    expect(invokeMock).toHaveBeenCalledWith('apply_okf_backfill', { workspaceId: null })
    expect(backfill.report.value).toBeNull()
  })
})
