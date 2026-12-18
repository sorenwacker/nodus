/**
 * How the agent runs one tool call: the registry tools first, then the marker
 * actions a tool result can ask for, then the model-driven tools.
 *
 * One tool call is one undo step. The step is made here and handed to the
 * call's tool context and to its marker actions, whose writes join it; a
 * write not handed it - the user typing meanwhile - is a step of its own
 * (PRODUCT_DESIGN.md > Recording an undo step). Marker actions write after
 * the tool has returned, and registry tools were run outside any step, so a
 * tool rewriting three hundred nodes left three hundred steps.
 */
import { asOneUndoStep, type UndoGroup } from '../../../stores/nodes/undoRecorder'
import type { ToolContext } from '../../../llm/registry'

export interface AgentToolDispatchDeps {
  /** The tool context for one call, its writes bound to the call's step */
  buildContext: (undoGroup: UndoGroup) => ToolContext
  executeTool: (name: string, args: Record<string, unknown>, ctx: ToolContext) => Promise<string>
  handleMarker: (result: string, undoGroup: UndoGroup) => Promise<string | null>
  /** Model-driven tools; they move nodes and add edges and write no content */
  executeLLMTool: (name: string, args: Record<string, unknown>) => Promise<string | null>
}

export function agentToolDispatch(deps: AgentToolDispatchDeps) {
  async function run(name: string, args: Record<string, unknown>, undoGroup: UndoGroup): Promise<string> {
    const result = await deps.executeTool(name, args, deps.buildContext(undoGroup))

    const markerResult = await deps.handleMarker(result, undoGroup)
    if (markerResult !== null) return markerResult

    if (!result.startsWith('__UNHANDLED__:')) return result

    return (await deps.executeLLMTool(name, args)) ?? `Unknown tool: ${name}`
  }

  return (name: string, args: Record<string, unknown>): Promise<string> =>
    asOneUndoStep(undoGroup => run(name, args, undoGroup))
}
