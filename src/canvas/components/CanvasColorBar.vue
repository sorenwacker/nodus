<script setup lang="ts">
/**
 * CanvasColorBar - Floating color selection bar
 * Shown when nodes are selected
 * Includes preset colors + color picker with recent colors
 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

interface ColorOption {
  value: string | null
  display: string | null
}

interface ColorInUse {
  value: string
  display: string
}

const props = defineProps<{
  colors: ColorOption[]
  colorsInUse: ColorInUse[]
  selectedNodeIds: string[]
  isCollapsed: boolean
  getNodeColor: (id: string) => string | null | undefined
  /** Whether every selected card has a dashed border (PRODUCT_DESIGN.md > Card border style) */
  allDashed?: boolean
}>()

const emit = defineEmits<{
  (e: 'update-node-color', color: string | null): void
  (e: 'fit-nodes'): void
  /** Dashed border for the selected cards, or solid when false */
  (e: 'set-dashed', dashed: boolean): void
}>()

const { t } = useI18n()

const colorPickerRef = ref<HTMLInputElement | null>(null)

function isColorActive(color: ColorOption): boolean {
  return props.selectedNodeIds.every(id => props.getNodeColor(id) === color.value)
}

function isInUseColorActive(color: ColorInUse): boolean {
  return props.selectedNodeIds.every(id => props.getNodeColor(id) === color.value)
}

function onInUseColorClick(color: ColorInUse) {
  emit('update-node-color', color.value)
}

function onColorClick(color: ColorOption) {
  emit('update-node-color', color.value)
}

function openColorPicker() {
  colorPickerRef.value?.click()
}

// On change, when the picker closes on a colour: input fires for every
// intermediate colour while dragging, and each wrote every selected card and
// recorded an undo step (PRODUCT_DESIGN.md > Recording an undo step)
function onColorPickerChange(event: Event) {
  const input = event.target as HTMLInputElement
  const color = input.value
  emit('update-node-color', color)
}
</script>

<template>
  <div class="collapsed-color-bar" @pointerdown.stop @click.stop>
    <!-- Colors in use (from current nodes) -->
    <template v-if="colorsInUse.length > 0">
      <button
        v-for="color in colorsInUse"
        :key="'inuse-' + color.value"
        class="color-dot in-use-color"
        :class="{ active: isInUseColorActive(color) }"
        :style="{ background: color.display }"
        :title="'In use'"
        @click.stop="onInUseColorClick(color)"
      ></button>
      <span class="color-bar-sep"></span>
    </template>

    <!-- Preset colors -->
    <button
      v-for="color in colors"
      :key="color.value || 'default'"
      class="color-dot"
      :class="{ active: isColorActive(color) }"
      :style="{ background: color.display || 'var(--bg-surface)' }"
      :title="color.display || 'Default'"
      @click.stop="onColorClick(color)"
    ></button>

    <!-- Color picker button -->
    <button
      class="color-dot color-picker-btn"
      title="Custom color"
      @click.stop="openColorPicker"
    >
      <span class="picker-icon">+</span>
    </button>
    <input
      ref="colorPickerRef"
      type="color"
      class="hidden-color-input"
      @change="onColorPickerChange"
    />

    <span v-if="selectedNodeIds.length > 0" class="color-bar-sep"></span>
    <button
      v-if="selectedNodeIds.length > 0"
      class="dashed-border-toggle"
      :class="{ active: allDashed }"
      :title="allDashed ? t('canvas.node.solidBorder') : t('canvas.node.dashedBorder')"
      @click.stop="emit('set-dashed', !allDashed)"
    >
      <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 2">
        <rect x="1" y="1" width="14" height="10" rx="2" />
      </svg>
    </button>
    <button
      v-if="selectedNodeIds.length > 0"
      class="autofit-toggle"
      :class="{ disabled: isCollapsed }"
      :disabled="isCollapsed"
      :title="isCollapsed ? 'Zoom in to fit nodes' : t('canvas.node.fitContent')"
      @click.stop="emit('fit-nodes')"
    >
      Fit
    </button>
  </div>
</template>

<style scoped>
/* Centred in the part of the canvas left free: the agent panel and the preview
   panel cover it from the left, the reader and the minimap from the right
   (PRODUCT_DESIGN.md > Placing the colour bar) */
.collapsed-color-bar {
  --bar-left: calc(var(--canvas-chat-inset, 0px) + var(--bar-preview-inset, 0px) + 8px);
  --bar-right: calc(var(--canvas-right-inset, 0px) + var(--bar-minimap-inset, 0px) + 8px);
  position: absolute;
  top: 8px;
  left: calc(var(--bar-left) + (100% - var(--bar-left) - var(--bar-right)) / 2);
  transform: translateX(-50%);
  max-width: calc(100% - var(--bar-left) - var(--bar-right));
  min-width: 120px;
  box-sizing: border-box;
  /* Follows the agent panel and the reader as they slide, and tracks the
     pointer (0s) while either separator is dragged */
  transition: left var(--chat-inset-duration, var(--inset-duration, var(--step-duration, 0.3s))) var(--step-ease, ease);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 20px;
  box-shadow: 0 2px 8px var(--shadow-sm);
  z-index: 60;
}

/* The preview panel: 16px from the edge and 480px wide, while it is shown */
.canvas-viewport:has(.node-preview-panel) .collapsed-color-bar {
  --bar-preview-inset: 504px;
}

/* The minimap: 150px in the top right corner, while it is shown */
.canvas-viewport:has(.minimap) .collapsed-color-bar {
  --bar-minimap-inset: 164px;
}

.color-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: transform 0.1s, border-color 0.1s;
}

.color-dot:hover {
  transform: scale(1.15);
}

.color-dot.active {
  border-color: var(--primary-color);
}

.color-bar-sep {
  width: 1px;
  height: 16px;
  background: var(--border-default);
  margin: 0 4px;
}

.autofit-toggle {
  padding: 4px 10px;
  font-size: 11px;
  font-weight: 500;
  background: var(--bg-elevated);
  border: 1px solid var(--border-default);
  border-radius: 12px;
  cursor: pointer;
  color: var(--text-main);
  transition: background 0.1s;
}

.autofit-toggle:hover:not(:disabled) {
  background: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
}

.dashed-border-toggle {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
  margin-right: 4px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-default);
  border-radius: 12px;
  cursor: pointer;
  color: var(--text-main);
}

.dashed-border-toggle:hover,
.dashed-border-toggle.active {
  background: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
}

.autofit-toggle.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Color picker button */
.color-picker-btn {
  background: conic-gradient(
    from 0deg,
    #ef4444, #f97316, #eab308, #22c55e, #3b82f6, #a855f7, #ec4899, #ef4444
  ) !important;
  position: relative;
}

.picker-icon {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 700;
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

.hidden-color-input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}


/* Colors in use - show with a subtle ring */
.in-use-color {
  box-shadow: 0 0 0 1px var(--border-default);
}
</style>
