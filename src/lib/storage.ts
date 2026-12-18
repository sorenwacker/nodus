/**
 * Centralized localStorage management
 * Single source of truth for all persisted state
 */
import { ref } from 'vue'
import type { Workspace } from '../types'
import type { SessionMemory, StackTask } from '../llm/types'
import { getApiKey, setApiKey, llmProvidersWithKeys } from './apiKeys'

// Storage key definitions with types
const KEYS = {
  theme: 'nodus-theme',
  workspaces: 'nodus-workspaces',
  currentWorkspace: 'nodus-current-workspace',
  magnifier: 'nodus-magnifier',
  agentPanelCollapsed: 'nodus-agent-panel-collapsed',
  readerTocVisible: 'nodus-reader-toc-visible',
  fontScale: 'nodus-font-scale',
  // Display thresholds
  lodThreshold: 'nodus-lod-threshold',
  lodEdgeThreshold: 'nodus-lod-edge-threshold',
  semanticZoomThreshold: 'nodus-semantic-zoom-threshold',
  edgeLabelZoomThreshold: 'nodus-edge-label-zoom-threshold',
  edgeHoverThreshold: 'nodus-edge-hover-threshold',
  magnifierZoomThreshold: 'nodus-magnifier-zoom-threshold',
  promptHistory: 'nodus-prompt-history',
  llmPrompt: 'nodus_llm_prompt',
  llmAgentPrompt: 'nodus_llm_agent_prompt',
  llmProvider: 'nodus_llm_provider',
  llmProviderConfigs: 'nodus_llm_provider_configs',
  llmEnabled: 'nodus_llm_enabled',
  // Not 'nodus_canvas_grid_snap': that value defaulted to on and was written by
  // every save of any canvas setting, so it records no choice
  // (PRODUCT_DESIGN.md > Snapping to the grid)
  canvasSnapToGrid: 'nodus_canvas_snap_to_grid',
  canvasGridSize: 'nodus_canvas_grid_size',
  canvasEdgeStyle: 'nodus_canvas_edge_style',
  canvasHighlightAllEdges: 'nodus_canvas_highlight_all_edges',
  canvasDefaultLayout: 'nodus_canvas_default_layout',
  canvasRadialStyle: 'nodus_canvas_radial_style',
  canvasBubbleMode: 'nodus_canvas_bubble_mode',
  canvasNeighborhoodLayout: 'nodus_canvas_neighborhood_layout',
  canvasEdgeHideThreshold: 'nodus_canvas_edge_hide_threshold',
  canvasEdgeLabelSize: 'nodus_canvas_edge_label_size',
  canvasHideWikilinkEdges: 'nodus_canvas_hide_wikilink_edges',
  canvasColorEdgesBySource: 'nodus_canvas_color_edges_by_source',
  canvasHideStorylineEdges: 'nodus_canvas_hide_storyline_edges',
  canvasZoomMode: 'nodus_canvas_zoom_mode',
  chainContextLimit: 'nodus_chain_context_limit',
  showTagNodes: 'nodus_show_tag_nodes',
  showPerfOverlay: 'nodus_show_perf_overlay',
  zoteroUserId: 'nodus_zotero_user_id',
  spellcheckEnabled: 'nodus_spellcheck_enabled',
  hoverTooltipEnabled: 'nodus_hover_tooltip_enabled',
  livePreview: 'nodus_live_preview',
} as const

/**
 * Safe JSON parse with fallback
 */
function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

/**
 * Workspace storage
 */
export const workspaceStorage = {
  getAll(): Workspace[] {
    return parseJson<Workspace[]>(localStorage.getItem(KEYS.workspaces), [])
  },
  setAll(workspaces: Workspace[]): void {
    localStorage.setItem(KEYS.workspaces, JSON.stringify(workspaces))
  },
  getCurrent(): string | null {
    return localStorage.getItem(KEYS.currentWorkspace) || null
  },
  setCurrent(id: string | null): void {
    localStorage.setItem(KEYS.currentWorkspace, id || '')
  },
}

/**
 * UI preferences storage
 */
/**
 * Earlier versions recorded the panel's fold state from a left-edge push, so
 * one accidental brush against the edge permanently changed startup. Those
 * values record an accident rather than an intent, so they are cleared once
 * (PRODUCT_DESIGN.md > Chat transcript).
 */
function clearAccidentalPanelPreference(): void {
  const MIGRATION_KEY = 'nodus-agent-panel-preference-reset'
  if (localStorage.getItem(MIGRATION_KEY)) return
  localStorage.setItem(MIGRATION_KEY, 'true')
  localStorage.removeItem(KEYS.agentPanelCollapsed)
}

export const uiStorage = {
  // Reader contents sidebar - shown until the user hides it, and the choice
  // survives folding the storyline layers away and back
  getReaderTocVisible(): boolean {
    return localStorage.getItem(KEYS.readerTocVisible) !== 'false'
  },
  setReaderTocVisible(value: boolean): void {
    localStorage.setItem(KEYS.readerTocVisible, String(value))
  },

  // Agent panel folded state - the panel is open until folded away
  getAgentPanelCollapsed(): boolean {
    // Folded unless the user chose otherwise: an unset preference must not
    // hand the canvas's left edge to a panel nobody opened
    // (PRODUCT_DESIGN.md > Chat transcript)
    clearAccidentalPanelPreference()
    const stored = localStorage.getItem(KEYS.agentPanelCollapsed)
    return stored === null ? true : stored === 'true'
  },
  setAgentPanelCollapsed(value: boolean): void {
    localStorage.setItem(KEYS.agentPanelCollapsed, String(value))
  },
  getMagnifierEnabled(): boolean {
    return localStorage.getItem(KEYS.magnifier) !== 'false'
  },
  setMagnifierEnabled(value: boolean): void {
    localStorage.setItem(KEYS.magnifier, String(value))
  },
  getFontScale(): number {
    const val = localStorage.getItem(KEYS.fontScale)
    return val ? parseFloat(val) : 1.0
  },
  setFontScale(value: number): void {
    localStorage.setItem(KEYS.fontScale, String(value))
  },
  getSpellcheckEnabled(): boolean {
    return localStorage.getItem(KEYS.spellcheckEnabled) === 'true'
  },
  setSpellcheckEnabled(value: boolean): void {
    localStorage.setItem(KEYS.spellcheckEnabled, String(value))
  },
  /** Notes open in live preview unless source mode was chosen (PRODUCT_DESIGN.md > Live preview editing) */
  getLivePreviewEnabled(): boolean {
    return localStorage.getItem(KEYS.livePreview) !== 'false'
  },
  setLivePreviewEnabled(value: boolean): void {
    localStorage.setItem(KEYS.livePreview, String(value))
  },
  getHoverTooltipEnabled(): boolean {
    // Default to true - tooltips enabled by default
    return localStorage.getItem(KEYS.hoverTooltipEnabled) !== 'false'
  },
  setHoverTooltipEnabled(value: boolean): void {
    localStorage.setItem(KEYS.hoverTooltipEnabled, String(value))
  },
}

/**
 * Display and performance thresholds storage
 */
/** Visible nodes above which the canvas switches to bubble mode */
export const LOD_THRESHOLD_DEFAULT = 500
/**
 * Edges on screen above which the canvas switches to bubble mode. Edges are
 * paint as much as cards are: a graph of 200 cards and 560 edges was slow to
 * hover and zoom while it stayed far below the node threshold. The default
 * matches the large-graph tier, so nothing changes until the user lowers it.
 */
export const LOD_EDGE_THRESHOLD_DEFAULT = 1500

export const displayStorage = {
  // Bubble mode (LOD) thresholds: nodes are drawn as circles when more than
  // this many nodes are visible, or more than this many edges are on screen
  // (PRODUCT_DESIGN.md > Detail also drops by zoom)
  getLodThreshold(): number {
    const val = localStorage.getItem(KEYS.lodThreshold)
    return val ? parseInt(val, 10) : LOD_THRESHOLD_DEFAULT
  },
  setLodThreshold(value: number): void {
    localStorage.setItem(KEYS.lodThreshold, String(value))
  },
  getLodEdgeThreshold(): number {
    const val = localStorage.getItem(KEYS.lodEdgeThreshold)
    return val ? parseInt(val, 10) : LOD_EDGE_THRESHOLD_DEFAULT
  },
  setLodEdgeThreshold(value: number): void {
    localStorage.setItem(KEYS.lodEdgeThreshold, String(value))
  },

  // Semantic zoom threshold - collapse nodes to title-only below this zoom level (0-1)
  getSemanticZoomThreshold(): number {
    const val = localStorage.getItem(KEYS.semanticZoomThreshold)
    return val ? parseFloat(val) : 0.5
  },
  setSemanticZoomThreshold(value: number): void {
    localStorage.setItem(KEYS.semanticZoomThreshold, String(value))
  },

  // Edge label zoom threshold - hide edge labels below this zoom level (0-1, 0 = always show)
  getEdgeLabelZoomThreshold(): number {
    const val = localStorage.getItem(KEYS.edgeLabelZoomThreshold)
    return val ? parseFloat(val) : 0.5
  },
  setEdgeLabelZoomThreshold(value: number): void {
    localStorage.setItem(KEYS.edgeLabelZoomThreshold, String(value))
  },

  // Edge hover-only threshold - only show edges on hover when this many edges
  getEdgeHoverThreshold(): number {
    const val = localStorage.getItem(KEYS.edgeHoverThreshold)
    return val ? parseInt(val, 10) : 1500
  },
  setEdgeHoverThreshold(value: number): void {
    localStorage.setItem(KEYS.edgeHoverThreshold, String(value))
  },

  // Magnifier activation zoom threshold (0-1)
  getMagnifierZoomThreshold(): number {
    const val = localStorage.getItem(KEYS.magnifierZoomThreshold)
    return val ? parseFloat(val) : 0.4
  },
  setMagnifierZoomThreshold(value: number): void {
    localStorage.setItem(KEYS.magnifierZoomThreshold, String(value))
  },
}

/**
 * LLM settings storage
 */
export const llmStorage = {
  getSystemPrompt(defaultPrompt: string): string {
    return localStorage.getItem(KEYS.llmPrompt) || defaultPrompt
  },
  setSystemPrompt(value: string): void {
    localStorage.setItem(KEYS.llmPrompt, value)
  },
  getAgentPrompt(defaultPrompt: string): string {
    return localStorage.getItem(KEYS.llmAgentPrompt) || defaultPrompt
  },
  setAgentPrompt(value: string): void {
    localStorage.setItem(KEYS.llmAgentPrompt, value)
  },
  getPromptHistory(): string[] {
    return parseJson<string[]>(localStorage.getItem(KEYS.promptHistory), [])
  },
  setPromptHistory(value: string[]): void {
    localStorage.setItem(KEYS.promptHistory, JSON.stringify(value))
  },
  getProvider(): string {
    return localStorage.getItem(KEYS.llmProvider) || 'ollama'
  },
  setProvider(value: string): void {
    localStorage.setItem(KEYS.llmProvider, value)
  },
  /** Provider settings, with each provider's key joined in from the credential store */
  getProviderConfigs(): Record<string, Record<string, unknown>> {
    const configs = parseJson<Record<string, Record<string, unknown>>>(
      localStorage.getItem(KEYS.llmProviderConfigs),
      {}
    )
    for (const provider of llmProvidersWithKeys()) {
      configs[provider] = { ...configs[provider], apiKey: getApiKey(`llm-${provider}`) }
    }
    return configs
  },
  /** Keys go to the credential store, everything else to localStorage (PRODUCT_DESIGN.md > API keys) */
  setProviderConfigs(value: Record<string, Record<string, unknown>>): void {
    const withoutKeys: Record<string, Record<string, unknown>> = {}
    for (const [provider, config] of Object.entries(value)) {
      const { apiKey, ...rest } = config ?? {}
      setApiKey(`llm-${provider}`, typeof apiKey === 'string' ? apiKey : '')
      withoutKeys[provider] = rest
    }
    localStorage.setItem(KEYS.llmProviderConfigs, JSON.stringify(withoutKeys))
  },
  getProviderConfig(providerId: string): Record<string, unknown> {
    const configs = this.getProviderConfigs()
    return configs[providerId] || {}
  },
  setProviderConfig(providerId: string, config: Record<string, unknown>): void {
    const configs = this.getProviderConfigs()
    configs[providerId] = config
    this.setProviderConfigs(configs)
  },
  getChainContextLimit(): number {
    return parseInt(localStorage.getItem(KEYS.chainContextLimit) || '25000', 10)
  },
  setChainContextLimit(value: number): void {
    localStorage.setItem(KEYS.chainContextLimit, String(value))
  },
  getSearchApiKey(): string {
    return getApiKey('web-search')
  },
  setSearchApiKey(value: string): void {
    setApiKey('web-search', value)
  },
  getLLMEnabled(): boolean {
    return localStorage.getItem(KEYS.llmEnabled) !== 'false'
  },
  setLLMEnabled(value: boolean): void {
    localStorage.setItem(KEYS.llmEnabled, String(value))
  },
  /**
   * Check if LLM is configured based on provider requirements.
   * - Ollama: always configured (no API key required)
   * - OpenAI-compatible: always configured (API key optional)
   * - OpenAI/Anthropic: configured only if API key is set
   */
  isLLMConfigured(): boolean {
    const provider = this.getProvider()
    // Providers that don't require API keys
    if (provider === 'ollama' || provider === 'openai-compatible') {
      return true
    }
    // Check if API key is set for providers that require it
    const config = this.getProviderConfig(provider)
    return Boolean(config.apiKey)
  },
}

/** The layouts neighbourhood mode can remember; mirrors LayoutType in the canvas layer */
const NEIGHBORHOOD_LAYOUTS = ['grid', 'horizontal', 'vertical', 'force', 'hierarchical', 'radial'] as const
export type NeighborhoodLayout = (typeof NEIGHBORHOOD_LAYOUTS)[number]

/**
 * Canvas settings storage (workspace-specific)
 */
export const canvasStorage = {
  // Helper to get workspace-specific key
  _key(base: string, workspaceId?: string): string {
    return workspaceId ? `${base}_${workspaceId}` : base
  },

  /** Off until turned on (PRODUCT_DESIGN.md > Snapping to the grid) */
  getSnapToGrid(workspaceId?: string): boolean {
    return localStorage.getItem(this._key(KEYS.canvasSnapToGrid, workspaceId)) === 'true'
  },
  setSnapToGrid(value: boolean, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasSnapToGrid, workspaceId), String(value))
  },
  /** 5 to 100 px; anything else, or nothing stored, reads as 20 */
  getGridSize(workspaceId?: string): number {
    const size = Number(localStorage.getItem(this._key(KEYS.canvasGridSize, workspaceId)))
    return Number.isFinite(size) && size >= 5 && size <= 100 ? size : 20
  },
  setGridSize(value: number, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasGridSize, workspaceId), String(value))
  },
  getEdgeStyle(workspaceId?: string): 'orthogonal' | 'diagonal' | 'curved' | 'hyperbolic' | 'straight' | 'direct' {
    const value = localStorage.getItem(this._key(KEYS.canvasEdgeStyle, workspaceId))
    if (value === 'orthogonal' || value === 'diagonal' || value === 'curved' || value === 'hyperbolic' || value === 'straight' || value === 'direct') {
      return value
    }
    // Orthogonal traces are the default: they route on the lane grid and keep out of cards
    return 'orthogonal'
  },
  setEdgeStyle(value: 'orthogonal' | 'diagonal' | 'curved' | 'hyperbolic' | 'straight' | 'direct', workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasEdgeStyle, workspaceId), value)
  },
  getHighlightAllEdges(workspaceId?: string): boolean {
    return localStorage.getItem(this._key(KEYS.canvasHighlightAllEdges, workspaceId)) === 'true'
  },
  setHighlightAllEdges(value: boolean, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasHighlightAllEdges, workspaceId), String(value))
  },
  getDefaultLayout(workspaceId?: string): 'grid' | 'horizontal' | 'vertical' | 'force' | 'hierarchical' | 'radial' {
    const value = localStorage.getItem(this._key(KEYS.canvasDefaultLayout, workspaceId))
    if (value === 'horizontal' || value === 'vertical' || value === 'force' || value === 'hierarchical' || value === 'radial') {
      return value
    }
    return 'grid'
  },
  setDefaultLayout(value: 'grid' | 'horizontal' | 'vertical' | 'force' | 'hierarchical' | 'radial', workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasDefaultLayout, workspaceId), value)
  },
  getRadialStyle(workspaceId?: string): 'compact' | 'spacious' {
    const value = localStorage.getItem(this._key(KEYS.canvasRadialStyle, workspaceId))
    if (value === 'spacious') return 'spacious'
    return 'compact'
  },
  setRadialStyle(value: 'compact' | 'spacious', workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasRadialStyle, workspaceId), value)
  },
  /** The layout neighbourhood mode arranges a subgraph with (PRODUCT_DESIGN.md > Neighborhood Mode) */
  getNeighborhoodLayout(workspaceId?: string): NeighborhoodLayout {
    const val = localStorage.getItem(this._key(KEYS.canvasNeighborhoodLayout, workspaceId))
    return NEIGHBORHOOD_LAYOUTS.includes(val as NeighborhoodLayout) ? (val as NeighborhoodLayout) : 'radial'
  },
  setNeighborhoodLayout(value: NeighborhoodLayout, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasNeighborhoodLayout, workspaceId), value)
  },
  getBubbleMode(workspaceId?: string): boolean {
    return localStorage.getItem(this._key(KEYS.canvasBubbleMode, workspaceId)) === 'true'
  },
  setBubbleMode(value: boolean, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasBubbleMode, workspaceId), String(value))
  },
  // Edge hide threshold - 0 means always show, any other value hides edges when count exceeds it
  getEdgeHideThreshold(workspaceId?: string): number {
    const val = localStorage.getItem(this._key(KEYS.canvasEdgeHideThreshold, workspaceId))
    return val ? parseInt(val, 10) : 0 // 0 = disabled (always show)
  },
  setEdgeHideThreshold(value: number, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasEdgeHideThreshold, workspaceId), String(value))
  },
  // Edge label font size in pixels
  getEdgeLabelSize(workspaceId?: string): number {
    const val = localStorage.getItem(this._key(KEYS.canvasEdgeLabelSize, workspaceId))
    // Clamp to the supported 8-12px range so values stored under an older,
    // wider range do not sit outside the current control's bounds
    const size = val ? parseInt(val, 10) : 12 // default 12px
    return Math.min(Math.max(size, 8), 12)
  },
  setEdgeLabelSize(value: number, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasEdgeLabelSize, workspaceId), String(value))
  },
  // Hide wikilink edges - auto-generated from [[links]] in content
  getHideWikilinkEdges(workspaceId?: string): boolean {
    return localStorage.getItem(this._key(KEYS.canvasHideWikilinkEdges, workspaceId)) === 'true'
  },
  setHideWikilinkEdges(value: boolean, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasHideWikilinkEdges, workspaceId), String(value))
  },
  // Colour each edge by the card it leaves (PRODUCT_DESIGN.md > Colouring edges by source card)
  getColorEdgesBySource(workspaceId?: string): boolean {
    return localStorage.getItem(this._key(KEYS.canvasColorEdgesBySource, workspaceId)) === 'true'
  },
  setColorEdgesBySource(value: boolean, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasColorEdgesBySource, workspaceId), String(value))
  },
  // Hide storyline edges - edges that connect nodes in a storyline
  getHideStorylineEdges(workspaceId?: string): boolean {
    return localStorage.getItem(this._key(KEYS.canvasHideStorylineEdges, workspaceId)) === 'true'
  },
  setHideStorylineEdges(value: boolean, workspaceId?: string): void {
    localStorage.setItem(this._key(KEYS.canvasHideStorylineEdges, workspaceId), String(value))
  },
  // Zoom mode: 'scroll' (default) = two-finger scroll zooms, 'pinch' = only pinch zooms
  getZoomMode(): 'scroll' | 'pinch' {
    const value = localStorage.getItem(KEYS.canvasZoomMode)
    if (value === 'pinch') return 'pinch'
    return 'scroll'
  },
  setZoomMode(value: 'scroll' | 'pinch'): void {
    localStorage.setItem(KEYS.canvasZoomMode, value)
  },
}

/**
 * Tag settings storage
 */
/**
 * Canvas performance readout.
 *
 * Off by default: it is a diagnostic, not a feature, and it draws over the
 * graph (PRODUCT_DESIGN.md > Measuring canvas performance).
 */
export const perfStorage = {
  getShowPerfOverlay(): boolean {
    return localStorage.getItem(KEYS.showPerfOverlay) === 'true'
  },
  setShowPerfOverlay(value: boolean): void {
    localStorage.setItem(KEYS.showPerfOverlay, String(value))
  },
}

export const tagStorage = {
  /** The tag layer setting from before it was kept per workspace; a workspace with none saved starts from it */
  getShowTagNodes(): boolean {
    return localStorage.getItem(KEYS.showTagNodes) === 'true'
  },
}

/** The edge layers a workspace shows (PRODUCT_DESIGN.md > Edge layers per workspace) */
export interface EdgeLayers {
  manual: boolean
  storyline: boolean
  wikilink: boolean
  tag: boolean
}

export const edgeLayerStorage = {
  get(workspaceId: string): Partial<EdgeLayers> | null {
    try {
      const value = JSON.parse(localStorage.getItem(`nodus_edge_layers_${workspaceId}`) || 'null')
      return value && typeof value === 'object' ? value : null
    } catch {
      return null
    }
  },
  set(workspaceId: string, layers: EdgeLayers): void {
    localStorage.setItem(`nodus_edge_layers_${workspaceId}`, JSON.stringify(layers))
  },
}

/**
 * The collapsed tag nodes of each workspace, in the order they were collapsed
 * (PRODUCT_DESIGN.md > Collapsing a tag)
 */
export const collapsedTagStorage = {
  get(workspaceId: string): string[] {
    try {
      const value = JSON.parse(localStorage.getItem(`nodus_collapsed_tags_${workspaceId}`) || '[]')
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
    } catch {
      return []
    }
  },
  set(workspaceId: string, ids: string[]): void {
    const key = `nodus_collapsed_tags_${workspaceId}`
    if (ids.length === 0) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(ids))
  },
}

/**
 * Per-workspace memory storage for agent
 */
export const memoryStorage = {
  getMemories(workspaceId: string): string[] {
    const key = `nodus_memories_${workspaceId}`
    const data = localStorage.getItem(key)
    if (!data) return []
    try {
      return JSON.parse(data) as string[]
    } catch {
      return []
    }
  },
  addMemory(workspaceId: string, memory: string): void {
    const memories = this.getMemories(workspaceId)
    memories.push(memory)
    // Keep last 50 memories
    const trimmed = memories.slice(-50)
    localStorage.setItem(`nodus_memories_${workspaceId}`, JSON.stringify(trimmed))
  },
  clearMemories(workspaceId: string): void {
    localStorage.removeItem(`nodus_memories_${workspaceId}`)
  },
}

/**
 * Counts writes of the Zotero user id. localStorage is not reactive; reading
 * this makes the user id a dependency of whatever derives from it, such as
 * whether Zotero is connected (PRODUCT_DESIGN.md > Zotero connection state)
 */
const zoteroUserIdWrites = ref(0)

/**
 * Zotero Cloud API settings storage
 */
export const zoteroStorage = {
  getUserId(): string {
    void zoteroUserIdWrites.value
    return localStorage.getItem(KEYS.zoteroUserId) || ''
  },
  setUserId(value: string): void {
    localStorage.setItem(KEYS.zoteroUserId, value)
    zoteroUserIdWrites.value++
  },
  getApiKey(): string {
    return getApiKey('zotero')
  },
  setApiKey(value: string): void {
    setApiKey('zotero', value)
  },
  isConfigured(): boolean {
    return Boolean(this.getUserId() && this.getApiKey())
  },
  clear(): void {
    localStorage.removeItem(KEYS.zoteroUserId)
    zoteroUserIdWrites.value++
    setApiKey('zotero', '')
  },
}

/**
 * Storyline reading position storage
 * Remembers scroll position when returning to a storyline
 */
export const storylineReadingStorage = {
  _key(storylineId: string): string {
    return `nodus-storyline-position-${storylineId}`
  },

  getPosition(storylineId: string): { nodeIndex: number; scrollTop: number } | null {
    const data = localStorage.getItem(this._key(storylineId))
    if (!data) return null
    try {
      return JSON.parse(data) as { nodeIndex: number; scrollTop: number }
    } catch {
      return null
    }
  },

  setPosition(storylineId: string, nodeIndex: number, scrollTop: number): void {
    localStorage.setItem(this._key(storylineId), JSON.stringify({ nodeIndex, scrollTop }))
  },

  clearPosition(storylineId: string): void {
    localStorage.removeItem(this._key(storylineId))
  },
}

/**
 * Agent memory storage - session, stack, and facts
 * Workspace-scoped for multi-workspace support
 */
export const agentMemoryStorage = {
  // Key helpers
  _sessionKey(workspaceId: string): string {
    return `nodus_agent_session_${workspaceId}`
  },
  _stackKey(workspaceId: string): string {
    return `nodus_agent_stack_${workspaceId}`
  },

  // Session memory operations
  getSession(workspaceId: string): SessionMemory | null {
    const data = localStorage.getItem(this._sessionKey(workspaceId))
    if (!data) return null
    try {
      return JSON.parse(data) as SessionMemory
    } catch {
      return null
    }
  },

  setSession(workspaceId: string, session: SessionMemory): void {
    localStorage.setItem(this._sessionKey(workspaceId), JSON.stringify(session))
  },

  clearSession(workspaceId: string): void {
    localStorage.removeItem(this._sessionKey(workspaceId))
  },

  updateProgress(workspaceId: string, progress: number, completedAction?: string): void {
    const session = this.getSession(workspaceId)
    if (!session) return

    session.progress = Math.min(100, Math.max(0, progress))
    if (completedAction) {
      session.completed.push(completedAction)
    }
    this.setSession(workspaceId, session)
  },

  updateCurrentStep(workspaceId: string, step: string | null): void {
    const session = this.getSession(workspaceId)
    if (!session) return

    session.current_step = step
    this.setSession(workspaceId, session)
  },

  addBlocker(workspaceId: string, blocker: string): void {
    const session = this.getSession(workspaceId)
    if (!session) return

    if (!session.blockers.includes(blocker)) {
      session.blockers.push(blocker)
      this.setSession(workspaceId, session)
    }
  },

  // Stack (LIFO todo queue) operations
  getStack(workspaceId: string): StackTask[] {
    const data = localStorage.getItem(this._stackKey(workspaceId))
    if (!data) return []
    try {
      return JSON.parse(data) as StackTask[]
    } catch {
      return []
    }
  },

  pushTask(workspaceId: string, task: Omit<StackTask, 'id' | 'created_at'>): StackTask {
    const stack = this.getStack(workspaceId)
    const newTask: StackTask = {
      ...task,
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
    }
    stack.push(newTask)
    localStorage.setItem(this._stackKey(workspaceId), JSON.stringify(stack))
    return newTask
  },

  popTask(workspaceId: string): StackTask | null {
    const stack = this.getStack(workspaceId)
    if (stack.length === 0) return null

    const task = stack.pop()!
    localStorage.setItem(this._stackKey(workspaceId), JSON.stringify(stack))
    return task
  },

  peekTask(workspaceId: string): StackTask | null {
    const stack = this.getStack(workspaceId)
    return stack.length > 0 ? stack[stack.length - 1] : null
  },

  clearStack(workspaceId: string): void {
    localStorage.removeItem(this._stackKey(workspaceId))
  },

  // Combined getter for system prompt
  getAgentMemory(workspaceId: string): { session: SessionMemory | null; stack: StackTask[]; facts: string[] } {
    return {
      session: this.getSession(workspaceId),
      stack: this.getStack(workspaceId),
      facts: memoryStorage.getMemories(workspaceId),
    }
  },
}


/** The neighbourhood layout preference of the workspace a getter names, as useNeighborhoodMode takes it */
export function neighborhoodLayoutPreference(workspaceId: () => string | undefined) {
  return {
    get: () => canvasStorage.getNeighborhoodLayout(workspaceId()),
    set: (layout: NeighborhoodLayout) => canvasStorage.setNeighborhoodLayout(layout, workspaceId()),
  }
}
