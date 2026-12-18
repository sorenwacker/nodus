/**
 * Content parsing utilities for extracting hashtags and wikilinks
 */

// Hashtag extraction limits
const MAX_HASHTAG_COUNT = 50
const MAX_HASHTAG_LENGTH = 50

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/
/** An inline code span: equal runs of backticks, not crossing a blank line */
const INLINE_CODE = /(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?[^`]\1(?!`)/g

/** A run of text: a fenced code block, an inline code span, or neither */
export interface TextSegment {
  code: 'block' | 'span' | false
  text: string
}

/**
 * The text cut into code and the rest, in order; joined, the segments give the
 * text back. Code is a fenced block, which opens on a line starting with three
 * or more backticks or tildes and closes on a line of the same character at
 * least as long (unclosed, it runs to the end), and an inline code span, equal
 * runs of backticks not crossing a blank line. Tags and rendered math and
 * wikilinks are read from the rest only, so all agree on what code is
 * (PRODUCT_DESIGN.md > Tags are not read from code, Code is literal).
 */
export function splitCode(content: string): TextSegment[] {
  const segments: TextSegment[] = []
  const push = (code: TextSegment['code'], text: string) => {
    if (!text) return
    const last = segments[segments.length - 1]
    if (last && last.code === false && code === false) last.text += text
    else segments.push({ code, text })
  }
  const pushProse = (text: string) => {
    let at = 0
    for (const span of text.matchAll(INLINE_CODE)) {
      push(false, text.slice(at, span.index))
      push('span', span[0])
      at = span.index! + span[0].length
    }
    push(false, text.slice(at))
  }

  const lines = content.split('\n')
  let prose = ''
  let block = ''
  let fence: string | null = null
  lines.forEach((line, i) => {
    const full = i < lines.length - 1 ? `${line}\n` : line
    if (fence) {
      block += full
      // Closed by a line of the same character, at least as long, and nothing else
      const closing = line.trim()
      if (closing.length >= fence.length && closing === fence[0].repeat(closing.length) && /^ {0,3}\S/.test(line)) {
        push('block', block)
        block = ''
        fence = null
      }
      return
    }
    const open = FENCE_OPEN.exec(line)
    if (open) {
      pushProse(prose)
      prose = ''
      fence = open[1]
      block = full
      return
    }
    prose += full
  })
  pushProse(prose)
  push('block', block)
  return segments
}

/**
 * The text with its code removed: fenced blocks and inline code spans hold
 * literal text, where a `#word` is not a tag
 * (PRODUCT_DESIGN.md > Tags are not read from code). A block keeps its line
 * breaks and a span becomes a space, so no tag forms across removed code.
 */
function withoutCode(content: string): string {
  return splitCode(content)
    .map(s => (s.code === 'block' ? s.text.replace(/[^\n]/g, '') : s.code === 'span' ? ' ' : s.text))
    .join('')
}

/**
 * A tag: `#` then a word, where the `#` starts a word. It does not follow a
 * letter, digit, `_`, `/`, `#` or `&` (an IRI, a URL fragment, `C#`, `##`, an
 * HTML entity) nor open a Markdown link target `](#`. Matched anywhere, those
 * were read as tags (PRODUCT_DESIGN.md > Tags start a word). Live preview marks
 * tags by the same rule.
 */
export const HASHTAG = /(?<![\p{L}\p{N}_/#&]|\]\()#([a-zA-Z0-9][\w-]*)/gu

/** Wikilinks, whose `#` names a heading, never a tag */
const WIKILINK_SPAN = /\[\[[^\]\n]*\]\]/g

/**
 * The rule tags were read by before: `#` then a word, anywhere in the text,
 * code included. Kept only to find the tags it recorded that the current rule
 * does not read, which are withdrawn.
 */
const EARLIER_HASHTAG = /#([a-zA-Z0-9][\w-]*)/g

/** Every tag `pattern` finds in a text, in order of first appearance, up to a count */
function scanHashtags(text: string, limit: number, pattern: RegExp = HASHTAG): string[] {
  const hashtagRegex = new RegExp(pattern.source, pattern.flags)
  const tags = new Set<string>()
  let match
  let count = 0
  while ((match = hashtagRegex.exec(text)) !== null && count < limit) {
    const tag = match[1]
    // Skip tags that are too long
    if (tag.length <= MAX_HASHTAG_LENGTH) {
      tags.add(tag)
      count++
    }
  }
  return Array.from(tags)
}

/**
 * Extract hashtags from content
 * Matches: #word, #multi-word-tag, #CamelCase, #123numeric
 * Text inside code is not read. Limited to prevent abuse
 */
export function extractHashtags(content: string): string[] {
  return scanHashtags(readableText(content), MAX_HASHTAG_COUNT)
}

/** The text tags are read from: without code and without wikilinks */
function readableText(content: string): string {
  return withoutCode(content).replace(WIKILINK_SPAN, ' ')
}

/**
 * The tags the earlier rule read from a text and the current rule does not:
 * those inside code, the heading of a wikilink, the fragment of a URL, a `#`
 * inside a word. A recorded tag among them is withdrawn
 * (PRODUCT_DESIGN.md > Tags are not read from code, Tags start a word).
 */
export function hashtagsNoLongerRead(content: string): string[] {
  const read = new Set(scanHashtags(readableText(content), Infinity))
  return scanHashtags(content, Infinity, EARLIER_HASHTAG).filter(tag => !read.has(tag))
}

const TRANSLITERATION: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }

/**
 * Convert a free-text group name into a tag the hashtag rule reads back
 * whole: lowercased, German letters transliterated, anything else outside
 * `a-z0-9_-` a hyphen, hyphen runs collapsed, leading `-`/`_` and trailing
 * `-` removed, cut to the tag length limit. Empty when nothing usable is
 * left (docs/design/remove-frames.md > Existing data).
 */
export function toTag(name: string): string {
  return name
    .toLowerCase()
    .replace(/[äöüß]/g, c => TRANSLITERATION[c])
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|-+$/g, '')
    .slice(0, MAX_HASHTAG_LENGTH)
    .replace(/-+$/, '')
}

/**
 * Extract wikilinks from content
 * Matches: [[link]], [[link|display text]]
 * Returns lowercased, trimmed link targets
 */
/**
 * Split content into its leading YAML frontmatter block (OKF/Obsidian
 * metadata, delimiters included) and the body. Content without a terminated
 * block at the very start is all body.
 */
export function splitFrontmatter(content: string): { frontmatter: string | null; body: string } {
  // CRLF files open with "---\r\n". Testing only for "---\n" treated the whole
  // document as body while extraction.ts read the same block successfully, so
  // one file had its metadata parsed and its YAML rendered as visible text.
  const opener = content.startsWith('---\r\n') ? 5 : content.startsWith('---\n') ? 4 : 0
  if (opener === 0) return { frontmatter: null, body: content }

  // The closing delimiter sits at the start of a line, with either ending
  const closer = content.slice(opener).search(/\r?\n---[ \t]*\r?(\n|$)/)
  if (closer === -1) return { frontmatter: null, body: content }

  const afterCloser = content.slice(opener + closer)
  const closerLength = afterCloser.match(/^\r?\n---[ \t]*\r?\n?/)?.[0].length ?? 0
  const end = opener + closer + closerLength
  const rest = content.slice(end)
  const bodyStart = rest.startsWith('\r\n') ? 2 : rest.startsWith('\n') ? 1 : 0

  return {
    frontmatter: content.slice(0, end + bodyStart),
    body: rest.slice(bodyStart),
  }
}

/**
 * Set one top-level field of the frontmatter, replacing its value or adding
 * it, and start a block where there is none. The rest of the content is kept.
 */
export function setFrontmatterField(content: string, field: string, value: string): string {
  const { frontmatter, body } = splitFrontmatter(content)
  if (!frontmatter) return `---\n${field}: ${value}\n---\n\n${content}`
  const line = new RegExp(`^${field}:.*$`, 'm')
  if (line.test(frontmatter)) return frontmatter.replace(line, `${field}: ${value}`) + body
  const closer = frontmatter.search(/\r?\n---[ \t]*\r?(\n|$)/)
  return frontmatter.slice(0, closer) + `\n${field}: ${value}` + frontmatter.slice(closer) + body
}

/** Reattach a preserved frontmatter block to an edited body */
export function joinFrontmatter(frontmatter: string | null, body: string): string {
  return frontmatter ? frontmatter + body : body
}

/**
 * Remove a leading YAML frontmatter block so it is not rendered as visible
 * text; the fields surface as structured node metadata instead.
 */
export function stripFrontmatter(content: string): string {
  return splitFrontmatter(content).body
}

/**
 * Set, replace, or remove (value null) a scalar field in the frontmatter
 * block, creating or dropping the block as needed. Returns the new content.
 */
export function upsertFrontmatterField(
  content: string,
  field: string,
  value: string | null
): string {
  const { frontmatter, body } = splitFrontmatter(content)
  const fieldRe = new RegExp(`^${field}:.*$`)

  // Split on either ending, then drop the opening and closing delimiters and
  // any trailing blank produced by the split
  const lines = frontmatter
    ? frontmatter
        .split(/\r?\n/)
        .filter((line, i, all) => i !== 0 && !(line.trim() === '---' && i > 0) && !(i === all.length - 1 && line === ''))
    : []
  const kept = lines.filter(line => !fieldRe.test(line))
  if (value !== null && value.trim() !== '') {
    kept.push(`${field}: ${value.trim()}`)
  }

  if (kept.length === 0) return body
  return `---\n${kept.join('\n')}\n---\n${body}`
}

/** One wikilink found in a body of text. */
export interface WikilinkMatch {
  /** The link target, trimmed. */
  target: string
  /** The display text after a pipe, or null when the link carries none. */
  alias: string | null
  /** The literal `[[...]]` text, for a caller rewriting the source. */
  text: string
  /** Offset of the match in the content, for a caller rewriting the source. */
  index: number
}

/**
 * A fresh matcher for wikilink syntax: `[[target]]` or `[[target|alias]]`.
 *
 * The one definition of the syntax. It existed as five separate literals - in
 * the frontmatter parser, the markdown renderer, the file-rename path, the
 * references sidebar and the fullscreen editor - and they had already drifted:
 * one accepted an empty alias (`[[Foo|]]`) where the rest rejected it, so the
 * same text was a link in one view and plain prose in another
 * (PRODUCT_DESIGN.md > One rule, one place).
 *
 * Returned from a function rather than exported as a constant because a global
 * regex carries `lastIndex`, and a shared instance would have callers resuming
 * from each other's position.
 */
export function wikilinkPattern(): RegExp {
  return /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g
}

/** Every wikilink in `content`, in the order it appears. */
export function matchWikilinks(content: string): WikilinkMatch[] {
  const found: WikilinkMatch[] = []
  for (const match of content.matchAll(wikilinkPattern())) {
    found.push({
      target: match[1].trim(),
      alias: match[2] || null,
      text: match[0],
      index: match.index ?? 0,
    })
  }
  return found
}

/** Link targets in `content`, lowercased, for matching against node titles. */
export function extractWikilinks(content: string): Set<string> {
  return new Set(matchWikilinks(content).map((link) => link.target.toLowerCase()))
}

/**
 * Apply date/date_end values into a content block's frontmatter.
 *
 * Shared by the MCP handlers and the in-app agent tools: a second copy would
 * let the two surfaces disagree about how a date is written.
 * An empty string clears the field; undefined leaves it untouched.
 */
export function withDateFields(
  content: string,
  date: string | undefined,
  dateEnd: string | undefined
): string {
  let result = content
  if (date !== undefined) {
    result = upsertFrontmatterField(result, 'date', date || null)
  }
  if (dateEnd !== undefined) {
    result = upsertFrontmatterField(result, 'date_end', dateEnd || null)
  }
  return result
}

/** A markdown heading, for the contents sidebar */
export interface MarkdownHeading {
  level: number
  text: string
}

/**
 * List the headings in a markdown body, in order, skipping frontmatter and
 * fenced code blocks - a `#` inside a code fence is a comment, not a heading
 * (PRODUCT_DESIGN.md > Contents sidebar).
 */
export function extractHeadings(content: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  let inFence = false
  for (const line of stripFrontmatter(content || '').split('\n')) {
    if (/^(```|~~~)/.test(line.trim())) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = line.match(/^(#{1,6})\s+(.+)$/)
    if (match) headings.push({ level: match[1].length, text: match[2].trim() })
  }
  return headings
}
