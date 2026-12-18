/**
 * The nodes an agent run's prompt names, read when the prompt is built.
 *
 * While a run is in progress that is the selection captured when it started,
 * the nodes its selection tools act on, so the prompt and the tools name the
 * same nodes. The prompt for an approved plan was rebuilt from the live
 * selection, so a node clicked while the approval dialog was open was listed
 * as selected while the tools wrote to others
 * (PRODUCT_DESIGN.md > What the agent acts on).
 */

/** The nodes among `nodes` that `ids` names, or all of them when it names none */
export function nodesInScope<T extends { id: string }>(nodes: T[], ids: readonly string[]): T[] {
  return ids.length > 0 ? nodes.filter(n => ids.includes(n.id)) : nodes
}

export interface AgentRunScopeDeps<T extends { id: string }> {
  getNodes: () => T[]
  getLiveSelection: () => readonly string[]
  /** The selection captured when the run started, or null between runs */
  getRunSelection: () => readonly string[] | null
}

export function agentRunScope<T extends { id: string }>(deps: AgentRunScopeDeps<T>) {
  const selection = () => deps.getRunSelection() ?? deps.getLiveSelection()
  return {
    selectedNodeIds: () => [...selection()],
    filteredNodes: () => nodesInScope(deps.getNodes(), selection()),
  }
}
