import { ref, nextTick, type Ref } from 'vue'

export interface UseStorylineNavigationOptions {
  contentRef: Ref<HTMLElement | null>
  nodeCount: () => number
  onClose: () => void
}

/**
 * Handles navigation within the storyline reader.
 * Provides functions for navigating between nodes and keyboard shortcuts; the
 * section being read is tracked by the reader's scroll observer.
 */
export function useStorylineNavigation(options: UseStorylineNavigationOptions) {
  const { contentRef, nodeCount, onClose } = options

  const activeNodeIndex = ref(0)

  function goToNode(index: number) {
    activeNodeIndex.value = index
    nextTick(() => {
      const section = document.getElementById(`node-${index}`)
      const container = contentRef.value
      if (!section || !container) return
      // Scroll the content pane only. scrollIntoView walks every scroll
      // container up the tree - the reader body and overlay among them - and
      // nudging those shifts the header bar out of view
      const top =
        section.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop
      container.scrollTo({ top, behavior: 'smooth' })
    })
  }

  function goToPrevious() {
    if (activeNodeIndex.value > 0) {
      goToNode(activeNodeIndex.value - 1)
    }
  }

  function goToNext() {
    if (activeNodeIndex.value < nodeCount() - 1) {
      goToNode(activeNodeIndex.value + 1)
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    // Don't capture keyboard events when user is typing in an input/textarea
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
      return
    }

    switch (e.key) {
      case 'Escape':
        onClose()
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault()
        goToPrevious()
        break
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault()
        goToNext()
        break
    }
  }

  function setupKeyboardListeners() {
    window.addEventListener('keydown', handleKeydown)
  }

  function cleanupKeyboardListeners() {
    window.removeEventListener('keydown', handleKeydown)
  }

  return {
    activeNodeIndex,
    goToNode,
    goToPrevious,
    goToNext,
    handleKeydown,
    setupKeyboardListeners,
    cleanupKeyboardListeners,
  }
}
