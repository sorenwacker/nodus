/**
 * usePointerReorder - pointer-based drag reordering of a vertical list
 *
 * The one reorder mechanism shared by storyline node lists and the storyline
 * overview itself. Pointer-based rather than HTML5 drag-drop because the
 * latter is unreliable in WebKit: a drag starts after 5px of movement (so
 * plain clicks pass through), items are hit-tested under the pointer, and a
 * completed drag reports the from/to indices.
 */
import { ref } from 'vue'

export interface PointerReorderOptions {
  /** CSS selector matching one reorderable item */
  itemSelector: string
  /** CSS selector of the list container; a drag stays within the list it started in */
  containerSelector: string
  /** Called after a completed drag with the source and target item indices */
  onReorder: (fromIndex: number, toIndex: number) => void
  /** Elements that must not start a drag (default: buttons and inputs) */
  ignoreSelector?: string
  /** The slot after the last item: dropping there moves the item to the end */
  endSelector?: string
}

/**
 * Move a list element from one index to another, returning a new array.
 * The target is the index the element is inserted before; the list length
 * means the end.
 */
export function moveItem<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  const copy = [...list]
  const [removed] = copy.splice(fromIndex, 1)
  // Adjust the target when moving down (an element before it was removed)
  const adjusted = toIndex > fromIndex ? toIndex - 1 : toIndex
  copy.splice(adjusted, 0, removed)
  return copy
}

export function usePointerReorder(options: PointerReorderOptions) {
  const { itemSelector, containerSelector, endSelector, onReorder } = options
  const ignoreSelector = options.ignoreSelector ?? 'button, input, textarea'

  const draggingIndex = ref<number | null>(null)
  const dragOverIndex = ref<number | null>(null)

  let pointerStartY = 0
  let isDragging = false
  let container: Element | null = null

  /** The items of the list the drag started in: other lists on screen number their items from 0 too */
  function items(): Element[] {
    if (!container) return []
    return Array.from(container.querySelectorAll(itemSelector))
      .filter(item => item.closest(containerSelector) === container)
  }

  function onPointerDown(e: PointerEvent, index: number) {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest(ignoreSelector)) return

    // Prevent text selection while possibly dragging. No pointer capture:
    // capturing retargets the derived click to the captured element, which
    // silently kills click handlers on the item's children (e.g. a row
    // opening the reader). The document listeners track the drag instead.
    e.preventDefault()

    container = (e.target as HTMLElement).closest(containerSelector)
    draggingIndex.value = index
    pointerStartY = e.clientY
    isDragging = false

    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('pointerup', onPointerUp)
    // Touch and pen gestures are often torn down with pointercancel rather than
    // pointerup - the browser reclaiming the gesture, a palm landing, the
    // window losing focus. Listening only for pointerup left the body class
    // below applied for the rest of the session, and it suppresses text
    // selection across the whole application with !important: no selecting in
    // the reader, none in the fullscreen editor, until a reload.
    document.addEventListener('pointercancel', endDrag)
  }

  /** Suppress selection only once this is really a drag, not on every press. */
  function beginDragging() {
    isDragging = true
    document.body.classList.add('storyline-dragging')
  }

  function endDrag() {
    document.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerup', onPointerUp)
    document.removeEventListener('pointercancel', endDrag)
    document.body.classList.remove('storyline-dragging')
    draggingIndex.value = null
    dragOverIndex.value = null
    isDragging = false
    container = null
  }

  function onPointerMove(e: PointerEvent) {
    if (draggingIndex.value === null) return

    if (Math.abs(e.clientY - pointerStartY) > 5) {
      beginDragging()
    }
    if (!isDragging) return

    const under = document.elementsFromPoint(e.clientX, e.clientY)
    const hoverIndex = targetIndex(under)
    if (hoverIndex !== null) {
      dragOverIndex.value = changesOrder(draggingIndex.value, hoverIndex) ? hoverIndex : null
    }
  }

  /** Inserting an item before itself or before the next item leaves the order as it is */
  function changesOrder(fromIndex: number, toIndex: number): boolean {
    return toIndex !== fromIndex && toIndex !== fromIndex + 1
  }

  /** The index an item would be inserted before, from the elements under the pointer */
  function targetIndex(under: Element[]): number | null {
    const listItems = items()
    const item = under.find(el => el.matches(itemSelector))
    if (item) {
      const index = listItems.indexOf(item)
      return index === -1 ? null : index
    }
    const end = endSelector ? under.find(el => el.matches(endSelector)) : undefined
    if (end && end.closest(containerSelector) === container) return listItems.length
    return null
  }

  function onPointerUp() {
    const fromIndex = draggingIndex.value
    const toIndex = dragOverIndex.value
    const wasDragging = isDragging
    endDrag()

    if (fromIndex === null) return
    if (wasDragging && toIndex !== null && changesOrder(fromIndex, toIndex)) {
      onReorder(fromIndex, toIndex)
    }
  }

  return {
    draggingIndex,
    dragOverIndex,
    onPointerDown,
  }
}
