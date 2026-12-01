/**
 * Tool Registry - Plugin-friendly tool registration system
 *
 * Enables dependency injection pattern for LLM tools:
 * - Tools self-register with their definition and handler
 * - Plugins can add tools without modifying core files
 * - Single source of truth for tool definitions and execution
 */

import type { CreateNodeInput, Node, Edge } from '../types'
import type { NodeService } from '../services/nodeService'
import type { ZoteroCreateResult, ZoteroLibraryClient } from '../lib/zoteroLibrary'
import { errorLog } from './agentLog'

// Tool parameter schema (JSON Schema subset)
export interface ToolParameterSchema {
  type: string
  description?: string
  items?: ToolParameterSchema
  properties?: Record<string, ToolParameterSchema>
  required?: string[]
  enum?: string[]
}

// Tool definition for LLM function calling
export interface ToolDefinition {
  name: string
  description: string
  parameters: {
    type: 'object'
    properties: Record<string, ToolParameterSchema>
    required?: string[]
  }
}

// Context passed to tool handlers
export interface ToolContext {
  store: INodeStore
  log: (msg: string) => void
  screenToCanvas: (x: number, y: number) => { x: number; y: number }
  snapToGrid: (value: number) => number
  ollamaModel: string
  ollamaContextLength: number
  // Undo support for content changes
  pushContentUndo?: (nodeId: string, oldContent: string | null, oldTitle: string) => void
  /**
   * Record several nodes' content as ONE undo step, for a batch rewrite. One
   * entry per node would mean pressing undo once per node to reverse a single
   * instruction (PRODUCT_DESIGN.md > Recording an undo step).
   */
  pushContentsUndo?: (
    entries: Array<{ nodeId: string; content: string | null; title: string }>
  ) => void
  // NodeService for guaranteed undo on deletions and moves
  service?: NodeService
  /**
   * Arrange nodes by simulating forces.
   *
   * Supplied by whoever composes the application: the layout belongs to the
   * canvas, and the shared layer must not reach into a consumer to find it. A
   * context that does not supply it reports the capability as unavailable.
   */
  applyForceLayout?: (
    nodes: Array<{ id: string; x: number; y: number; width: number; height: number }>,
    edges: Array<{ source: string; target: string }>,
    options?: { centerX?: number; centerY?: number; iterations?: number }
  ) => Promise<Map<string, { x: number; y: number }>>
  /**
   * Add nodes to the Zotero library. Supplied by whoever composes the
   * application, as the same function the context-menu action calls
   * (PRODUCT_DESIGN.md > Adding to Zotero from an agent).
   */
  addNodesToZotero?: (
    nodes: Array<Pick<Node, 'title' | 'markdown_content' | 'node_type'>>
  ) => Promise<{ added: number; duplicates: number; skipped: number; errors: string[] }>
  /**
   * Reading the Zotero library. Supplied by whoever composes the application
   * (PRODUCT_DESIGN.md > Zotero library tools).
   */
  zoteroLibrary?: ZoteroLibraryClient
  /**
   * Create one Zotero item, with the toast the application shows for it.
   * Supplied by whoever composes the application.
   */
  createZoteroItem?: (itemType: string, fields: Record<string, unknown>) => Promise<ZoteroCreateResult>
  // Selection state for selection-aware tools
  selectedNodeIds?: string[]
  editingNodeId?: string | null
}

// Store interface - enables swapping implementations
export interface INodeStore {
  filteredNodes: Node[]
  filteredEdges: Edge[]
  createNode: (data: CreateNodeInput) => Promise<Node>
  createEdge: (data: { source_node_id: string; target_node_id: string; label?: string; color?: string }) => Promise<Edge>
  deleteNode: (id: string) => Promise<void>
  deleteEdge: (id: string) => Promise<void>
  updateNodePosition: (id: string, x: number, y: number) => Promise<void>
  updateNodeContent: (id: string, content: string) => Promise<void>
  updateNodeTitle: (id: string, title: string) => Promise<void>
  updateNodeTags?: (id: string, tags: string[]) => Promise<void>
  // Storylines: optional so contexts that do not provide them simply report
  // the capability as unavailable rather than crashing
  getStorylines?: () => Array<{ id: string; title: string; description?: string | null }>
  createStoryline?: (title: string, description?: string) => Promise<{ id: string }>
  addNodeToStoryline?: (storylineId: string, nodeId: string) => Promise<void>
  updateNodeColor?: (id: string, color: string) => Promise<void>
  updateEdgeLabel?: (id: string, label: string | null) => Promise<void>
  updateEdgeColor?: (id: string, color: string | null) => Promise<void>
}

// Tool handler function signature
export type ToolHandler = (
  args: Record<string, unknown>,
  ctx: ToolContext
) => Promise<string>

// Registered tool entry
interface RegisteredTool {
  definition: ToolDefinition
  handler: ToolHandler
  category?: string
}

/**
 * Tool Registry - Singleton pattern with registration API
 */
class ToolRegistry {
  private tools = new Map<string, RegisteredTool>()
  private categories = new Map<string, Set<string>>()

  /**
   * Register a tool with its definition and handler
   */
  register(
    definition: ToolDefinition,
    handler: ToolHandler,
    options?: { category?: string }
  ): void {
    const name = definition.name

    if (this.tools.has(name)) {
      console.warn(`[ToolRegistry] Overwriting existing tool: ${name}`)
    }

    this.tools.set(name, {
      definition,
      handler,
      category: options?.category,
    })

    // Track by category
    const category = options?.category || 'default'
    if (!this.categories.has(category)) {
      this.categories.set(category, new Set())
    }
    this.categories.get(category)!.add(name)
  }

  /**
   * Get all tool definitions for LLM function calling
   */
  getToolDefinitions(): Array<{ type: 'function'; function: ToolDefinition }> {
    return Array.from(this.tools.values()).map(t => ({
      type: 'function' as const,
      function: t.definition,
    }))
  }

  /**
   * Get tool definitions filtered by multiple categories
   */
  getToolsByCategories(categories: string[]): Array<{ type: 'function'; function: ToolDefinition }> {
    const allNames = new Set<string>()
    for (const category of categories) {
      const names = this.categories.get(category)
      if (names) {
        for (const name of names) {
          allNames.add(name)
        }
      }
    }

    return Array.from(allNames)
      .map(name => this.tools.get(name))
      .filter((t): t is RegisteredTool => t !== undefined)
      .map(t => ({
        type: 'function' as const,
        function: t.definition,
      }))
  }

  /**
   * Execute a tool by name
   */
  async execute(
    name: string,
    rawArgs: unknown,
    ctx: ToolContext
  ): Promise<string> {
    const tool = this.tools.get(name)

    if (!tool) {
      return `__UNHANDLED__:${name}`
    }

    // Parse args if string
    let args: Record<string, unknown> = {}
    if (typeof rawArgs === 'string') {
      try {
        args = JSON.parse(rawArgs)
      } catch {
        args = {}
      }
    } else {
      args = (rawArgs as Record<string, unknown>) || {}
    }

    // Log tool call with more context
    const argsStr = JSON.stringify(args)
    const preview = argsStr.length > 100 ? argsStr.slice(0, 100) + '...' : argsStr
    ctx.log(`> ${name}(${preview})`)

    try {
      const result = await tool.handler(args, ctx)
      // Log result summary for important operations
      if (result && !result.startsWith('__')) {
        const resultPreview = result.length > 80 ? result.slice(0, 80) + '...' : result
        ctx.log(`  → ${resultPreview}`)
      }
      return result
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      ctx.log(errorLog(`${name}: ${msg}`))
      return `Error executing ${name}: ${msg}`
    }
  }

  /**
   * Check if a tool is registered
   */
  has(name: string): boolean {
    return this.tools.has(name)
  }

  /**
   * Clear all tools (useful for testing)
   */
  clear(): void {
    this.tools.clear()
    this.categories.clear()
  }
}

// Singleton instance
export const toolRegistry = new ToolRegistry()

/**
 * Find a node by title: exact match first, then case-insensitive.
 * All tools must resolve titles through this helper so the same title string
 * behaves identically in every tool (LLMs frequently vary capitalization).
 */
export function findNodeByTitle<T extends { title: string }>(
  nodes: T[],
  title: string
): T | undefined {
  const exact = nodes.find(n => n.title === title)
  if (exact) return exact
  const lower = title.toLowerCase()
  return nodes.find(n => n.title.toLowerCase() === lower)
}

// Helper to create tool definitions with type safety
export function defineTool<T extends Record<string, unknown>>(
  name: string,
  description: string,
  parameters: ToolDefinition['parameters'],
  handler: (args: T, ctx: ToolContext) => Promise<string>,
  options?: { category?: string }
): void {
  toolRegistry.register(
    { name, description, parameters },
    handler as ToolHandler,
    options
  )
}
