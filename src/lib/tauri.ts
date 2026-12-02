// Tauri API wrapper that gracefully handles browser context

let invokeFunc: ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null = null
let listenFunc: (<T>(event: string, handler: (event: { payload: T }) => void) => Promise<() => void>) | null = null

async function getInvoke() {
  if (invokeFunc) return invokeFunc

  try {
    const { invoke } = await import('@tauri-apps/api/core')
    invokeFunc = invoke
    return invoke
  } catch {
    // Return a mock that throws descriptive errors
    return async (cmd: string) => {
      throw new Error(`Tauri not available: ${cmd}`)
    }
  }
}

async function getListen() {
  if (listenFunc) return listenFunc

  try {
    const { listen } = await import('@tauri-apps/api/event')
    listenFunc = listen
    return listen
  } catch {
    // Return a mock that does nothing
    return async () => () => {}
  }
}

export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const fn = await getInvoke()
  return fn(cmd, args) as Promise<T>
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI__' in window
}

export async function openExternal(url: string): Promise<void> {
  if (isTauri()) {
    try {
      const { open } = await import('@tauri-apps/plugin-shell')
      await open(url)
      return
    } catch {
      // Fallback if plugin fails
    }
  }
  // Fallback for browser or if plugin unavailable
  window.open(url, '_blank')
}

export async function listen<T>(
  event: string,
  handler: (payload: T) => void
): Promise<() => void> {
  const fn = await getListen()
  return fn<T>(event, (e) => handler(e.payload))
}

export async function readTextFile(path: string): Promise<string> {
  // Use Rust backend to read files - avoids Tauri plugin-fs scope restrictions
  return invoke<string>('read_file_content', { path })
}

/**
 * A file's content and the checksum of the same bytes.
 *
 * One read: a checksum taken from a watcher event describes the file at the
 * moment of the event, not the moment of the read
 * (PRODUCT_DESIGN.md > Reading a file and its checksum together).
 */
export async function readTextFileWithChecksum(
  path: string
): Promise<{ content: string; checksum: string }> {
  return invoke<{ content: string; checksum: string }>('read_file_with_checksum', { path })
}

/**
 * Ask the user where to save an exported document, then write it there.
 *
 * The dialog is owned by the backend, so the chosen path never round-trips
 * through the interface - a path the interface names is not a path the user
 * chose (PRODUCT_DESIGN.md > Document export).
 *
 * Resolves to the path written, or null when the user cancelled.
 */
export async function saveExportFile(
  data: Uint8Array,
  suggestedName: string,
  extension: string
): Promise<string | null> {
  return invoke<string | null>('save_export_file', {
    data: Array.from(data),
    suggestedName,
    extension,
  })
}

/** Compile Typst source to PDF bytes in the backend, with its bundled fonts */
export async function compileTypstPdf(source: string): Promise<Uint8Array> {
  return new Uint8Array(await invoke<number[]>('compile_typst_pdf', { source }))
}

export async function extractPdfText(path: string): Promise<string> {
  return invoke<string>('extract_pdf_text', { path })
}

export interface PdfAnnotation {
  annotation_type: string
  content: string
  comment: string | null
  page: number
  color: string | null
  created_at: string | null
  /** Who made the annotation; never its text */
  author: string | null
}

export async function extractPdfAnnotations(path: string): Promise<PdfAnnotation[]> {
  return invoke<PdfAnnotation[]>('extract_pdf_annotations', { path })
}

export async function refreshWorkspace(workspaceId: string | null): Promise<number> {
  return invoke<number>('refresh_workspace', { workspaceId })
}

// File locking for safe concurrent editing
export async function checkFileAvailable(path: string): Promise<boolean> {
  return invoke<boolean>('check_file_available', { path })
}

export async function acquireEditLock(nodeId: string): Promise<void> {
  return invoke<void>('acquire_edit_lock', { nodeId })
}

export async function releaseEditLock(nodeId: string): Promise<void> {
  return invoke<void>('release_edit_lock', { nodeId })
}

// Workspace sync functions
export async function setWorkspaceSync(id: string, syncEnabled: boolean): Promise<void> {
  return invoke<void>('set_workspace_sync', { id, syncEnabled })
}

/**
 * Ask the backend to show its folder dialog. Only a folder chosen there may
 * become a vault (PRODUCT_DESIGN.md > Validating caller-supplied paths).
 * Returns null when the user cancels.
 */
export async function pickFolder(title: string): Promise<string | null> {
  return invoke<string | null>('pick_folder', { title })
}

export async function setWorkspaceVaultPath(id: string, vaultPath: string | null): Promise<void> {
  return invoke<void>('set_workspace_vault_path', { id, vaultPath })
}

export async function getWorkspace(id: string): Promise<{ sync_enabled: boolean; vault_path: string | null } | null> {
  return invoke('get_workspace', { id })
}

export async function createNodeFromFile(filePath: string, workspaceId: string | null): Promise<unknown> {
  return invoke('create_node_from_file', { filePath, workspaceId })
}

export async function syncNodeWikilinks(nodeId: string): Promise<number> {
  return invoke<number>('sync_node_wikilinks', { nodeId })
}

export async function syncAllWikilinks(workspaceId: string | null): Promise<number> {
  return invoke<number>('sync_all_wikilinks', { workspaceId })
}

export async function syncMissingFiles(workspaceId: string, vaultPath: string): Promise<unknown[]> {
  return invoke<unknown[]>('sync_missing_files', { workspaceId, vaultPath })
}

export async function linkNodesToFiles(workspaceId: string, vaultPath: string): Promise<number> {
  return invoke<number>('link_nodes_to_files', { workspaceId, vaultPath })
}

export async function exportNodesToFiles(workspaceId: string): Promise<number> {
  return invoke<number>('export_nodes_to_files', { workspaceId })
}

export interface OkfBackfillReport {
  total_nodes: number
  without_file: number
  already_conformant: number
  would_add: number
  unreadable: number
  would_add_titles: string[]
}

/** Survey what an OKF backfill would change, writing nothing */
export async function surveyOkfBackfill(
  workspaceId: string | null
): Promise<OkfBackfillReport> {
  return invoke<OkfBackfillReport>('survey_okf_backfill', { workspaceId })
}

/** Add OKF frontmatter to files that lack it; returns the number changed */
export async function applyOkfBackfill(workspaceId: string | null): Promise<number> {
  return invoke<number>('apply_okf_backfill', { workspaceId })
}

export async function exportOkfBundle(workspaceId: string | null): Promise<number | null> {
  // The backend owns the folder dialog; null means the user cancelled
  return invoke<number | null>('export_okf_bundle', { workspaceId })
}

// Convert local file path to URL that webview can access

