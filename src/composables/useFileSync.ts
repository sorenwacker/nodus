/**
 * File sync composable
 * Manages vault file watching and synchronization
 */
import { fileNameFromPath } from '../lib/pdfGraph'
import { ref } from 'vue'
import {
  invoke,
  listen,
  readTextFileWithChecksum,
  createNodeFromFile,
  syncNodeWikilinks,
  getWorkspace,
} from '../lib/tauri'
import { storeLogger } from '../lib/logger'
import { notifications$ } from './useNotifications'
import { extractFrontmatterTitle, extractFrontmatterTags } from '../lib/extraction'
import type { Node, FileChangeEvent } from '../types'

export interface FileSyncDeps {
  getNodes: () => Node[]
  updateNodeInPlace: (id: string, updates: Partial<Node>) => void
  addNode: (node: Node) => void
  removeNode: (id: string) => void
  getCurrentWorkspaceId: () => string | null
  reloadEdges?: () => Promise<void>
  // Frontmatter sync (optional)
  updateNodeTitle?: (id: string, title: string) => Promise<void>
  updateNodeTags?: (id: string, tags: string[]) => Promise<void>
  /**
   * The node an editor is currently open on, if any.
   *
   * Handed in rather than discovered: the watcher cannot reach into the canvas
   * to ask, and the editor cannot know a file changed
   * (PRODUCT_DESIGN.md > Reconciling a file with the node open in the editor).
   */
  getEditingNodeId?: () => string | null
}

// Extract filename from path
function getFilename(filePath: string): string {
  return fileNameFromPath(filePath)
}

// Extract relative folder path from file path and vault path


// Pending deletion for move detection
interface PendingDeletion {
  filePath: string
  filename: string
  nodeId: string
  timeoutId: ReturnType<typeof setTimeout>
}

export function useFileSync(deps: FileSyncDeps) {
  let watcherUnlisten: (() => void) | null = null
  const isWatching = ref(false)

  // Buffer for detecting file moves (delete + create with same filename)
  const pendingDeletions = new Map<string, PendingDeletion>()
  const MOVE_DETECTION_DELAY = 500 // ms to wait for matching create event

  // One edge reload per burst of changes: a reload re-routes and redraws every
  // edge, and a tool rewriting 150 notes reloaded 150 times
  // (PRODUCT_DESIGN.md > File Watcher Logic)
  const EDGE_RELOAD_DELAY = 300
  let edgeReloadTimer: ReturnType<typeof setTimeout> | null = null

  function scheduleEdgeReload(): void {
    if (!deps.reloadEdges) return
    if (edgeReloadTimer) clearTimeout(edgeReloadTimer)
    edgeReloadTimer = setTimeout(() => {
      edgeReloadTimer = null
      void deps.reloadEdges?.().catch(e => storeLogger.error('[FileSync] Failed to reload edges:', e))
    }, EDGE_RELOAD_DELAY)
  }

  async function watchVault(path: string): Promise<void> {
    await stopWatching()
    storeLogger.info(`[FileSync] Starting vault watcher for: ${path}`)
    // Note: listen() wrapper already extracts payload, so event IS the FileChangeEvent
    watcherUnlisten = await listen<FileChangeEvent>('vault-file-changed', (event) => {
      storeLogger.info(`[FileSync] File change detected: ${event.change_type} - ${event.path}`)
      // A failure inside the handler is reported, not left to escape as an
      // unhandled rejection
      void handleFileChange(event).catch(e =>
        storeLogger.error('[FileSync] Failed to handle a file change:', e)
      )
    })
    await invoke('watch_vault', { path })
    isWatching.value = true
    storeLogger.info(`[FileSync] Vault watcher started successfully`)
  }

  async function stopWatching(): Promise<void> {
    if (watcherUnlisten) {
      watcherUnlisten()
      watcherUnlisten = null
    }
    // A deletion waiting to see whether it was a move belongs to the vault
    // being closed: firing it afterwards would remove a node from a vault
    // nobody is watching (PRODUCT_DESIGN.md > File Watcher Logic)
    for (const pending of pendingDeletions.values()) {
      clearTimeout(pending.timeoutId)
    }
    pendingDeletions.clear()
    if (edgeReloadTimer) {
      clearTimeout(edgeReloadTimer)
      edgeReloadTimer = null
    }
    try {
      await invoke('stop_watching')
    } catch {
      // Ignore errors if not watching
    }
    isWatching.value = false
  }

  async function isSyncEnabled(): Promise<boolean> {
    const workspaceId = deps.getCurrentWorkspaceId()
    if (!workspaceId) return false
    try {
      const workspace = await getWorkspace(workspaceId)
      return workspace?.sync_enabled ?? false
    } catch {
      return false
    }
  }

  async function handleFileChange(event: FileChangeEvent) {
    const filePath = event.path
    const nodes = deps.getNodes()

    switch (event.change_type) {
      case 'Created': {
        const filename = getFilename(filePath)

        // Check if this is a move (matching pending deletion by filename)
        const pendingDeletion = pendingDeletions.get(filename)
        if (pendingDeletion) {
          // A file moved outside the app: cancel the deletion and update the path
          clearTimeout(pendingDeletion.timeoutId)
          pendingDeletions.delete(filename)

          deps.updateNodeInPlace(pendingDeletion.nodeId, {
            file_path: filePath,
            updated_at: Date.now(),
          })
          // Update file_path in database. A refusal is reported: the node
          // would otherwise keep a path that no longer exists
          try {
            await invoke('update_node_file_path', { id: pendingDeletion.nodeId, filePath })
            storeLogger.info(`File moved: ${pendingDeletion.filePath} -> ${filePath}`)
          } catch (e) {
            storeLogger.error('[FileSync] Failed to record a moved file:', e)
            notifications$.error(
              'Could not follow a moved file',
              `${getFilename(filePath)}: ${String(e)}`
            )
          }

          break
        }

        // Not a move - create new node if sync is enabled
        const syncEnabled = await isSyncEnabled()
        if (syncEnabled) {
          const workspaceId = deps.getCurrentWorkspaceId()
          try {
            const node = (await createNodeFromFile(filePath, workspaceId)) as Node
            deps.addNode(node)
            storeLogger.info(`Created node from new file: ${filePath}`)

          } catch (e) {
            storeLogger.error('Failed to create node from file:', e)
          }
        }
        break
      }
      case 'Modified': {
        storeLogger.info(`[FileSync] Processing modified file: ${filePath}`)
        const node = nodes.find((n) => n.file_path === filePath)
        if (!node) {
          storeLogger.info(`[FileSync] No matching node found for file: ${filePath}`)
          break
        }
        storeLogger.info(`[FileSync] Found node: ${node.title} (${node.id})`)
        storeLogger.info(`[FileSync] Checksums - old: ${node.checksum}, new: ${event.new_checksum}`)
        // The editor's copy is what the user is looking at and typing into.
        // The node keeps its checksum, so the difference is not forgotten: the
        // next write settles it, normally the user's own save carrying the
        // editor's text to the file
        // (PRODUCT_DESIGN.md > Reconciling a file with the node open in the editor)
        if (deps.getEditingNodeId?.() === node.id) {
          storeLogger.info(`[FileSync] Skipping external change: node is being edited`)
          notifications$.info(
            'External change not applied',
            `"${node.title}" is open for editing. Your version is kept.`
          )
          break
        }
        if (node && event.new_checksum && node.checksum !== event.new_checksum) {
          try {
            // Content and checksum from one read: the event's checksum
            // describes the file at the moment of the event, and a write
            // landing between the two would store a checksum for content the
            // node does not hold
            // (PRODUCT_DESIGN.md > Reading a file and its checksum together)
            const { content, checksum } = await readTextFileWithChecksum(filePath)
            storeLogger.info(`[FileSync] Read new content (${content.length} chars)`)

            // Extract frontmatter metadata (title, tags)
            const fmTitle = extractFrontmatterTitle(content)
            const fmTags = extractFrontmatterTags(content)

            const updates: Partial<Node> = {
              markdown_content: content,
              checksum,
              updated_at: Date.now(),
            }

            // Update title from frontmatter if present
            if (fmTitle && fmTitle !== node.title) {
              updates.title = fmTitle
              storeLogger.info(`[FileSync] Updated title from frontmatter: ${fmTitle}`)
              // Persist to database
              if (deps.updateNodeTitle) {
                deps.updateNodeTitle(node.id, fmTitle).catch(e =>
                  storeLogger.error('Failed to persist frontmatter title:', e)
                )
              }
            }

            // Update tags from frontmatter if present
            if (fmTags && fmTags.length > 0) {
              updates.tags = JSON.stringify(fmTags)
              storeLogger.info(`[FileSync] Updated tags from frontmatter: ${fmTags.join(', ')}`)
              // Persist to database
              if (deps.updateNodeTags) {
                deps.updateNodeTags(node.id, fmTags).catch(e =>
                  storeLogger.error('Failed to persist frontmatter tags:', e)
                )
              }
            }

            deps.updateNodeInPlace(node.id, updates)
            // Use update_node_content_from_file to avoid writing back to file (infinite loop)
            await invoke('update_node_content_from_file', {
              id: node.id,
              content,
              checksum,
            })
            storeLogger.info(`[FileSync] Content updated in DB`)
            // Sync wikilinks to create/remove edges
            const edgesCreated = await syncNodeWikilinks(node.id)
            storeLogger.info(`[FileSync] syncNodeWikilinks returned: ${edgesCreated} new edges`)

            // Reload edges to reflect both additions and deletions, once the
            // burst this change belongs to has settled
            scheduleEdgeReload()

            if (edgesCreated > 0) {
              notifications$.info('External change', `${edgesCreated} new link${edgesCreated > 1 ? 's' : ''} detected`)
            }
            storeLogger.info(`Synced external changes: ${node.title}`)
          } catch (e) {
            storeLogger.error('Failed to reload file content:', e)
            deps.updateNodeInPlace(node.id, {
              checksum: event.new_checksum,
            })
          }
        }
        break
      }
      case 'Deleted': {
        const node = nodes.find((n) => n.file_path === filePath)
        if (node) {
          const filename = getFilename(filePath)

          // Buffer deletion to detect moves (delete + create with same filename)
          const timeoutId = setTimeout(async () => {
            pendingDeletions.delete(filename)

            const syncEnabled = await isSyncEnabled()
            if (syncEnabled) {
              deps.removeNode(node.id)
            } else {
              // The note stays and loses its file. Stored first: cleared in
              // memory only, the path came back with the next start
              try {
                await invoke('update_node_file_path', { id: node.id, filePath: null })
              } catch (e) {
                storeLogger.error('[FileSync] Failed to unlink a deleted file:', e)
                notifications$.error('Could not unlink a deleted file', `${filename}: ${String(e)}`)
                return
              }
              deps.updateNodeInPlace(node.id, {
                file_path: null,
                updated_at: Date.now(),
              })
            }
          }, MOVE_DETECTION_DELAY)

          pendingDeletions.set(filename, {
            filePath,
            filename,
            nodeId: node.id,
            timeoutId,
          })
        }
        break
      }
    }
  }

  return {
    isWatching,
    watchVault,
    stopWatching,
    handleFileChange,
  }
}
