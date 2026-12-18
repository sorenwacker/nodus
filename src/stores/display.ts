/**
 * Display Settings Pinia Store
 * Provides reactive display thresholds that composables can depend on
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { displayStorage, uiStorage } from '../lib/storage'

/** The range of the font scale, the settings slider's (PRODUCT_DESIGN.md > Font scale) */
export const FONT_SCALE_MIN = 0.5
export const FONT_SCALE_MAX = 2
const FONT_SCALE_STEP = 0.1

export const useDisplayStore = defineStore('display', () => {
  // Reactive refs for all display settings
  const lodThreshold = ref(displayStorage.getLodThreshold())
  const lodEdgeThreshold = ref(displayStorage.getLodEdgeThreshold())
  const semanticZoomThreshold = ref(displayStorage.getSemanticZoomThreshold())
  const edgeLabelZoomThreshold = ref(displayStorage.getEdgeLabelZoomThreshold())
  const edgeHoverThreshold = ref(displayStorage.getEdgeHoverThreshold())
  const magnifierZoomThreshold = ref(displayStorage.getMagnifierZoomThreshold())
  const magnifierEnabled = ref(uiStorage.getMagnifierEnabled())
  const fontScale = ref(uiStorage.getFontScale())
  const spellcheckEnabled = ref(uiStorage.getSpellcheckEnabled())
  const livePreviewEnabled = ref(uiStorage.getLivePreviewEnabled())
  const hoverTooltipEnabled = ref(uiStorage.getHoverTooltipEnabled())
  // Agent panel fold state: shared so the toolbar and the canvas agree
  const agentPanelCollapsed = ref(uiStorage.getAgentPanelCollapsed())
  /**
   * A node asked to be read on its own. The canvas sets it, App opens the
   * reader on it (PRODUCT_DESIGN.md > Reading a single node).
   */
  const readingNodeId = ref<string | null>(null)

  // Reload all values from storage
  function reload() {
    lodThreshold.value = displayStorage.getLodThreshold()
    lodEdgeThreshold.value = displayStorage.getLodEdgeThreshold()
    semanticZoomThreshold.value = displayStorage.getSemanticZoomThreshold()
    edgeLabelZoomThreshold.value = displayStorage.getEdgeLabelZoomThreshold()
    edgeHoverThreshold.value = displayStorage.getEdgeHoverThreshold()
    magnifierZoomThreshold.value = displayStorage.getMagnifierZoomThreshold()
    magnifierEnabled.value = uiStorage.getMagnifierEnabled()
    fontScale.value = uiStorage.getFontScale()
    spellcheckEnabled.value = uiStorage.getSpellcheckEnabled()
    livePreviewEnabled.value = uiStorage.getLivePreviewEnabled()
    hoverTooltipEnabled.value = uiStorage.getHoverTooltipEnabled()
    agentPanelCollapsed.value = uiStorage.getAgentPanelCollapsed()
  }

  /**
   * The only writer of the font scale: the canvas keys, the settings slider
   * and the reset all come here, so the card previews and the printed page,
   * which read this store, follow every change. Rounded to a tenth so repeated
   * steps do not drift (1.2000000000000002).
   */
  function setFontScale(value: number) {
    const scale = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Math.round(value * 10) / 10))
    fontScale.value = scale
    uiStorage.setFontScale(scale)
    document.documentElement.style.setProperty('--font-scale', String(scale))
  }

  function increaseFontScale() {
    setFontScale(fontScale.value + FONT_SCALE_STEP)
  }

  function decreaseFontScale() {
    setFontScale(fontScale.value - FONT_SCALE_STEP)
  }

  function resetFontScale() {
    setFontScale(1)
  }

  /** Reveal the panel (used by the left-edge push) */
  function readNode(nodeId: string) {
    readingNodeId.value = nodeId
  }

  function showAgentPanel() {
    if (!agentPanelCollapsed.value) return
    agentPanelCollapsed.value = false
  }

  /**
   * Fold or unfold the panel.
   *
   * Only a deliberate control records the choice. An edge push reveals or
   * dismisses for the session and writes nothing: it fires from ordinary
   * pointer travel, and recording it meant one accidental brush against the
   * left edge changed every future startup
   * (PRODUCT_DESIGN.md > Chat transcript).
   */
  function toggleAgentPanel(options?: { persist?: boolean }) {
    agentPanelCollapsed.value = !agentPanelCollapsed.value
    if (options?.persist !== false) {
      uiStorage.setAgentPanelCollapsed(agentPanelCollapsed.value)
    }
  }

  // Event handler for settings changes
  function handleSettingsChange() {
    reload()
  }

  // Setup event listener
  function setupListener() {
    window.addEventListener('nodus-display-settings-change', handleSettingsChange)
  }

  function cleanupListener() {
    window.removeEventListener('nodus-display-settings-change', handleSettingsChange)
  }

  return {
    // State
    lodThreshold,
    lodEdgeThreshold,
    semanticZoomThreshold,
    edgeLabelZoomThreshold,
    edgeHoverThreshold,
    magnifierZoomThreshold,
    magnifierEnabled,
    fontScale,
    spellcheckEnabled,
    livePreviewEnabled,
    hoverTooltipEnabled,
    agentPanelCollapsed,
    // Actions
    setFontScale,
    increaseFontScale,
    decreaseFontScale,
    resetFontScale,
    toggleAgentPanel,
    showAgentPanel,
    readingNodeId,
    readNode,
    reload,
    setupListener,
    cleanupListener,
  }
})
