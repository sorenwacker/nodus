<script setup lang="ts">
/**
 * The page "Print to PDF" prints: the printed cards and their edges as the
 * canvas draws them, at full size (PRODUCT_DESIGN.md > Printing the canvas).
 *
 * Laid out off screen, so diagrams measure their text as on the canvas, alone
 * in the window when printing, and over the window while an export captures
 * it (PRODUCT_DESIGN.md > Exporting the canvas as PNG or PDF).
 */
import { computed } from 'vue'
import CanvasNodeCard from './CanvasNodeCard.vue'
import CanvasEdgesSVG from './CanvasEdgesSVG.vue'
import type { Node } from '../../types'
import type { VisibleEdgeLine } from '../composables/edges/useEdgeVisibility'
import type { CaptureFrame } from '../../lib/drawingExport'
import type { PrintBubbles } from '../utils/printBubbles'

const props = defineProps<{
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
  /** The canvas's level of detail at its current zoom: title-only cards when collapsed */
  collapsed: boolean
  /** The canvas's card border and zoom, for the border width and which edge labels show */
  nodeBorderWidth: number
  zoom: number
  edgeLabelZoomThreshold: number
  /** The canvas's bubbles, when it showed bubble mode; null for cards */
  bubbles?: PrintBubbles | null
  /** What the canvas highlighted when the action was chosen */
  selectedNodeIds: string[]
  highlightedNodeIds: Set<string>
  highlightAllEdges: boolean
  /** Where the drawing sits in the window while an export captures it; null otherwise */
  captureFrame: CaptureFrame | null
}>()

// Printing scales the drawing to the paper by the SVG viewBox, the one scale
// that adapts to a paper the page cannot know. On screen WebKit leaves the
// cards and edges inside the SVG unscaled, so a capture scales them with a CSS
// transform instead, at one SVG unit to one window pixel
// (PRODUCT_DESIGN.md > Exporting the canvas as PNG or PDF)
const drawingSize = computed(() =>
  props.captureFrame
    ? { width: props.captureFrame.windowWidth, height: props.captureFrame.windowHeight }
    : { width: props.page.width, height: props.page.height }
)
const contentTransform = computed(() => {
  const toPage = `translate(${-props.page.left}px, ${-props.page.top}px)`
  const frame = props.captureFrame
  return frame ? `translate(${frame.x}px, ${frame.y}px) scale(${frame.scale}) ${toPage}` : toPage
})
</script>

<template>
  <Teleport to="body">
    <div v-if="nodes.length > 0" id="nodus-print" :class="{ capturing: captureFrame !== null }">
      <!-- One SVG drawing, so whatever paper the print dialog uses scales the
           whole page to fit, keeping its proportions -->
      <svg
        class="print-page"
        :viewBox="`0 0 ${drawingSize.width} ${drawingSize.height}`"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
      >
        <foreignObject x="0" y="0" :width="drawingSize.width" :height="drawingSize.height">
          <div class="print-content" :style="{ transform: contentTransform }">
            <svg v-if="bubbles" class="print-bubbles" width="1" height="1">
              <line
                v-for="line in bubbles.lines"
                :key="line.id"
                :x1="line.x1"
                :y1="line.y1"
                :x2="line.x2"
                :y2="line.y2"
                :stroke="line.color"
                :stroke-width="line.width"
                :stroke-opacity="line.opacity"
                stroke-linecap="round"
              />
              <g v-for="circle in bubbles.circles" :key="circle.id">
                <circle v-for="(ring, i) in circle.rings" :key="i" :cx="circle.cx" :cy="circle.cy" :r="ring.r" :fill="ring.fill" />
                <circle
                  :cx="circle.cx"
                  :cy="circle.cy"
                  :r="circle.r"
                  :fill="circle.fill"
                  :stroke="circle.stroke"
                  :stroke-width="circle.strokeWidth"
                />
              </g>
            </svg>
            <template v-else>
              <CanvasEdgesSVG
                :edges="edges"
                :simplified="false"
                :highlight-all="highlightAllEdges"
                :edge-stroke-width="edgeStrokeWidth"
                :edge-label-size="edgeLabelSize"
                :zoom="zoom"
                :edge-label-zoom-threshold="edgeLabelZoomThreshold"
                :lasso-points="[]"
                :is-lasso-selecting="false"
                :current-theme="currentTheme"
                :highlight-color="highlightColor"
                :is-creating-edge="false"
                :edge-preview-start="null"
                :edge-preview-end="{ x: 0, y: 0 }"
              />
              <div class="nodes-layer" :style="{ '--node-border-width': `${nodeBorderWidth}px` }">
                <CanvasNodeCard
                  v-for="node in nodes"
                  :key="node.id"
                  :node="node"
                  :style="cardStyle(node)"
                  :is-selected="selectedNodeIds.includes(node.id)"
                  :is-dragging="false"
                  :is-resizing="false"
                  :is-editing="false"
                  :is-collapsed="collapsed"
                  :is-neighborhood-mode="false"
                  :is-neighborhood-focus="false"
                  :is-neighbor-highlighted="highlightedNodeIds.has(node.id)"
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
            </template>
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

#nodus-print .print-bubbles {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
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
