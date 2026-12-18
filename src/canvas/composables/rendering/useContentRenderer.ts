/**
 * Content renderer composable for canvas nodes
 *
 * Delegates to MarkdownRenderService for consistent rendering across all views.
 * Manages node-specific caching and watchers for the canvas.
 */
import { ref, watch, nextTick } from 'vue'
import {
  renderMarkdown as serviceRenderMarkdown,
  renderPendingMath,
  renderPendingMermaid,
  reinitializeMermaid,
  type RenderOptions,
} from '../../../services/MarkdownRenderService'
import type { Node } from '../../../types'
import { capForCard, previewForCard } from '../../../lib/cardPreview'

export interface UseContentRendererOptions {
  getFilteredNodes: () => Node[]
  /**
   * Nodes the viewport shows. Rendering markdown for the whole workspace costs
   * about half a millisecond per node in one synchronous burst, spent on nodes
   * nobody is looking at (PRODUCT_DESIGN.md > Rendering node content).
   */
  getRenderableNodes?: () => Node[]
  /** The user's font scale: larger text fits less of a document on a card. */
  getFontScale?: () => number
  debounceMs?: number
}

export function useContentRenderer(options: UseContentRendererOptions) {
  const { getFilteredNodes, getFontScale, debounceMs = 50 } = options
  // Falls back to the whole workspace when no viewport set is supplied
  const renderableNodes = options.getRenderableNodes ?? getFilteredNodes

  // Local markdown cache (content hash -> rendered HTML)
  const markdownCache = new Map<string, string>()

  // Pre-rendered HTML cache for each node
  const nodeRenderedContent = ref<Record<string, string>>({})
  const nodeContentHashes = new Map<string, string>()

  // Debounce timer
  let markdownRenderTimer: ReturnType<typeof setTimeout> | null = null

  // Track nodes that contain mermaid blocks
  const nodesWithMermaid = new Set<string>()
  let lastMermaidCode = ''

  /**
   * Render markdown to HTML using the unified service
   */
  function renderMarkdown(content: string | null): string {
    if (!content) return ''

    // Check local cache first
    if (markdownCache.has(content)) {
      return markdownCache.get(content)!
    }

    // Build wikilink checker from current nodes
    const wikilinkExists = (target: string): boolean => {
      const nodes = getFilteredNodes()
      const targetLower = target.toLowerCase()
      // wikilink-target: uses '/' on every platform
      const pathParts = target.split('/')
      const targetWithoutPath = pathParts[pathParts.length - 1]

      // 1. Exact title match
      if (nodes.some(n => n.title.toLowerCase() === targetLower)) return true

      // 2. File path match
      if (nodes.some(n => n.file_path?.toLowerCase().includes(targetLower))) return true

      // 3. Filename-only match
      return nodes.some(n => n.title.toLowerCase() === targetWithoutPath.toLowerCase())
    }

    const renderOptions: RenderOptions = { wikilinkExists }
    const html = serviceRenderMarkdown(content, renderOptions)

    // Cache the result (limit size)
    if (markdownCache.size > 2000) {
      const firstKey = markdownCache.keys().next().value
      if (firstKey) markdownCache.delete(firstKey)
    }
    markdownCache.set(content, html)

    return html
  }

  /**
   * Render pending math expressions in the DOM
   */
  async function renderTypstMath() {
    await renderPendingMath()
  }

  /**
   * Render pending mermaid diagrams in the DOM
   */
  async function renderMermaidDiagrams() {
    await renderPendingMermaid()
  }

  /**
   * Render a card's content: the leading portion only, with a marker when the
   * text continues. The full document renders in the fullscreen view and the
   * reader (PRODUCT_DESIGN.md > Rendering node content).
   */
  function renderCardMarkdown(
    content: string | null | undefined,
    node?: { width?: number; height?: number }
  ): string {
    const { text, truncated } = previewForCard(
      content,
      capForCard(node?.width, node?.height, getFontScale?.() ?? 1)
    )
    const html = renderMarkdown(text)
    return truncated ? `${html}<p class="content-continues">...</p>` : html
  }

  /**
   * Update rendered content for all visible nodes
   */
  function updateRenderedContent() {
    if (markdownRenderTimer) clearTimeout(markdownRenderTimer)
    markdownRenderTimer = setTimeout(() => {
      const fontScale = getFontScale?.() ?? 1
      const result = { ...nodeRenderedContent.value }
      let changed = false

      // Eviction is keyed to whether a node still exists, not to whether it is
      // on screen: dropping the cache when a node scrolls away would make it
      // re-render every time it returns
      const existingIds = new Set(getFilteredNodes().map(n => n.id))

      for (const node of renderableNodes()) {
        // The size and the font scale are part of the key: the cap is derived
        // from them, so a resized card must render again to fill the space it
        // just gained
        const contentKey = `${node.width ?? ''}x${node.height ?? ''}@${fontScale}:${node.markdown_content || ''}`
        const prevHash = nodeContentHashes.get(node.id)

        // Only re-render if content actually changed
        if (prevHash !== contentKey) {
          result[node.id] = renderCardMarkdown(node.markdown_content, node)
          nodeContentHashes.set(node.id, contentKey)
          changed = true
        } else if (!result[node.id]) {
          // New node, render it
          result[node.id] = renderCardMarkdown(node.markdown_content, node)
          nodeContentHashes.set(node.id, contentKey)
          changed = true
        }
      }

      // Clean up removed nodes
      for (const id of nodeContentHashes.keys()) {
        if (!existingIds.has(id)) {
          nodeContentHashes.delete(id)
          delete result[id]
          changed = true
        }
      }

      if (changed) {
        nodeRenderedContent.value = result
        // Render pending content after DOM updates
        nextTick(async () => {
          await renderTypstMath()
          await renderMermaidDiagrams()
        })
      }
    }, debounceMs)
  }

  /**
   * Clear all caches
   */
  function clearCaches() {
    markdownCache.clear()
    nodeContentHashes.clear()
    nodeRenderedContent.value = {}
  }

  /**
   * Render a single node's content
   */
  function renderSingleNode(nodeId: string, content: string | null) {
    nodeRenderedContent.value = {
      ...nodeRenderedContent.value,
      // Same map the cards read, so the same cap applies
      [nodeId]: renderCardMarkdown(content),
    }
    // Render pending content after DOM updates
    nextTick(async () => {
      await renderTypstMath()
      await renderMermaidDiagrams()
    })
  }

  /**
   * Setup watchers for node changes
   */
  function setupWatchers() {
    // Everything a card's rendering depends on: its text, its size and the
    // font scale. A sum of text lengths missed an edit that kept the length,
    // a resize and a font-scale change. The per-card key in
    // updateRenderedContent decides which cards actually render again. The
    // fields are read, not joined: reading them is what the watcher tracks,
    // and copying every card's text into a key would cost its length
    watch(
      () => [getFontScale?.() ?? 1, ...renderableNodes().flatMap(n => [n.id, n.width, n.height, n.markdown_content])],
      updateRenderedContent,
      { immediate: true }
    )

    // Watch for mermaid content changes
    watch(
      () => {
        const nodes = getFilteredNodes()
        const mermaidBlocks: string[] = []

        for (const node of nodes) {
          const content = node.markdown_content || ''
          const hasMermaid = content.includes('```mermaid')

          if (hasMermaid) {
            nodesWithMermaid.add(node.id)
            const matches = content.match(/```mermaid[\s\S]*?```/g)
            if (matches) {
              mermaidBlocks.push(...matches)
            }
          } else if (nodesWithMermaid.has(node.id)) {
            nodesWithMermaid.delete(node.id)
          }
        }

        // Clean up deleted nodes
        const nodeIds = new Set(nodes.map(n => n.id))
        for (const id of nodesWithMermaid) {
          if (!nodeIds.has(id)) {
            nodesWithMermaid.delete(id)
          }
        }

        return mermaidBlocks.join('|||')
      },
      newMermaidCode => {
        if (newMermaidCode && newMermaidCode !== lastMermaidCode) {
          lastMermaidCode = newMermaidCode
          setTimeout(renderMermaidDiagrams, 100)
        }
      }
    )
  }

  return {
    // State
    nodeRenderedContent,

    // Methods
    renderMarkdown,
    renderCardMarkdown,
    renderTypstMath,
    renderMermaidDiagrams,
    updateRenderedContent,
    clearCaches,
    renderSingleNode,
    setupWatchers,
    reinitializeMermaid,
  }
}
