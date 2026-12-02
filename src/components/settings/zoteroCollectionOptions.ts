/**
 * The collections as a select lists them: each under its parent, indented by
 * its depth, so the tree reads in a flat list.
 */
import type { ZoteroCollectionSummary } from '../../lib/zoteroLibrary'

export interface CollectionOption {
  key: string
  name: string
  parent_key: string | null
  /** The name indented by the collection's depth */
  label: string
}

export function collectionOptions(collections: ZoteroCollectionSummary[]): CollectionOption[] {
  const keys = new Set(collections.map(c => c.key))
  const byParent = new Map<string | null, ZoteroCollectionSummary[]>()
  for (const c of collections) {
    // A parent not in the list (it cannot be read) leaves the collection at the top level
    const parent = c.parent_key && keys.has(c.parent_key) ? c.parent_key : null
    byParent.set(parent, [...(byParent.get(parent) ?? []), c])
  }
  const options: CollectionOption[] = []
  const visit = (parent: string | null, depth: number) => {
    const children = [...(byParent.get(parent) ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    for (const c of children) {
      options.push({ ...c, label: `${'  '.repeat(depth)}${c.name}` })
      visit(c.key, depth + 1)
    }
  }
  visit(null, 0)
  return options
}
