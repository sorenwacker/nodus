/**
 * Agent Modes Configuration
 *
 * Defines the two agent modes with their tool whitelists and system prompts:
 * - Plan: Research read-only, then propose a plan and pause for approval
 * - Execute: Make changes after the plan is approved
 *
 * Every run starts in plan (DEFAULT_AGENT_MODE) and moves to execute only on
 * approval, so no other mode is reachable (AGENT_ARCHITECTURE.md > Modes).
 */

import type { AgentMode } from './types'

/**
 * Mode configuration with tool filtering and prompt additions
 */
export interface AgentModeConfig {
  name: AgentMode
  description: string
  maxIterations: number
  toolWhitelist: string[]
  systemPromptAddition: string
}

/**
 * Plan mode - design approach
 */
const planMode: AgentModeConfig = {
  name: 'plan',
  description: 'Research and read only, then propose a plan for approval',
  maxIterations: 200,
  toolWhitelist: [
    // Reading
    'read_graph',
    'read_node',
    'get_connected_components',
    'query_nodes',
    // Reading the Zotero library (PRODUCT_DESIGN.md > Zotero library tools)
    'zotero_list_collections',
    'zotero_search_items',
    'zotero_get_item',
    // Questions about the app itself (PRODUCT_DESIGN.md > Answering questions about the app)
    'app_guide',
    // Research (read-only)
    'web_search',
    'research',
    'deep_research',
    'fetch_wikipedia',
    'wikipedia_search',
    'validate_claim',
    'check_completeness',
    // Planning
    'think',
    'create_plan',
    'request_approval',
    'done',
  ],
  systemPromptAddition: `
MODE: PLAN (Research, then propose)
Research and read ONLY. Do NOT modify the graph in this phase: you have no tools
to create, edit, delete, connect, or lay out nodes. Nothing happens to the user's
graph until they approve your plan.

METHODOLOGY:
1. query_nodes() and read_node() to see what already exists; read_graph() for the whole
2. wikipedia_search(), fetch_wikipedia(), research() to gather information
3. validate_claim() / check_completeness() as needed
4. think() to synthesize
5. create_plan() - list concrete steps. For EVERY step set "action":
   - "create" for new nodes (put the node titles in "targets")
   - "edit" for changes to existing nodes (put their titles in "targets")
   - "connect" for edges, "delete" for removals, "other" for layout/color
6. request_approval()

The plan must let the user see exactly what will be created versus edited before
they approve. Do not over-research: propose a plan once you know enough to act.`,
}

/**
 * Execute mode - make changes
 */
const executeMode: AgentModeConfig = {
  name: 'execute',
  description: 'Execute approved plan and make changes',
  maxIterations: 500,
  toolWhitelist: [
    'read_graph',
    'read_node',
    'get_connected_components',
    'create_node',
    'create_edge',
    'create_edges_batch',
    'delete_node',
    'delete_edges',
    'delete_matching',
    'update_node',
    'move_node',
    'batch_update',
    'generate_sequence',
    'create_nodes_batch',
    'auto_layout',
    'query_nodes',
    'for_each_node',
    'smart_move',
    'smart_layout',
    'smart_connect',
    'smart_color',
    'color_matching',
    'reset_edge_colors',
    'web_search',
    'research',
    'deep_research',
    'fetch_wikipedia',
    'wikipedia_search',
    'validate_claim',
    'check_completeness',
    'think',
    'plan',
    'update_task',
    'remember',
    'create_theme',
    'update_theme',
    'apply_theme',
    'list_themes',
    'done',
    // Structure: tag groups and storylines, so the agent can group and
    // sequence (PRODUCT_DESIGN.md > Tool reachability)
    'tag_nodes',
    'create_storyline',
    'add_node_to_storyline',
    'list_storylines',
    // Acting on the user's selection
    'append_to_selected',
    'color_selected',
    'connect_selected_to',
    'delete_selected',
    'expand_selected',
    'rename_selected',
    'summarize_selected',
    'update_selected_content',
    // Research and colouring the system prompt documents to the model
    'research_topic',
    'build_knowledge_base',
    'check_progress',
    'expand_aspect',
    'color_regex',
    // Edge editing, which the MCP surface has always had
    'update_edge',
    // Writes to the user's Zotero library, so only once a plan is approved
    'add_to_zotero',
    // Reading the Zotero library, and importing from it into the graph
    'zotero_list_collections',
    'zotero_search_items',
    'zotero_get_item',
    'import_zotero_items',
    // Changing the Zotero library (PRODUCT_DESIGN.md > Zotero library tools)
    'zotero_create_item',
    'zotero_update_item',
    'zotero_add_tags',
    'zotero_remove_tags',
    'zotero_add_to_collection',
    'zotero_remove_from_collection',
    'zotero_create_collection',
    'zotero_rename_collection',
    'zotero_delete_collection',
    'zotero_add_note',
    'zotero_trash_items',
    'zotero_restore_items',
    // Questions about the app itself
    'app_guide',
  ],
  systemPromptAddition: `
MODE: EXECUTE (Approved)
You are executing an approved plan. Make the changes as specified.
Work through each step methodically. Use update_task() to mark progress.

FOR RESEARCH-HEAVY EXECUTION - ITERATE EXTENSIVELY:
Do NOT rely on single tool calls. For comprehensive research:

1. Call wikipedia_search() with different query variations
2. Call fetch_wikipedia() for EVERY relevant article - read them all
3. Extract key concepts from each article
4. Search for those concepts: more wikipedia_search(), more fetch_wikipedia()
5. Use research() for web results on specific subtopics
6. Call validate_claim() on key facts you discover
7. Call check_completeness() periodically
8. If completeness < 90%, generate new queries and CONTINUE
9. Keep going until you've thoroughly covered the topic

USE 50-100+ TOOL CALLS for exhaustive research.
Create nodes as you discover information.
Cross-reference and validate findings.
Do not stop until the topic is comprehensively covered.`,
}

/**
 * Get mode configuration by name
 */
export function getAgentMode(mode: AgentMode): AgentModeConfig {
  switch (mode) {
    case 'plan':
      return planMode
    case 'execute':
      return executeMode
    default:
      return executeMode
  }
}

/**
 * Filter tools based on current mode
 */
/**
 * Tools deliberately not exposed to any mode, with the reason.
 *
 * The task and goal stack predates create_plan, which covers the same ground
 * with user approval. They stay registered and tested, but unexposed, until
 * that overlap is resolved (PRODUCT_DESIGN.md > Tool reachability).
 */
export const UNEXPOSED_TOOLS = new Set([
  'push_task',
  'pop_task',
  'peek_stack',
  'clear_stack',
  'set_goal',
  'complete_goal',
  'update_progress',
])

export function filterToolsForMode<T extends { function: { name: string } }>(
  tools: T[],
  mode: AgentMode
): T[] {
  const config = getAgentMode(mode)
  const whitelist = new Set(config.toolWhitelist)
  return tools.filter(tool => whitelist.has(tool.function.name))
}

/**
 * Get system prompt addition for mode
 */
export function getModeSystemPrompt(mode: AgentMode): string {
  return getAgentMode(mode).systemPromptAddition
}

/**
 * Get max iterations for mode
 */
export function getModeMaxIterations(mode: AgentMode): number {
  return getAgentMode(mode).maxIterations
}

/**
 * Default starting mode for new agent sessions
 */
export const DEFAULT_AGENT_MODE: AgentMode = 'plan'

/** Every agent mode, in the order a run passes through them. */
export const AGENT_MODES: readonly AgentMode[] = ['plan', 'execute']
