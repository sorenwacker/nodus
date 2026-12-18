/**
 * Recording undo steps where the writes happen.
 *
 * Undo used to be opt-in at every call site: each writer had to remember to
 * call `pushContentUndo` before changing content. Writers kept forgetting - the
 * batch tools recorded nothing, the inline date editor recorded nothing, and an
 * agent rewriting a node recorded nothing - and each omission was found only
 * when a user pressed undo and nothing happened.
 *
 * The store is the one place every write passes through, so recording belongs
 * here. A caller cannot opt in, and therefore cannot forget
 * (PRODUCT_DESIGN.md > Recording an undo step).
 */

export interface ContentEntry {
  nodeId: string
  content: string | null
  title: string
}

/** What the recorder needs from the undo stack. */
export interface UndoSink {
  /** Record several nodes' prior content as one step */
  pushContentsUndo: (entries: ContentEntry[]) => void
}

let sink: UndoSink | null = null

/**
 * The writes of one action, recorded as one undo step when the action ends.
 *
 * A group is handed to the writes that belong to it. It was module state, a
 * depth counter: while any group waited - on a model, or on the backend - every
 * write from anywhere joined it, so the user typing in another card during an
 * agent run lost their own undo step, and undoing the run reverted their typing.
 */
export class UndoGroup {
  readonly entries: ContentEntry[] = []
  /** Ids already recorded, so a node's state from before the group wins */
  private readonly ids = new Set<string>()

  record(entry: ContentEntry): void {
    if (this.ids.has(entry.nodeId)) return
    this.ids.add(entry.nodeId)
    this.entries.push(entry)
  }
}

/**
 * Supply the undo stack. Called once when the application composes its stores;
 * without it, recording is a no-op and undo does nothing - which is why this
 * has a gate rather than a warning.
 */
export function setUndoSink(next: UndoSink | null): void {
  sink = next
}

/**
 * Record a node's state before it is changed.
 *
 * Call with the values as they are NOW, before writing. Given a group, the
 * entry joins it, and the first recording for a node wins, because that is the
 * state undo must return to however many times the group writes the node.
 * Without one, the write is a step of its own.
 */
export function recordContentBefore(entry: ContentEntry, group?: UndoGroup): void {
  if (!sink) return
  if (group) group.record(entry)
  else sink.pushContentsUndo([entry])
}

/**
 * Run `work` so that every content change it makes with the group it is given
 * is one undo step.
 *
 * Given `within`, the work joins that group instead, so an operation that
 * groups its own writes still produces a single step when it is part of a
 * larger action.
 */
export async function asOneUndoStep<T>(
  work: (group: UndoGroup) => Promise<T>,
  within?: UndoGroup
): Promise<T> {
  if (within) return work(within)
  const group = new UndoGroup()
  try {
    return await work(group)
  } finally {
    if (group.entries.length > 0) sink?.pushContentsUndo(group.entries)
  }
}
