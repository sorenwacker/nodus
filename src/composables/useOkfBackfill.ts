import { computed, ref } from 'vue'
import { surveyOkfBackfill, applyOkfBackfill, type OkfBackfillReport } from '../lib/tauri'

/**
 * Survey and apply of an OKF frontmatter backfill for the workspace in the
 * editor (features.md > Bringing a vault to OKF).
 *
 * A backfill rewrites files, so it is surveyed before it is applied. The
 * report is kept with the workspace it describes and is shown and applied for
 * that workspace only: a report surveyed for one workspace never offers to
 * rewrite another's files.
 *
 * @param workspaceId The workspace in the editor; null is the default
 *   workspace, undefined means no workspace is being edited.
 */
export function useOkfBackfill(
  workspaceId: () => string | null | undefined,
  notify: { applied: (count: number) => void; failed: (error: unknown) => void },
) {
  const surveyed = ref<{ workspaceId: string | null; report: OkfBackfillReport } | null>(null)
  const applying = ref(false)
  const report = computed(() =>
    surveyed.value && surveyed.value.workspaceId === workspaceId() ? surveyed.value.report : null,
  )

  async function survey() {
    const id = workspaceId()
    if (id === undefined) return
    try {
      surveyed.value = { workspaceId: id, report: await surveyOkfBackfill(id) }
    } catch (e) {
      notify.failed(e)
    }
  }

  async function apply() {
    const id = workspaceId()
    if (id === undefined || !report.value) return
    applying.value = true
    try {
      notify.applied(await applyOkfBackfill(id))
      surveyed.value = null
    } catch (e) {
      notify.failed(e)
    } finally {
      applying.value = false
    }
  }

  return { report, applying, survey, apply }
}
