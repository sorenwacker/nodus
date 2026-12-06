<script setup lang="ts">
/**
 * The page "Print to PDF" prints: the printed cards and their edges as the
 * canvas draws them, at full size (PRODUCT_DESIGN.md > Printing the canvas).
 *
 * Laid out off screen, so diagrams measure their text as on the canvas, alone
 * in the window when printing, and over the window while an export captures
 * it (PRODUCT_DESIGN.md > Exporting the canvas as PNG or PDF).
 */
import CanvasNodeCard from './CanvasNodeCard.vue'
import CanvasEdgesSVG from './CanvasEdgesSVG.vue'
import type { Node } from '../../types'
import type { VisibleEdgeLine } from '../composables/edges/useEdgeVisibility'

defineProps<{
  nodes: Node[]
  edges: VisibleEdgeLine[]
  page: { left: number; top: number; width: number; height: number }
  cardStyle: (node: Node) => Record<string, string>
  renderedContent: Record<string, string>
  currentTheme: string
  edgeStrokeWidth: number
  edgeLabelSize: number
  highlightColor: string
  showThumbnail: boolean
  thumbnails: Record<string, string | null | undefined>
  /** Shown over the window while an export captures it */
  capturing: boolean
}>()
</script>

<template>
  <Teleport to="body">
    <div v-if="nodes.length > 0" id="nodus-print" :class="{ capturing }">
      <!-- One SVG drawing, so whatever paper the print dialog uses scales the
           whole page to fit, keeping its proportions -->
      <svg
        class="print-page"
        :viewBox="`0 0 ${page.width} ${page.height}`"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
      >
        <foreignObject x="0" y="0" :width="page.width" :height="page.height">
          <div class="print-content" :style="{ transform: `translate(${-page.left}px, ${-page.top}px)` }">
            <CanvasEdgesSVG
              :edges="edges"
              :simplified="false"
              :edge-stroke-width="edgeStrokeWidth"
              :edge-label-size="edgeLabelSize"
              :zoom="1"
              :edge-label-zoom-threshold="0"
              :lasso-points="[]"
              :is-lasso-selecting="false"
              :current-theme="currentTheme"
              :highlight-color="highlightColor"
              :is-creating-edge="false"
              :edge-preview-start="null"
              :edge-preview-end="{ x: 0, y: 0 }"
            />
            <div class="nodes-layer" style="--node-border-width: 2px">
              <CanvasNodeCard
                v-for="node in nodes"
                :key="node.id"
                :node="node"
                :style="cardStyle(node)"
                :is-selected="false"
                :is-dragging="false"
                :is-resizing="false"
                :is-editing="false"
                :is-collapsed="false"
                :is-neighborhood-mode="false"
                :is-neighborhood-focus="false"
                :is-neighbor-highlighted="false"
                :show-thumbnail="showThumbnail"
                :thumbnail-src="thumbnails[node.id]"
                :rendered-content="renderedContent[node.id] || ''"
                :editing-title-id="null"
                edit-title=""
                edit-content=""
                :show-node-search="false"
                node-search-query=""
                :node-search-match-count="0"
                :node-search-index="0"
              />
            </div>
          </div>
        </foreignObject>
      </svg>
    </div>
  </Teleport>
</template>

<style>
#nodus-print {
  background: var(--bg-canvas);
  overflow: hidden;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

#nodus-print .print-page {
  display: block;
  overflow: visible;
}

/* The canvas fades a card in from transparent; these appear the moment the
   page is printed, out of sight, where the fade may never run */
#nodus-print .node-card {
  animation: none;
  will-change: auto;
}

#nodus-print .print-content {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transform-origin: 0 0;
}

/* Out of sight, but laid out: hidden with display: none, a diagram could not
   measure its text. The cards lay out at full size inside the foreignObject
   whatever this box is; the box only sets what the drawing is fitted to, and
   is never written inline, where it would outrank the paper and the window */
@media screen {
  #nodus-print {
    position: fixed;
    top: 0;
    left: -1000000px;
    width: 100vw;
    height: 100vh;
    visibility: hidden;
    pointer-events: none;
  }
}

/* The web view captures only the window: an export shows the drawing over all
   of it, scaled to fit, while it is captured and saved */
#nodus-print.capturing {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  visibility: visible;
  z-index: 100000;
}

@media print {
  body > *:not(#nodus-print) {
    display: none !important;
  }
  html,
  body {
    margin: 0;
    padding: 0;
    overflow: visible !important;
    height: auto !important;
  }
  /* The page box of whatever paper is used; the SVG scales into it */
  #nodus-print {
    position: absolute;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    page-break-inside: avoid;
  }
}
</style>
