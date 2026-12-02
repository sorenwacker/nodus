/**
 * Update checking.
 *
 * Asks once per launch whether a newer release exists and reports it, with a
 * link to its release page. Nothing is downloaded or installed: installing in
 * place needs updater signing, which does not exist yet. Being unreachable is
 * silence rather than an error, because a local-first application is expected
 * to run offline.
 *
 * See PRODUCT_DESIGN.md > Updates.
 */
import { ref } from 'vue'
import { invoke, openExternal } from '../lib/tauri'

const STORAGE_KEY = 'nodus-update-check-enabled'

export interface AvailableUpdate {
  version: string
  currentVersion: string
  /** The release page, checked by the backend to belong to this repository */
  url: string
}

interface NewerRelease {
  version: string
  current_version: string
  url: string
}

export function useUpdateCheck() {
  const enabled = ref(localStorage.getItem(STORAGE_KEY) !== 'false')
  const available = ref<AvailableUpdate | null>(null)
  const checking = ref(false)

  function setEnabled(value: boolean) {
    enabled.value = value
    localStorage.setItem(STORAGE_KEY, String(value))
  }

  /**
   * Ask whether a newer release exists. Never throws: a machine without a
   * network is the normal case, and an update check is not worth interrupting
   * anyone's work over.
   */
  async function checkForUpdate(): Promise<void> {
    if (!enabled.value || checking.value) return
    checking.value = true
    try {
      const newer = await invoke<NewerRelease | null>('check_for_newer_release')
      available.value = newer
        ? { version: newer.version, currentVersion: newer.current_version, url: newer.url }
        : null
    } catch {
      // Offline, rate-limited, or running outside the desktop shell
      available.value = null
    } finally {
      checking.value = false
    }
  }

  /** Open the release page in the browser. Only ever called from the user's click. */
  async function openDownloadPage(): Promise<void> {
    if (available.value) await openExternal(available.value.url)
  }

  /** Stop offering this version for the rest of the session */
  function dismiss(): void {
    available.value = null
  }

  return {
    enabled,
    available,
    checking,
    setEnabled,
    checkForUpdate,
    openDownloadPage,
    dismiss,
  }
}
