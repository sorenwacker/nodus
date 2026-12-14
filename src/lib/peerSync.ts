/**
 * Sync with another computer over SSH, as Settings > Integrations > Sync sets
 * it up (docs/content/features.md > Sync between computers;
 * PRODUCT_DESIGN.md > Sync between computers over SSH).
 *
 * The host is stored here, in the settings, and read by nothing but this
 * module, so no MCP or agent tool can direct a sync elsewhere.
 */
import { invoke } from '@tauri-apps/api/core'

const HOST_KEY = 'nodus-sync-host'
const COMMAND_KEY = 'nodus-sync-command'
const LAST_KEY = 'nodus-sync-last'

/** What the backend reports for a completed sync. */
interface SyncReport {
  sent: number
  received: number
  peer_version: string
}

/** The last sync, as the settings show it. */
export interface SyncStatus {
  /** Unix time in milliseconds. */
  at: number
  sent?: number
  received?: number
  peerVersion?: string
  error?: string
}

export interface SyncSettings {
  /** The SSH host of the other computer, as typed after `ssh`. */
  host: string
  /** The command that starts Nodus there; empty for `nodus` on its PATH. */
  command: string
}

export function readSyncSettings(): SyncSettings {
  return {
    host: localStorage.getItem(HOST_KEY) ?? '',
    command: localStorage.getItem(COMMAND_KEY) ?? '',
  }
}

export function writeSyncSettings(host: string, command: string): void {
  localStorage.setItem(HOST_KEY, host.trim())
  localStorage.setItem(COMMAND_KEY, command.trim())
}

export function readLastSync(): SyncStatus | null {
  try {
    const stored = localStorage.getItem(LAST_KEY)
    return stored ? (JSON.parse(stored) as SyncStatus) : null
  } catch {
    return null
  }
}

/**
 * Sync with the computer set in the settings, and reload the graph when the
 * sync brought changes.
 *
 * Args:
 *   reload: Reloads workspaces, nodes, edges and storylines from the database.
 *
 * Returns:
 *   The result, also stored for the settings; null when no computer is set.
 */
export async function syncNow(reload: () => Promise<unknown> | unknown): Promise<SyncStatus | null> {
  const { host, command } = readSyncSettings()
  if (!host) return null
  let status: SyncStatus
  try {
    const report = await invoke<SyncReport>('sync_now', { host, command: command || null })
    status = { at: Date.now(), sent: report.sent, received: report.received, peerVersion: report.peer_version }
    if (report.received > 0) await reload()
  } catch (e) {
    status = { at: Date.now(), error: e instanceof Error ? e.message : String(e) }
  }
  localStorage.setItem(LAST_KEY, JSON.stringify(status))
  return status
}

/** The sync when Nodus starts, if another computer is set. */
export async function syncAtStartup(reload: () => Promise<unknown> | unknown): Promise<void> {
  await syncNow(reload)
}
