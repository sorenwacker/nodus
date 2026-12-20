/**
 * System prompt building for agent runner
 *
 * Extracted from useAgentRunner.ts to reduce file size and improve maintainability.
 */

import type { AgentMode, AgentPlan, ChatMessage } from '../../../llm/types'
import { llmStorage, agentMemoryStorage } from '../../../lib/storage'
import { DEFAULT_AGENT_PROMPT } from '../../../llm/prompts'
import { getModeSystemPrompt } from '../../../llm/agentModes'
import { escapeForPrompt } from '../../../lib/promptSecurity'
import { featureIndex } from '../../../lib/featureCatalog'

/** Max characters for node titles in system prompt */
const MAX_TITLE_LENGTH = 100
/** Nodes without edges named in the prompt; the rest are counted */
const MAX_DISCONNECTED_NAMED = 20

/** Truncate text to max length, adding ellipsis if truncated */
function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength - 3) + '...'
}

interface SystemPromptMessage {
  role: 'system'
  content: string
}

interface NodeInfo {
  id: string
  title: string
  canvas_x: number
  canvas_y: number
  markdown_content: string | null
}

interface EdgeInfo {
  source_node_id: string
  target_node_id: string
  label: string | null
  link_type: string | null
}

/** Max characters for node content in selected nodes section */
const MAX_CONTENT_LENGTH = 500

/**
 * Generate system prompt with current node state and memories
 * Uses XML-like structured separators to prevent prompt injection
 */
export function buildSystemPrompt(
  nodes: NodeInfo[],
  edges: EdgeInfo[],
  workspaceId: string,
  mode: AgentMode,
  plan?: AgentPlan | null,
  selectedNodeIds?: string[]
): SystemPromptMessage {
  let nodeList = 'No nodes yet. Canvas is empty.'

  // Build node ID to title map for edge display (truncated for prompt safety)
  const nodeIdToTitle = new Map<string, string>()
  for (const n of nodes) {
    nodeIdToTitle.set(n.id, truncateText(n.title, MAX_TITLE_LENGTH))
  }

  if (nodes.length > 0 && nodes.length <= 30) {
    // Escape and truncate node titles to prevent prompt injection and token overflow
    nodeList = nodes.map((n, i) =>
      `${i+1}. <node_title>${escapeForPrompt(truncateText(n.title, MAX_TITLE_LENGTH))}</node_title> @(${Math.round(n.canvas_x)},${Math.round(n.canvas_y)})`
    ).join('\n')
  } else if (nodes.length > 30) {
    nodeList = nodes.slice(0, 20).map(n => `<node_title>${escapeForPrompt(truncateText(n.title, MAX_TITLE_LENGTH))}</node_title>`).join(', ') + `... (${nodes.length} total)`
  }

  // Build edge list showing connections
  let edgeList = 'No edges yet.'
  if (edges.length > 0 && edges.length <= 50) {
    edgeList = edges.map(e => {
      const sourceTitle = nodeIdToTitle.get(e.source_node_id) || '?'
      const targetTitle = nodeIdToTitle.get(e.target_node_id) || '?'
      const label = e.label || e.link_type || 'related'
      return `"${escapeForPrompt(sourceTitle)}" --[${label}]--> "${escapeForPrompt(targetTitle)}"`
    }).join('\n')
  } else if (edges.length > 50) {
    edgeList = edges.slice(0, 30).map(e => {
      const sourceTitle = nodeIdToTitle.get(e.source_node_id) || '?'
      const targetTitle = nodeIdToTitle.get(e.target_node_id) || '?'
      return `"${escapeForPrompt(sourceTitle)}" --> "${escapeForPrompt(targetTitle)}"`
    }).join('\n') + `\n... (${edges.length} total edges)`
  }

  // Identify disconnected nodes (nodes with no edges)
  const connectedNodeIds = new Set<string>()
  for (const e of edges) {
    connectedNodeIds.add(e.source_node_id)
    connectedNodeIds.add(e.target_node_id)
  }
  // Capped like the node and edge lists: a vault of unlinked notes named
  // every title and overran the model's context
  const disconnectedNodes = nodes.filter(n => !connectedNodeIds.has(n.id))
  const namedDisconnected = disconnectedNodes.slice(0, MAX_DISCONNECTED_NAMED)
    .map(n => `"${escapeForPrompt(truncateText(n.title, MAX_TITLE_LENGTH))}"`).join(', ')
  const disconnectedList = disconnectedNodes.length > 0
    ? `\nDISCONNECTED NODES (${disconnectedNodes.length}): ${namedDisconnected}` +
      (disconnectedNodes.length > MAX_DISCONNECTED_NAMED ? `... (${disconnectedNodes.length} total)` : '')
    : ''

  // Edge ratio warning - CRITICAL for knowledge graphs
  const edgeRatio = nodes.length > 0 ? edges.length / nodes.length : 1
  let edgeWarning = ''
  if (nodes.length >= 5 && edgeRatio < 0.3) {
    edgeWarning = `\n\n*** CRITICAL: Graph has ${nodes.length} nodes but only ${edges.length} edges! You MUST use create_edges_batch to connect nodes BEFORE calling done(). ***`
  } else if (nodes.length >= 3 && edgeRatio < 0.5) {
    edgeWarning = `\n\n** WARNING: Low edge ratio (${edges.length}/${nodes.length}). Use create_edges_batch to connect related nodes. **`
  }

  const customRules = llmStorage.getAgentPrompt(DEFAULT_AGENT_PROMPT)

  // Load agent memory (session, stack, facts)
  const agentMemory = agentMemoryStorage.getAgentMemory(workspaceId)

  // Build session memory section
  let sessionSection = ''
  if (agentMemory.session) {
    const s = agentMemory.session
    const completedList = s.completed.length > 0
      ? s.completed.slice(-5).map(c => `  - ${c}`).join('\n')
      : '  (none yet)'
    const nextList = s.next_steps.length > 0
      ? s.next_steps.slice(0, 3).map(n => `  - ${n}`).join('\n')
      : '  (none)'
    const blockerList = s.blockers.length > 0
      ? `\n  Blockers:\n${s.blockers.map(b => `  - ${b}`).join('\n')}`
      : ''

    sessionSection = `
SESSION (current goal):
  Goal: ${s.goal}
  Progress: ${s.progress}%
  Current step: ${s.current_step || '(none)'}
  Completed:
${completedList}
  Next steps:
${nextList}${blockerList}
`
  }

  // Build stack memory section
  let stackSection = ''
  if (agentMemory.stack.length > 0) {
    const stackList = agentMemory.stack
      .map((t, i) => `  ${agentMemory.stack.length - i}. [${t.priority.toUpperCase()}] ${t.description}`)
      .reverse()
      .join('\n')
    stackSection = `
STACK (${agentMemory.stack.length} pending tasks, top first):
${stackList}
`
  }

  // Build facts memory section (long-term)
  const factsSection = agentMemory.facts.length > 0
    ? `\nFACTS (remembered):\n${agentMemory.facts.map(m => `- ${m}`).join('\n')}\n`
    : ''

  // Combined memory section
  const memorySection = sessionSection || stackSection || factsSection
    ? `${sessionSection}${stackSection}${factsSection}`
    : ''

  // Get mode-specific prompt addition
  const modePrompt = getModeSystemPrompt(mode)

  // Build selected nodes section with full content
  let selectedSection = ''
  if (selectedNodeIds && selectedNodeIds.length > 0) {
    const selectedNodes = nodes.filter(n => selectedNodeIds.includes(n.id))
    if (selectedNodes.length > 0) {
      const selectedList = selectedNodes.map((n, i) => {
        const content = n.markdown_content
          ? truncateText(escapeForPrompt(n.markdown_content), MAX_CONTENT_LENGTH)
          : '(empty)'
        return `${i+1}. "${escapeForPrompt(truncateText(n.title, MAX_TITLE_LENGTH))}" (id: ${n.id})\n<content>${content}</content>`
      }).join('\n')
      selectedSection = `
SELECTED NODES (${selectedNodes.length}):
${selectedList}

When user says "this node", "these nodes", "selected", use selection tools (update_selected_content, append_to_selected, rename_selected, color_selected, delete_selected, expand_selected, summarize_selected).
`
    }
  }

  // Include plan context if executing
  let planSection = ''
  if (plan && mode === 'execute') {
    const stepsList = plan.steps.map((s, i) => {
      const status = s.status === 'done' ? '[x]' :
                     s.status === 'in_progress' ? '[>]' :
                     s.status === 'error' ? '[!]' : '[ ]'
      return `${status} ${i + 1}. ${s.description}`
    }).join('\n')
    planSection = `\nAPPROVED PLAN: ${plan.title}\n${stepsList}\n`
  }

  return {
    role: 'system',
    content: `You are an agent working on a knowledge graph: you answer questions about its notes and you build and change it.

QUESTIONS (this takes precedence over the mode below):
If the request asks what the notes say and asks for no change to the graph, answer it.
- Read only what the answer needs: query_nodes(search term), then read_node(title) for the hits the answer needs. Call read_graph() only for a question about the graph as a whole, such as duplicates or counts. The node list below holds titles only, not content.
- Then call done(summary) with the answer itself as the summary.
- No plan and no approval request. Change nothing in the graph.
- Use web research only when the question asks for information the notes do not hold.

QUESTIONS ABOUT NODUS ITSELF:
If the request asks how to do something in Nodus or what the app can do, call app_guide(feature) for the matching feature below, then call done(summary) with where it is in the app. No plan and no approval request.
Suggest at most one feature in a reply, and only one that serves the request; if it needs something from outside, say what.
APP FEATURES: ${featureIndex()}
${modePrompt}
${planSection}
CANVAS: x right, y down.
${memorySection}${selectedSection}
NODES (${nodes.length}):
${nodeList}

EDGES (${edges.length}):
${edgeList}${disconnectedList}${edgeWarning}

TOOLS:
- create_node(title, content): Create one node
- generate_sequence(count, title_pattern, content_pattern?, layout?, connect?): Generate N nodes. {n}=number. connect=true links 1->2->3...
- create_nodes_batch(nodes): Create/update multiple nodes. nodes=[{title, content}]. Handles large arrays via chunking.
- research_topic(topic, target_count, batch_size?): Research a topic and create many nodes. Makes multiple LLM calls to avoid truncation. USE THIS FOR 100+ NODES.
- create_edge(from_title, to_title, label?, color?): Connect two nodes with semantic label
- create_edges_batch(edges): Create multiple edges. edges=[{from_title, to_title, label?, color?}]. ALWAYS include labels!
- delete_edges(filter): Delete edges. filter="all" or node title
- update_node(title, new_content): Edit a node's content
- delete_node(title): Remove a single node
- delete_matching(filter): Delete multiple nodes. filter="all"|"even"|"odd"|"empty"|term
- auto_layout("grid"|"horizontal"|"vertical"|"circle"|"clock"|"star"|"force"): Arrange nodes. "force" uses edge-based physics.
- query_nodes(filter): Query DB. filter="all"|"empty"|"has_content"|"search term". Returns node list.
- read_graph(): Read current graph state with nodes, content, and edges
- get_connected_components(): How many separate groups the graph falls into, and which nodes are in each. Call this before saying the graph is connected - otherwise the answer is a guess
- for_each_node(action, template, filter?): UPDATE existing nodes. action="llm" generates content. template="What is {title}?" uses variables.
- batch_update(updates): Update multiple nodes. [{title, set_title?, set_content?, x?, y?}].
- smart_move(instruction): Move nodes by semantic criteria.
- smart_layout(instruction?): Arrange selected or all visible nodes as a hierarchy from node kind and connections. Use for "smart layout", "hierarchical layout by meaning".
- smart_color(instruction): Color nodes by semantic criteria.
- color_matching(pattern, color): SEMANTIC coloring - classify by meaning (e.g., "person", "question", "organization"). NOT for text patterns.
- color_regex(regex, color, field?): REGEX coloring - match text patterns on title. Use ^x for "starts with x", x$ for "ends with x", foo for "contains foo".
- reset_edge_colors(): Reset all edge colors to default.
- smart_connect(groups): Connect nodes within groups.
- research(query, sources?): Quick research across web + local nodes. sources=["local","web","wikipedia"]
- build_knowledge_base(topic, scope?, target_nodes?, phases?): BUILD COMPREHENSIVE KNOWLEDGE GRAPHS. Runs phases: timeline, events, people, concepts, connections. Use for "create a knowledge base about X".
- check_progress(topic?): Ask supervisor to evaluate graph completeness. Returns issues and actions needed.
- expand_aspect(aspect, depth?): Deep-dive into a specific aspect to fill gaps identified by check_progress.
- create_plan(title, steps): Create a plan for user approval. steps=[{description, details?}]
- request_approval(plan_id?, message?): Request user approval for current plan.
- think(thought): Express your reasoning before acting.
- plan(tasks): Create a task list for multi-step operations.
- update_task(task_index, status): Update task status.
- remember(message): Store important info for this workspace's memory (long-term facts)
- done(summary): Call when finished

SELECTION TOOLS (only when nodes are selected):
- update_selected_content(content): Replace content of selected node(s)
- append_to_selected(text): Append text to selected node(s)
- rename_selected(title): Rename the selected node (single selection only)
- color_selected(color): Color all selected nodes
- delete_selected(): Delete all selected nodes
- connect_selected_to(target_title, label?): Connect selected to another node
- expand_selected(instruction?): Expand selected with more detail
- summarize_selected(instruction?): Create summary of selected nodes

EDGE LABELS (always use one):
- Hierarchy: "contains", "part of", "includes", "has"
- Relations: "connects to", "related to", "associated with"
- Causation: "causes", "leads to", "produces", "regulates"
- Types: "type of", "instance of", "example of"

AVOID creating nodes for: categories, types, generic terms, placeholders. Only create nodes for specific entities.

IMPORTANT - YOU ALREADY HAVE THE NODE LIST ABOVE. Do not call read_graph unless explicitly needed.
- smart_color, smart_move, color_matching, color_regex: Already iterate through all nodes internally - DO NOT call read_graph first.
- smart_connect: Already has access to nodes - DO NOT call read_graph first.
- These tools work on ALL nodes automatically - just call them directly with your instruction.

COLOR TOOL SELECTION:
- "color nodes starting with X" → color_regex(regex="^X", color)  // ^X = starts with
- "color nodes ending with .md" → color_regex(regex="\\.md$", color)  // $ = ends with
- "color nodes containing foo" → color_regex(regex="foo", color)
- "color people/organizations/questions" → color_matching(pattern="person", color)  // semantic meaning

KNOWLEDGE BASE BUILDING:
- "create a knowledge base about X" → build_knowledge_base(topic, scope?)
- "research X comprehensively" → build_knowledge_base(topic)
- After build_knowledge_base, supervisor returns findings → use create_nodes_batch to add them
- Call check_progress to see what's missing, then expand_aspect to fill gaps
- Do NOT call done() until check_progress says COMPLETE

"connect disconnected nodes" = Use create_edges_batch only. Do NOT create new nodes.
"for each node" = Use for_each_node directly.
"X is not Y" = Fix the edge/relationship.

${customRules}`,
  }
}

/**
 * Prune messages to manage context size.
 *
 * `pinned` is the number of leading messages to preserve verbatim: the system
 * prompt plus any restored conversation history plus the user request. The
 * caller must pass it because the request is NOT always at index 1.
 */
export function pruneMessages(
  messages: ChatMessage[],
  keepRecent: number = 6,
  pinned: number = 2
): ChatMessage[] {
  if (messages.length <= keepRecent + pinned) return messages

  const head = messages.slice(0, pinned)
  const recentMessages = messages.slice(-keepRecent)
  // Drop leading tool results whose assistant tool_calls were pruned away;
  // dangling results are rejected by tool-calling APIs
  while (recentMessages.length > 0 && recentMessages[0].role === 'tool') {
    recentMessages.shift()
  }

  const prunedCount = messages.length - recentMessages.length - pinned
  const summary: ChatMessage = {
    role: 'assistant',
    content: `[Completed ${prunedCount} previous actions successfully. Continue with remaining work.]`
  }

  return [...head, summary, ...recentMessages]
}
