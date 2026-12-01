/**
 * The toasts that say what a Zotero import did, shared by the Settings import
 * buttons and the library browser so both report alike.
 */
import type { ZoteroImportResult } from '../../lib/zoteroLibrary'

type ToastType = 'error' | 'success' | 'info' | 'warning'
type Translate = (key: string, values?: Record<string, unknown>) => string

export function importToasts(result: ZoteroImportResult, t: Translate): Array<[string, ToastType]> {
  const toasts: Array<[string, ToastType]> = []
  const present = result.already_present.length
  if (result.created > 0) {
    toasts.push([
      present > 0
        ? t('settings.zotero.library.importedWithPresent', { created: result.created, present })
        : t('settings.zotero.library.imported', { created: result.created }),
      'success',
    ])
  } else if (present > 0) {
    toasts.push([t('settings.zotero.library.allPresent', { present }), 'info'])
  } else if (result.errors.length === 0) {
    toasts.push([t('settings.zotero.library.nothingToImport'), 'info'])
  }
  if (result.errors.length > 0) toasts.push([result.errors[0], 'error'])
  return toasts
}
