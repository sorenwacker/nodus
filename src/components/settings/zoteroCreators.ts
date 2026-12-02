/**
 * Creators as the Zotero forms show them: one per line, `Last, First`, or a
 * single name (an institution) without a comma.
 */
import type { ZoteroApiItem } from '../../lib/zoteroApi'

type Creator = NonNullable<ZoteroApiItem['creators']>[number]

export function formatCreators(creators: Creator[] | undefined): string {
  return (creators ?? [])
    .map(c => (c.name ? c.name : [c.lastName, c.firstName].filter(Boolean).join(', ')))
    .join('\n')
}

/**
 * Parse the lines back. The creator at a position keeps the role the item gave
 * that position (`roleAt`); an empty role lets the item type's template choose.
 */
export function parseCreators(text: string, roleAt: (index: number) => string = () => ''): Creator[] {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const creatorType = roleAt(index)
      if (!line.includes(',')) return { creatorType, name: line }
      const [lastName, firstName] = line.split(',').map(part => part.trim())
      return { creatorType, lastName, firstName: firstName ?? '' }
    })
}
