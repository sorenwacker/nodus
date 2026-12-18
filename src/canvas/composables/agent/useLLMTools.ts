/**
 * LLM Tools Composable
 *
 * Handles tools that require LLM calls or complex state manipulation.
 * Uses extracted tool handlers from llm/tools/handlers/ where available.
 */

import type { Ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import type { Node } from '../../../types'
import { llmStorage } from '../../../lib/storage'
import type { AgentTask, AgentPlan } from '../../../llm/types'
import {
  batchClassifyForMove,
  batchClassifyForConnect,
} from '../../../llm/batchClassifier'
import { parentCandidates, layoutForest } from '../../layout/smartHierarchy'
import { orderKinds, chooseParents, type ParentChoice } from '../../../llm/hierarchyPlanner'
import {
  executeRegisteredTool,
  hasToolHandler,
  type ToolContext,
} from '../../../llm/tools/handlers'
import type { INodeStore } from '../../../llm/registry'

/**
 * LLM Queue interface (subset of llmQueue)
 */
import type { LLMQueueInterface } from '../../../llm/types'

// Re-exported for the composables that already import it from here
export type { LLMQueueInterface }

/**
 * Edge interface for LLM tools
 */
export interface LLMToolsEdge {
  id: string
  source_node_id: string
  target_node_id: string
  color?: string | null
}

/**
 * Node store interface for LLM tools
 * Uses getter functions for reactive data to ensure fresh values
 */
/**
 * What the agent's tools need from the store.
 *
 * Extends INodeStore, which is what the registry hands to every tool handler:
 * declaring a narrower shape here let the two drift, and a tool whose store
 * method was absent answered "not available in this context" while appearing
 * to be wired (PRODUCT_DESIGN.md > Tool reachability).
 */
export interface LLMToolsNodeStore extends INodeStore {
  getFilteredNodes: () => Node[]
  getFilteredEdges: () => LLMToolsEdge[]
  currentWorkspaceId?: string | null
  /** Selection-aware tools read this; see selectionTools.ts */
  selectedNodeIds?: string[]
  /** Required here: the colour tools this composable dispatches always use it */
  updateNodeColor: (id: string, color: string) => Promise<void>
}

/**
 * Themes store interface
 */
export interface ThemesStoreInterface {
  themes: Array<{
    id: string
    name: string
    display_name: string
    yaml_content: string
    is_builtin: number
  }>
  builtinThemes: Array<{ name: string }>
  customThemes: Array<{ name: string }>
  currentThemeName: string
  createTheme: (input: {
    name: string
    display_name: string
    yaml_content: string
  }) => Promise<{ id: string; name: string }>
  updateTheme: (input: {
    id: string
    yaml_content: string
    display_name: string
  }) => Promise<void>
  setTheme: (name: string) => void
}

/**
 * Plan state interface
 */
export interface PlanStateInterface {
  currentPlan: Ref<AgentPlan | null>
  createPlan: (
    title: string,
    steps: Array<{ description: string; details?: string }>
  ) => AgentPlan
  requestApproval: () => boolean
}

/**
 * Memory storage interface
 */
export interface MemoryStorageInterface {
  addMemory: (workspaceId: string, message: string) => void
}

/**
 * Agent memory storage interface (session + stack)
 */
export interface AgentMemoryStorageInterface {
  getSession: (workspaceId: string) => import('../../../llm/types').SessionMemory | null
  setSession: (workspaceId: string, session: import('../../../llm/types').SessionMemory) => void
  clearSession: (workspaceId: string) => void
  updateProgress: (workspaceId: string, progress: number, completedAction?: string) => void
  getStack: (workspaceId: string) => import('../../../llm/types').StackTask[]
  pushTask: (workspaceId: string, task: Omit<import('../../../llm/types').StackTask, 'id' | 'created_at'>) => import('../../../llm/types').StackTask
  popTask: (workspaceId: string) => import('../../../llm/types').StackTask | null
  peekTask: (workspaceId: string) => import('../../../llm/types').StackTask | null
  clearStack: (workspaceId: string) => void
}

/**
 * Context for LLM tools
 */
export interface LLMToolsContext {
  llmQueue: LLMQueueInterface
  callOllama: (prompt: string, system?: string) => Promise<string>
  store: LLMToolsNodeStore
  themesStore: ThemesStoreInterface
  planState: PlanStateInterface
  tasks: Ref<AgentTask[]>
  /**
   * The task list the panel shows. The tools update this so progress is
   * visible; the ref above remains for the prompt context the model sees.
   */
  agentTasksStore?: {
    setTasks: (tasks: Array<{ description: string; details?: string }>) => void
    updateTaskStatus: (index: number, status: 'pending' | 'in_progress' | 'done' | 'error') => boolean
    readonly tasks: ReadonlyArray<{ description: string }>
  }
  memoryStorage: MemoryStorageInterface
  agentMemoryStorage: AgentMemoryStorageInterface
  log: (msg: string) => void
  pushContentUndo: (id: string, content: string | null, title: string) => void
  /** Record several nodes' content as one undo step, for a batch rewrite */
  pushContentsUndo?: (
    entries: Array<{ nodeId: string; content: string | null; title: string }>
  ) => void
  isRunning?: Ref<boolean>  // Optional: allows tools to check if agent was stopped
}

/**
 * LLM Tools composable
 */
export function useLLMTools(ctx: LLMToolsContext) {
  const { llmQueue, callOllama, store, themesStore, planState, tasks, agentTasksStore, memoryStorage, agentMemoryStorage, log, pushContentUndo, pushContentsUndo, isRunning } = ctx

  /** Check if agent was stopped */
  function isCancelled(): boolean {
    return isRunning?.value === false
  }

  /**
   * Execute an LLM-dependent tool
   * Returns result string or null if tool not handled
   */
  /**
   * Execute an LLM-dependent tool. These tools move nodes and add edges and
   * write no content, so they have no content undo step to join.
   */
  async function executeLLMTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<string | null> {
    // Check if tool has an extracted handler in the registry
    if (hasToolHandler(name)) {
      const toolCtx: ToolContext = {
        llmQueue,
        callOllama,
        store,
        themesStore,
        planState,
        tasks,
        memoryStorage,
        agentMemoryStorage,
        log,
        pushContentUndo,
        pushContentsUndo,
        isCancelled,
      }
      return executeRegisteredTool(name, args, toolCtx)
    }

    // Handle remaining tools that haven't been extracted yet
    switch (name) {
      case 'smart_move': {
        const nodes = store.getFilteredNodes()
        if (nodes.length === 0) return 'No nodes to move'
        const instruction = (args.instruction as string) || ''
        log(`> Smart move: ${nodes.length} nodes (batch classification)`)

        // Use batch classification instead of per-node LLM calls
        const nodeClassifications = await batchClassifyForMove(
          nodes.map(n => ({ id: n.id, title: n.title, markdown_content: n.markdown_content })),
          instruction,
          llmQueue,
          { log, isCancelled }
        )

        if (isCancelled()) return 'Stopped during classification; no node was moved'

        // Only classified nodes: one the model did not place stays where it is
        const groups: Map<string, typeof nodes> = new Map()
        for (const node of nodes) {
          const group = nodeClassifications.get(node.id)
          if (!group) continue
          if (!groups.has(group)) groups.set(group, [])
          groups.get(group)!.push(node)
        }

        // Position nodes by group
        let moved = 0
        const spacing = 250
        let groupX = 100
        for (const [, groupNodes] of groups) {
          for (let i = 0; i < groupNodes.length; i++) {
            await store.updateNodePosition(groupNodes[i].id, groupX, 100 + i * 180)
            moved++
          }
          groupX += spacing
        }
        return `Moved ${moved} nodes into ${groups.size} groups`
      }

      case 'smart_layout': {
        const visible = store.getFilteredNodes()
        const selected = new Set(store.selectedNodeIds ?? [])
        const nodes = selected.size > 0 ? visible.filter(n => selected.has(n.id)) : visible
        if (nodes.length === 0) return 'No nodes to arrange'
        log(`> Smart layout: ${nodes.length} nodes`)
        const instruction = (args.instruction as string) || ''
        const items = nodes.map(n => ({
          id: n.id, title: n.title, kind: n.node_type || 'note', width: n.width || 200, height: n.height || 120,
        }))
        const titleOf = new Map(items.map(n => [n.id, n.title]))

        let parents: Map<string, string>
        try {
          const examples = new Map<string, string[]>()
          for (const n of items) examples.set(n.kind, [...(examples.get(n.kind) ?? []), n.title])
          const kindOrder = await orderKinds(
            [...examples].map(([kind, titles]) => ({ kind, examples: titles })), instruction, llmQueue, log
          )
          const candidates = parentCandidates(items, store.getFilteredEdges(), kindOrder)
          parents = new Map()
          const open: ParentChoice[] = []
          for (const [id, options] of candidates) {
            if (options.length === 1) parents.set(id, options[0])
            else if (options.length > 1) {
              open.push({ id, title: titleOf.get(id)!, candidates: options.slice(0, 26).map(o => ({ id: o, title: titleOf.get(o)! })) })
            }
          }
          log(`> ${parents.size} parents from the graph, ${open.length} for the model`)
          for (const [id, parent] of await chooseParents(open, instruction, llmQueue, log)) parents.set(id, parent)
        } catch (e) {
          // The canvas button discards the return value; the log is where a
          // failure must show
          const failure = `Smart layout failed, nothing was moved: ${e instanceof Error ? e.message : e}`
          log(`> ${failure}`)
          return failure
        }

        const origin = {
          x: Math.min(...nodes.map(n => n.canvas_x)),
          y: Math.min(...nodes.map(n => n.canvas_y)),
        }
        const positions = layoutForest(items, parents, origin)
        await Promise.all([...positions].map(([id, p]) => store.updateNodePosition(id, p.x, p.y)))
        const roots = new Set(items.filter(n => !parents.has(n.id) && [...parents.values()].includes(n.id)).map(n => n.id))
        const summary = `Arranged ${positions.size} nodes in ${roots.size} trees`
        log(`> ${summary}`)
        return summary
      }

      case 'smart_connect': {
        const nodes = store.getFilteredNodes()
        if (nodes.length < 2) return 'Need at least 2 nodes'
        const groupsArg = (args.groups as string) || ''
        log(`> Smart connect: ${nodes.length} nodes (batch classification)`)

        // Use batch classification instead of per-node LLM calls
        const nodeClassifications = await batchClassifyForConnect(
          nodes.map(n => ({ id: n.id, title: n.title, markdown_content: n.markdown_content })),
          groupsArg,
          llmQueue,
          { log, isCancelled }
        )

        if (isCancelled()) return 'Stopped during classification; no edge was created'

        // Only classified nodes. Unclassified ones were grouped as "other" and
        // chained together, so a stop or an empty groups argument linked the
        // whole graph in one line
        const groupedNodes = new Map<string, string[]>()
        for (const node of nodes) {
          const group = nodeClassifications.get(node.id)
          if (!group) continue
          if (!groupedNodes.has(group)) groupedNodes.set(group, [])
          groupedNodes.get(group)!.push(node.id)
        }

        // Create edges within groups
        let edgeCount = 0
        for (const [, ids] of groupedNodes) {
          for (let i = 0; i < ids.length - 1; i++) {
            await store.createEdge({ source_node_id: ids[i], target_node_id: ids[i + 1] })
            edgeCount++
          }
        }
        return `Created ${edgeCount} edges in ${groupedNodes.size} groups`
      }

      // Color handlers (smart_color, color_matching, color_regex, reset_edge_colors)
      // are now handled by the tool registry above

      case 'web_search': {
        const query = (args.query as string) || ''
        log(`> Web search: "${query}"`)
        try {
          const apiKey = llmStorage.getSearchApiKey()

          if (!apiKey) {
            log('> Web search: No API key')
            return 'Web search requires Tavily API key in Settings'
          }

          const results = await invoke<Array<{ title: string; url: string; content: string }>>(
            'web_search',
            { query, apiKey }
          )

          log(`> Web search: Found ${results.length} results`)

          if (results.length === 0) {
            return `No web results for "${query}"`
          }

          const formatted = results
            .map((r, i) => `${i + 1}. **${r.title}**\n${r.content}\n[${r.url}]`)
            .join('\n\n')

          return `## Web Search: "${query}"\n\n${formatted}`
        } catch (e) {
          log(`> Web search failed: ${e}`)
          return `Web search failed: ${e}`
        }
      }

      // Theme handlers (create_theme, update_theme, apply_theme, list_themes)
      // are now handled by the tool registry above

      case 'plan': {
        let parsedArgs = args
        if (typeof args === 'string') {
          try {
            parsedArgs = JSON.parse(args)
          } catch {
            parsedArgs = {}
          }
        }
        const taskList = (parsedArgs.tasks as string[]) || []
        if (!Array.isArray(taskList) || taskList.length === 0) return 'No tasks provided'

        // Written to the store the task panel reads. Two lists existed - this
        // ref and the store - so a plan set one and these tools the other, and
        // the panel showed a list that never moved
        // (PRODUCT_DESIGN.md > Showing agent progress)
        agentTasksStore?.setTasks(taskList.map((t: string) => ({ description: t })))
        tasks.value = taskList.map((t: string, i: number) => ({
          id: `task-${i}`,
          description: t,
          status: 'pending' as const,
        }))

        log('--- PLAN ---')
        taskList.forEach((t: string, i: number) => {
          log(`[ ] ${i + 1}. ${t}`)
        })
        log('------------')

        return `Created plan with ${taskList.length} tasks`
      }

      case 'update_task': {
        let parsedArgs = args
        if (typeof args === 'string') {
          try {
            parsedArgs = JSON.parse(args)
          } catch {
            parsedArgs = {}
          }
        }
        const taskIndex = (parsedArgs.task_index as number) ?? -1
        const status = (parsedArgs.status as string) || 'done'

        // The store the panel reads decides which steps exist. The index was
        // checked against the tasks ref, which every run empties and approving
        // a plan never fills, so every step of an approved plan was refused
        // (PRODUCT_DESIGN.md > Showing agent progress)
        const inPanel = agentTasksStore?.updateTaskStatus(
          taskIndex,
          status === 'done' ? 'done' : status === 'failed' ? 'error' : 'in_progress'
        ) ?? false
        const task = tasks.value[taskIndex]
        if (!inPanel && !task) {
          return `Invalid task index: ${taskIndex}`
        }
        if (task) task.status = status === 'done' ? 'done' : status === 'failed' ? 'error' : 'running'

        const description = agentTasksStore?.tasks[taskIndex]?.description ?? task?.description
        const statusIcon = status === 'done' ? '[x]' : status === 'failed' ? '[!]' : '[>]'
        log(`${statusIcon} Task ${taskIndex + 1}: ${description} -> ${status}`)

        return `Task ${taskIndex + 1} (${description}) is ${status}`
      }

      // Memory handlers (remember, set_goal, update_progress, complete_goal)
      // and stack handlers (push_task, pop_task, peek_stack, clear_stack)
      // are now handled by the tool registry above

      default:
        return null
    }
  }

  return {
    executeLLMTool,
  }
}

export type UseLLMToolsReturn = ReturnType<typeof useLLMTools>
