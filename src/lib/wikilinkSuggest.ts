/**
 * Linking while typing: which `[[` link is being typed, what the list offers
 * for it, and the text a choice writes
 * (PRODUCT_DESIGN.md > Live preview editing > Linking while typing).
 *
 * The same functions serve live preview and the source textarea, so the two
 * cannot drift apart.
 */

/** A `[[` being typed: where it starts and the text typed after it */
export interface OpenLink {
  start: number
  query: string
}

/** One entry of the list: an existing node, or the note the typed title would create */
export interface Suggestion {
  title: string
  create: boolean
  id?: string
}

/** How many existing nodes the list shows */
const LIMIT = 8

/**
 * The link being typed at `cursor`: the last `[[` before it on its line, with
 * no bracket or line break between them.
 */
export function openLinkAt(text: string, cursor: number): OpenLink | null {
  const lineStart = text.lastIndexOf('\n', cursor - 1) + 1
  const start = text.lastIndexOf('[[', cursor - 2)
  if (start < lineStart) return null
  const query = text.slice(start + 2, cursor)
  return /[[\]\n]/.test(query) ? null : { start, query }
}

/**
 * The nodes offered for `query`: an exact title first, then titles starting
 * with it, then titles containing it, each alphabetically. When no node has
 * exactly the typed title, the list ends with creating it; when nothing else
 * matches it is the only entry, and so the one highlighted.
 */
export function suggestionsFor(
  query: string,
  nodes: { id: string; title: string }[],
  options: { excludeId?: string } = {}
): Suggestion[] {
  const q = query.trim().toLowerCase()
  const rank = (title: string) => {
    const t = title.toLowerCase()
    if (!q) return 2
    if (t === q) return 0
    if (t.startsWith(q)) return 1
    return t.includes(q) ? 2 : -1
  }
  const found = nodes
    .filter(n => n.id !== options.excludeId && n.title.trim() && rank(n.title) >= 0)
    .sort((a, b) => rank(a.title) - rank(b.title) || a.title.localeCompare(b.title))
    .slice(0, LIMIT)
    .map(n => ({ title: n.title, create: false, id: n.id }))
  const exists = q !== '' && nodes.some(n => n.title.trim().toLowerCase() === q)
  return q && !exists ? [...found, { title: query.trim(), create: true }] : found
}

/**
 * The edit that writes `title` for `link`: the `[[` and what was typed after
 * it become the whole link, taking in a `]]` already after the cursor.
 */
export function linkReplacement(
  text: string,
  cursor: number,
  link: OpenLink,
  title: string
): { from: number; to: number; insert: string } {
  const to = text.startsWith(']]', cursor) ? cursor + 2 : cursor
  return { from: link.start, to, insert: `[[${title}]]` }
}
