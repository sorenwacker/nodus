/**
 * Shared types for Nodus
 * Single source of truth for core data structures
 */

// Core data types

/**
 * Node type classification
 * - note: Regular content node
 * - character: Person/entity (novel writing)
 * - location: Place (novel writing)
 * - citation: Reference (academic writing)
 * - term: Glossary/definition (both)
 * - item: Object, figure, dataset
 * - tag: Tag node (auto-generated from #tags)
 * - citation-stub: Placeholder for unresolved citation
 */
export type NodeType = 'note' | 'character' | 'location' | 'citation' | 'term' | 'item' | 'tag' | 'citation-stub'

/** Entity node types (subset of NodeType used for cross-linking) */
export type EntityNodeType = 'character' | 'location' | 'citation' | 'term' | 'item'

/** All entity node type values */
export const ENTITY_NODE_TYPES: EntityNodeType[] = ['character', 'location', 'citation', 'term', 'item']

/**
 * Edge link type classification
 * - related: General relationship
 * - cites: Academic citation
 * - blocks: Blocking relationship
 * - supports: Supporting evidence
 * - contradicts: Contradicting evidence
 * - wikilink: Wiki-style link from content
 * - mentions: Content node mentions entity
 * - appears_in: Character/location appears in scene
 * - references: Academic reference to citation
 * - defines: Node defines a term
 */
export type LinkType =
  | 'related'
  | 'cites'
  | 'blocks'
  | 'supports'
  | 'contradicts'
  | 'wikilink'
  | 'mentions'
  | 'appears_in'
  | 'references'
  | 'defines'

/** Entity-specific link types */
export type EntityLinkType = 'mentions' | 'appears_in' | 'references' | 'defines'

/** All entity link type values */
export const ENTITY_LINK_TYPES: EntityLinkType[] = ['mentions', 'appears_in', 'references', 'defines']

export interface Node {
  id: string
  title: string
  file_path: string | null
  markdown_content: string | null
  node_type: string
  canvas_x: number
  canvas_y: number
  width: number
  height: number
  z_index: number
  color_theme: string | null
  is_collapsed: boolean
  /** A pinned card keeps its position through layouts, physics and drags (PRODUCT_DESIGN.md > Pinned cards) */
  is_pinned?: boolean
  /** Empty for a solid border, 'dashed' for a dashed one (PRODUCT_DESIGN.md > Card border style) */
  border_style?: string | null
  auto_fit?: boolean
  tags: string | null
  workspace_id: string | null
  checksum: string | null
  created_at: number
  updated_at: number
  deleted_at: number | null
}

/**
 * An earlier state of a node, kept by the write that replaced it
 * (PRODUCT_DESIGN.md > Node history).
 */
export interface NodeVersion {
  id: number
  node_id: string
  title: string
  markdown_content: string | null
  /** The write that replaced this version: 'app' for Nodus itself, 'file' for the vault file, 'restore' for a restore, 'sync' for a newer version from another computer */
  source: 'app' | 'file' | 'restore' | 'sync' | string
  /** Unix seconds */
  saved_at: number
}

export interface Edge {
  id: string
  source_node_id: string
  target_node_id: string
  label: string | null
  link_type: string
  weight: number
  color: string | null
  storyline_id: string | null
  created_at: number
  directed: boolean
}

export interface Workspace {
  id: string
  name: string
  created_at: number
}

// Canvas geometry types

export interface NodeRect {
  id: string
  canvas_x: number
  canvas_y: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

// Input types for creation

export interface CreateNodeInput {
  title: string
  file_path?: string
  markdown_content?: string
  node_type?: string
  canvas_x: number
  canvas_y: number
  width?: number
  height?: number
  tags?: string[]
  workspace_id?: string
  color_theme?: string | null
  /** 'solid' or 'dashed' (PRODUCT_DESIGN.md > Card border style) */
  border_style?: string | null
}

export interface CreateEdgeInput {
  source_node_id: string
  target_node_id: string
  label?: string
  link_type?: string
  color?: string
  storyline_id?: string
  directed?: boolean
}

// Event types

export interface FileChangeEvent {
  path: string
  change_type: 'Created' | 'Modified' | 'Deleted'
  new_checksum: string | null
}

// Storyline types

export interface Storyline {
  id: string
  title: string
  description: string | null
  color: string | null
  workspace_id: string | null
  created_at: number
  updated_at: number
}

export interface StorylineNode {
  id: string
  storyline_id: string
  node_id: string
  sequence_order: number
}

export interface CreateStorylineInput {
  title: string
  description?: string
  color?: string
  workspace_id?: string
}

// Ontology import types

export interface OntologyImportResult {
  nodesCreated: number
  edgesCreated: number
  classNodesCreated: number
  nodeIds: string[]
}

export type OntologyLayout = 'grid' | 'hierarchical'

export interface ImportOntologyInput {
  filePath: string
  workspaceId?: string
  createClassNodes: boolean
  layout?: OntologyLayout
}

// Comment types for storyline annotations

/**
 * Comment type classification for storyline annotations
 * - note: General annotation or observation
 * - question: Question to address or research
 * - todo: Task or action item
 * - important: Critical point requiring attention
 */
export type CommentType = 'note' | 'question' | 'todo' | 'important'

/**
 * Metadata stored with comment nodes
 */
export interface CommentMeta {
  type: CommentType
  resolved: boolean
}

/**
 * Style configuration for each comment type
 */
export const COMMENT_STYLES: Record<CommentType, { icon: string; color: string }> = {
  note: { icon: 'comment', color: 'var(--text-muted)' },
  question: { icon: 'help-circle', color: '#3b82f6' },
  todo: { icon: 'check-square', color: '#f59e0b' },
  important: { icon: 'alert-circle', color: '#ef4444' },
}
