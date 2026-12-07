/**
 * Composable for parsing and serializing comment type metadata
 *
 * Comment metadata is stored as an HTML comment header in markdown_content:
 * <!--comment-meta:{"type":"question","resolved":false}-->
 * Actual comment text here
 */
import type { CommentType, CommentMeta } from '../types'

const META_PATTERN = /^<!--comment-meta:(.*?)-->\n?/

const DEFAULT_META: CommentMeta = {
  type: 'note',
  resolved: false,
}

/**
 * Parse comment metadata and text from markdown content
 */
export function parseCommentMeta(content: string | null): { meta: CommentMeta; text: string } {
  if (!content) {
    return { meta: { ...DEFAULT_META }, text: '' }
  }

  const match = content.match(META_PATTERN)
  if (!match) {
    return { meta: { ...DEFAULT_META }, text: content }
  }

  try {
    const meta = JSON.parse(match[1]) as CommentMeta
    const text = content.slice(match[0].length)
    return {
      meta: {
        type: meta.type || 'note',
        resolved: meta.resolved ?? false,
      },
      text,
    }
  } catch {
    return { meta: { ...DEFAULT_META }, text: content }
  }
}

/**
 * Whether a node is a storyline comment: a note whose text starts with the
 * comment header. There is no comment node type (PRODUCT_DESIGN.md > Anchored nodes).
 */
export function isComment(node: { markdown_content: string | null }): boolean {
  return META_PATTERN.test(node.markdown_content ?? '')
}

/**
 * Serialize comment metadata and text into markdown content
 */
function serializeCommentMeta(meta: CommentMeta, text: string): string {
  const metaJson = JSON.stringify(meta)
  return `<!--comment-meta:${metaJson}-->\n${text}`
}

/**
 * Create initial comment content with metadata
 */
export function createCommentContent(text: string, type: CommentType = 'note'): string {
  return serializeCommentMeta({ type, resolved: false }, text)
}

export function useCommentMeta() {
  return {
    parseCommentMeta,
    serializeCommentMeta,
    createCommentContent,
  }
}
