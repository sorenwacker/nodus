<script setup lang="ts">
/**
 * CanvasControls - zoom controls, layout buttons, and toggles
 */
import { useI18n } from 'vue-i18n'
import { canExportDrawing, type DrawingFormat } from '../../lib/drawingExport'

const { t } = useI18n()
// Where the web view's capture is connected (PRODUCT_DESIGN.md > Exporting the canvas as PNG or PDF)
const canExport = canExportDrawing()

defineProps<{
  /** Current zoom scale (0-1+) */
  scale: number
  /** Whether snap-to-grid is enabled */
  gridLockEnabled: boolean
  /** Whether graph is large (disables some features) */
  isLargeGraph: boolean
  /** Current global edge style */
  globalEdgeStyle: 'straight' | 'orthogonal' | 'diagonal' | 'curved' | 'hyperbolic' | 'direct'
  /** Whether neighborhood mode is active */
  neighborhoodMode: boolean
  /** Current neighborhood depth (1-5 hops) */
  neighborhoodDepth: number
  /** Whether all edges are highlighted */
  highlightAllEdges: boolean
  /** Whether edges are coloured by the card they leave */
  colorEdgesBySource: boolean
  /** Whether bubble mode is active (LOD circles) */
  bubbleModeActive: boolean
  /** Whether physics mode is running, and whether it can start here */
  physicsActive: boolean
  physicsAvailable: boolean
  /** Whether an AI provider is enabled, which smart layout needs */
  smartLayoutAvailable?: boolean
}>()

const emit = defineEmits<{
  (e: 'zoomIn'): void
  (e: 'zoomOut'): void
  (e: 'fitToContent'): void
  (e: 'toggleGridLock'): void
  (e: 'layout', type: 'grid' | 'force' | 'hierarchical' | 'radial'): void
  (e: 'smartLayout'): void
  (e: 'fitNodesToContent'): void
  (e: 'cycleEdgeStyle'): void
  (e: 'toggleNeighborhoodMode'): void
  (e: 'setNeighborhoodDepth', depth: number): void
  (e: 'showHelp'): void
  (e: 'toggleHighlightEdges'): void
  (e: 'toggleColorEdgesBySource'): void
  (e: 'toggleBubbleMode'): void
  (e: 'togglePhysics'): void
  (e: 'printToPdf'): void
  (e: 'exportDrawing', format: DrawingFormat): void
}>()
</script>

<template>
  <div class="zoom-controls" @mousedown.stop @pointerdown.stop>
    <button data-tooltip-pos="top" :data-tooltip="t('canvas.controls.zoomIn')" @click="emit('zoomIn')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    </button>
    <span>{{ Math.round(scale * 100) }}%</span>
    <button data-tooltip-pos="top" :data-tooltip="t('canvas.controls.zoomOut')" @click="emit('zoomOut')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    </button>
    <button data-tooltip-pos="top" :data-tooltip="t('canvas.controls.fitToContent')" @click="emit('fitToContent')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :class="{ active: gridLockEnabled }"
      :data-tooltip="t('canvas.controls.snapToGrid')"
      @click="emit('toggleGridLock')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
      </svg>
    </button>
    <button data-tooltip-pos="top" :data-tooltip="t('canvas.controls.gridLayout')" @click="emit('layout', 'grid')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="5" height="5" />
        <rect x="10" y="3" width="5" height="5" />
        <rect x="17" y="3" width="5" height="5" />
        <rect x="3" y="10" width="5" height="5" />
        <rect x="10" y="10" width="5" height="5" />
        <rect x="17" y="10" width="5" height="5" />
      </svg>
    </button>
    <button data-tooltip-pos="top" :data-tooltip="t('canvas.controls.forceLayout')" @click="emit('layout', 'force')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="6" cy="6" r="3" />
        <circle cx="18" cy="6" r="3" />
        <circle cx="12" cy="18" r="3" />
        <line x1="8" y1="8" x2="10" y2="16" />
        <line x1="16" y1="8" x2="14" y2="16" />
        <line x1="9" y1="6" x2="15" y2="6" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :data-tooltip="t('canvas.controls.hierarchicalLayout')"
      @click="emit('layout', 'hierarchical')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="4" r="2" />
        <circle cx="6" cy="12" r="2" />
        <circle cx="18" cy="12" r="2" />
        <circle cx="4" cy="20" r="2" />
        <circle cx="8" cy="20" r="2" />
        <circle cx="16" cy="20" r="2" />
        <circle cx="20" cy="20" r="2" />
        <line x1="12" y1="6" x2="6" y2="10" />
        <line x1="12" y1="6" x2="18" y2="10" />
        <line x1="6" y1="14" x2="4" y2="18" />
        <line x1="6" y1="14" x2="8" y2="18" />
        <line x1="18" y1="14" x2="16" y2="18" />
        <line x1="18" y1="14" x2="20" y2="18" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :data-tooltip="t('canvas.controls.radialLayout')"
      @click="emit('layout', 'radial')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="7" fill="none" />
        <circle cx="12" cy="5" r="2" />
        <circle cx="19" cy="12" r="2" />
        <circle cx="12" cy="19" r="2" />
        <circle cx="5" cy="12" r="2" />
      </svg>
    </button>
    <button
      v-if="smartLayoutAvailable"
      class="smart-layout"
      data-tooltip-pos="top"
      :data-tooltip="t('canvas.controls.smartLayout')"
      @click="emit('smartLayout')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="2" y="3" width="8" height="8" rx="1" />
        <rect x="14" y="3" width="8" height="8" rx="1" />
        <rect x="2" y="15" width="8" height="6" rx="1" />
        <path d="M18 14l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" />
      </svg>
    </button>
    <button data-tooltip-pos="top" :data-tooltip="t('canvas.controls.fitNodesToContent')" @click="emit('fitNodesToContent')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 3v18" />
        <path d="M3 9h18" />
      </svg>
    </button>
    <button data-tooltip-pos="top" :disabled="isLargeGraph" :data-tooltip="`${t('canvas.controls.edgeStyle')}: ${t('settings.edgeStyles.' + globalEdgeStyle)}`" @click="emit('cycleEdgeStyle')">
      <svg
        v-if="globalEdgeStyle === 'orthogonal'"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M4 20 L4 12 L20 12 L20 4" />
      </svg>
      <svg
        v-else-if="globalEdgeStyle === 'diagonal'"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M4 20 L12 12 L20 12 L20 4" />
      </svg>
      <svg
        v-else-if="globalEdgeStyle === 'curved'"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M4 20 C4 12 20 12 20 4" />
      </svg>
      <svg
        v-else-if="globalEdgeStyle === 'hyperbolic'"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M4 20 C8 20 8 4 12 12 C16 20 16 4 20 4" />
      </svg>
      <svg
        v-else-if="globalEdgeStyle === 'direct'"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <!-- Simple straight line for 'direct' -->
        <line x1="4" y1="20" x2="20" y2="4" />
      </svg>
      <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <!-- 'straight' with slight kink to show obstacle avoidance -->
        <path d="M4 20 L12 11 L20 4" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :class="{ active: highlightAllEdges }"
      :data-tooltip="t('canvas.controls.highlightEdges')"
      @click="emit('toggleHighlightEdges')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <line x1="4" y1="20" x2="20" y2="4" stroke-width="3" />
        <line x1="4" y1="12" x2="12" y2="4" />
        <line x1="12" y1="20" x2="20" y2="12" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :class="{ active: colorEdgesBySource }"
      :data-tooltip="t('canvas.controls.colorEdgesBySource')"
      @click="emit('toggleColorEdgesBySource')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <!-- three bundles leaving one card, each its own weight -->
        <rect x="3" y="9" width="6" height="6" />
        <line x1="9" y1="10" x2="21" y2="4" stroke-width="3" />
        <line x1="9" y1="12" x2="21" y2="12" stroke-width="2" />
        <line x1="9" y1="14" x2="21" y2="20" stroke-width="1" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :class="{ active: neighborhoodMode }"
      :data-tooltip="t('canvas.controls.neighborhoodView')"
      @mousedown.stop.prevent="emit('toggleNeighborhoodMode')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="4" />
        <circle cx="4" cy="8" r="2" />
        <circle cx="20" cy="8" r="2" />
        <circle cx="4" cy="16" r="2" />
        <circle cx="20" cy="16" r="2" />
        <line x1="8" y1="10" x2="6" y2="9" />
        <line x1="16" y1="10" x2="18" y2="9" />
        <line x1="8" y1="14" x2="6" y2="15" />
        <line x1="16" y1="14" x2="18" y2="15" />
      </svg>
    </button>
    <button
      data-tooltip-pos="top"
      :class="{ active: bubbleModeActive }"
      :data-tooltip="t('canvas.controls.bubbleMode')"
      @click="emit('toggleBubbleMode')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="8" cy="8" r="5" />
        <circle cx="16" cy="16" r="4" />
        <circle cx="18" cy="6" r="3" />
      </svg>
    </button>
    <button
      class="physics-toggle"
      data-tooltip-pos="top"
      :class="{ active: physicsActive }"
      :disabled="!physicsActive && !physicsAvailable"
      :data-tooltip="physicsActive || physicsAvailable ? t('canvas.controls.physics') : t('canvas.controls.physicsUnavailable')"
      @click="emit('togglePhysics')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="2" />
        <ellipse cx="12" cy="12" rx="10" ry="4" />
        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
        <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
      </svg>
    </button>
    <button class="print-pdf" data-tooltip-pos="top" :data-tooltip="t('canvas.controls.printToPdf')" @click="emit('printToPdf')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="6 9 6 2 18 2 18 9" />
        <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
        <rect x="6" y="14" width="12" height="8" />
      </svg>
    </button>
    <button v-if="canExport" class="export-png" data-tooltip-pos="top" :data-tooltip="t('canvas.controls.exportPng')" @click="emit('exportDrawing', 'png')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
    </button>
    <button v-if="canExport" class="export-pdf" data-tooltip-pos="top" :data-tooltip="t('canvas.controls.exportPdf')" @click="emit('exportDrawing', 'pdf')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="12" y1="12" x2="12" y2="18" />
        <polyline points="9 15 12 18 15 15" />
      </svg>
    </button>
    <select
      v-if="neighborhoodMode"
      data-tooltip-pos="top"
      class="depth-select"
      :value="neighborhoodDepth"
      :data-tooltip="t('canvas.controls.neighborhoodDepth')"
      @change="emit('setNeighborhoodDepth', Number(($event.target as HTMLSelectElement).value))"
    >
      <option value="1">1 {{ t('canvas.controls.hop') }}</option>
      <option value="2">2 {{ t('canvas.controls.hops') }}</option>
      <option value="3">3 {{ t('canvas.controls.hops') }}</option>
      <option value="4">4 {{ t('canvas.controls.hops') }}</option>
      <option value="5">5 {{ t('canvas.controls.hops') }}</option>
    </select>
    <button
      data-tooltip-pos="top"
      :data-tooltip="t('canvas.controls.help')"
      @click="emit('showHelp')"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.zoom-controls {
  position: absolute;
  /* Shifts with the storyline layers overlaying the canvas */
  bottom: calc(16px + var(--canvas-bottom-inset, 0px));
  right: calc(16px + var(--canvas-right-inset, 0px));
  /* right: 0s while the panel separator is dragged, so this tracks the
     pointer; bottom follows the timelines sheet and keeps the step easing */
  transition: right var(--inset-duration, var(--step-duration, 0.3s)) var(--step-ease, ease),
    bottom var(--step-duration, 0.3s) var(--step-ease, ease);
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  padding: 4px 8px;
  box-shadow: 0 2px 8px var(--shadow-sm);
  z-index: 50;
}

.zoom-controls button {
  width: 26px;
  height: 26px;
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  position: relative;
}

.zoom-controls button svg {
  flex-shrink: 0;
}

.zoom-controls button:hover {
  background: var(--bg-elevated);
}

.zoom-controls button.active {
  background: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
}

.zoom-controls button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.zoom-controls .depth-select {
  font-size: 11px;
  padding: 2px 4px;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  background: var(--bg-surface);
  color: var(--text-main);
  cursor: pointer;
}

.zoom-controls .depth-select:hover {
  border-color: var(--primary-color);
}

.zoom-controls span {
  font-size: 11px;
  color: var(--text-muted);
  min-width: 36px;
  text-align: center;
}
</style>
