<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { placeMenuInViewport } from '../utils/menuPlacement'
import type { Storyline, Workspace, Node, EntityNodeType } from '../../types'
import { ENTITY_NODE_TYPES } from '../../types'
import { canExportDrawing, type DrawingFormat } from '../../lib/drawingExport'

const props = defineProps<{
  visible: boolean
  position: { x: number; y: number }
  nodeId: string | null
  nodeCount: number
  /** Whether every affected card is pinned, so the item offers to unpin */
  pinned?: boolean
  /** On a tag node, whether the item collapses or expands its notes; null elsewhere */
  tagCollapse?: 'collapse' | 'expand' | null
  storylineSubmenu: boolean
  workspaceSubmenu: boolean
  entitySubmenu: boolean
  storylines: Storyline[]
  workspaces: Workspace[]
  entities: Node[]
  currentWorkspaceId: string | null
  hasDOI?: boolean
  doiCount?: number // Number of selected nodes with DOIs
  /** Number of selected nodes Zotero takes: citations and citation stubs */
  citationNodeCount?: number
}>()

const { t } = useI18n()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'fit-to-content', nodeId: string): void
  (e: 'toggle-pin'): void
  (e: 'toggle-collapse'): void
  (e: 'zoom-to-node', nodeId: string): void
  (e: 'open-link-picker'): void
  (e: 'delete-nodes'): void
  (e: 'export-selection'): void
  (e: 'print-to-pdf'): void
  (e: 'export-drawing', format: DrawingFormat): void
  (e: 'read-node'): void
  (e: 'add-to-storyline', storylineId: string): void
  (e: 'create-storyline'): void
  (e: 'move-to-workspace', workspaceId: string | null): void
  (e: 'update:storylineSubmenu', value: boolean): void
  (e: 'update:workspaceSubmenu', value: boolean): void
  (e: 'update:entitySubmenu', value: boolean): void
  (e: 'link-to-entity', entityId: string): void
  (e: 'create-entity', type: EntityNodeType): void
  (e: 'fetch-citations'): void
  (e: 'fetch-references'): void
  (e: 'fetch-both'): void
  (e: 'add-to-zotero'): void
}>()

const otherWorkspaces = computed(() => {
  return props.workspaces.filter(w => w.id !== props.currentWorkspaceId)
})

/**
 * Where the menu actually opens. The pointer position is the anchor, but a menu
 * anchored near an edge runs off screen, so it is measured once it is in the DOM
 * and placed from its real size (PRODUCT_DESIGN.md > Context Menu > Placement).
 */
const menuRef = ref<HTMLElement | null>(null)
const placement = ref({ x: 0, y: 0 })
const EDGE_MARGIN = 8

watch(
  [() => props.visible, () => props.position],
  async ([visible]) => {
    if (!visible) return
    // Anchor first so the menu is measured where it would have opened
    placement.value = { ...props.position }
    await nextTick()
    const el = menuRef.value
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    placement.value = placeMenuInViewport(
      props.position,
      { width, height },
      { width: window.innerWidth, height: window.innerHeight },
      EDGE_MARGIN
    )
  },
  { immediate: true }
)

// Check if submenu should flip to left side (menu too close to right edge).
// Measured from where the menu opens, not from the pointer, which are no longer
// the same once the menu has been placed.
const shouldFlipSubmenu = computed(() => {
  const submenuWidth = 200
  const menuWidth = 180
  const windowWidth = typeof window !== 'undefined' ? window.innerWidth : 1920
  return placement.value.x + menuWidth + submenuWidth > windowWidth - 20
})

// Entity type config for submenu
const entityTypeConfig: Record<EntityNodeType, { icon: string; label: string }> = {
  character: { icon: 'user', label: 'Characters' },
  location: { icon: 'map-pin', label: 'Locations' },
  citation: { icon: 'quote', label: 'Citations' },
  term: { icon: 'file-text', label: 'Terms' },
  item: { icon: 'box', label: 'Items' },
}

// Group entities by type
const entitiesByType = computed(() => {
  const grouped: Record<EntityNodeType, Node[]> = {
    character: [],
    location: [],
    citation: [],
    term: [],
    item: [],
  }
  for (const entity of props.entities) {
    const type = entity.node_type as EntityNodeType
    if (ENTITY_NODE_TYPES.includes(type)) {
      grouped[type].push(entity)
    }
  }
  return grouped
})

// Types that have entities
const entityTypesWithContent = computed(() => {
  return ENTITY_NODE_TYPES.filter(type => entitiesByType.value[type].length > 0)
})

function handleFitToContent() {
  if (props.nodeId) {
    emit('fit-to-content', props.nodeId)
    emit('close')
  }
}

function handleZoomToNode() {
  if (props.nodeId) {
    emit('zoom-to-node', props.nodeId)
    emit('close')
  }
}

function handleOpenLinkPicker() {
  emit('open-link-picker')
}

function handleReadNode() {
  emit('read-node')
  emit('close')
}

function handleExportSelection() {
  emit('export-selection')
  emit('close')
}

function handlePrintToPdf() {
  emit('print-to-pdf')
  emit('close')
}

// Where the web view's capture is connected (PRODUCT_DESIGN.md > Exporting the canvas as PNG or PDF)
const canExport = canExportDrawing()

function handleExportDrawing(format: DrawingFormat) {
  emit('export-drawing', format)
  emit('close')
}

function handleToggleCollapse() {
  emit('toggle-collapse')
  emit('close')
}

function handleTogglePin() {
  emit('toggle-pin')
  emit('close')
}

function handleDelete() {
  emit('delete-nodes')
  emit('close')
}

function handleAddToStoryline(storylineId: string) {
  emit('add-to-storyline', storylineId)
}

function handleCreateStoryline() {
  emit('create-storyline')
}

function handleMoveToWorkspace(workspaceId: string | null) {
  emit('move-to-workspace', workspaceId)
}

function handleFetchCitations() {
  emit('fetch-citations')
  emit('close')
}

function handleFetchReferences() {
  emit('fetch-references')
  emit('close')
}

function handleFetchBoth() {
  emit('fetch-both')
  emit('close')
}

function handleAddToZotero() {
  emit('add-to-zotero')
  emit('close')
}

function handleLinkToEntity(entityId: string) {
  emit('link-to-entity', entityId)
  emit('close')
}

function handleCreateEntity(type: EntityNodeType) {
  emit('create-entity', type)
  emit('close')
}
</script>

<template>
  <div
    v-if="visible"
    ref="menuRef"
    class="context-menu"
    :style="{ left: placement.x + 'px', top: placement.y + 'px' }"
    @click.stop
    @wheel.stop
  >
    <div class="context-menu-item" @click="handleFitToContent">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>
      </svg>
      <span>{{ t('contextMenu.fitToContent') }}</span>
    </div>

    <div class="context-menu-item" @click="handleZoomToNode">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="8"/>
        <path d="M21 21l-4.35-4.35"/>
      </svg>
      <span>{{ t('contextMenu.findOnCanvas') }}</span>
    </div>

    <div class="context-menu-item" @click="handleOpenLinkPicker">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
      </svg>
      <span>{{ t('contextMenu.linkTo') }}</span>
    </div>

    <!-- Link to Entity submenu -->
    <div
      class="context-menu-item has-submenu"
      @mouseenter="$emit('update:entitySubmenu', true)"
      @mouseleave="$emit('update:entitySubmenu', false)"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
        <circle cx="12" cy="7" r="4"/>
      </svg>
      <span>{{ t('contextMenu.linkToEntity') }}{{ nodeCount > 1 ? ` (${nodeCount})` : '' }}</span>
      <svg class="submenu-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 18 15 12 9 6"/>
      </svg>

      <!-- Entity submenu -->
      <div
        v-if="entitySubmenu"
        class="context-submenu entity-submenu"
        :class="{ 'flip-left': shouldFlipSubmenu }"
        :style="{ maxHeight: '250px', overflowY: 'auto' }"
        @wheel.stop
      >
        <template v-for="type in entityTypesWithContent" :key="type">
          <div class="submenu-section-header">{{ entityTypeConfig[type].label }}</div>
          <div
            v-for="entity in entitiesByType[type]"
            :key="entity.id"
            class="context-menu-item"
            @click="handleLinkToEntity(entity.id)"
          >
            <span class="entity-color-dot" :style="{ backgroundColor: entity.color_theme || '#6b7280' }"></span>
            <span>{{ entity.title }}</span>
          </div>
        </template>
        <div v-if="entityTypesWithContent.length > 0" class="context-menu-divider"></div>

        <!-- Create new entity options -->
        <div class="submenu-section-header">{{ t('contextMenu.createNew') }}</div>
        <div
          v-for="type in ENTITY_NODE_TYPES"
          :key="type"
          class="context-menu-item"
          @click="handleCreateEntity(type)"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          <span>New {{ entityTypeConfig[type].label.slice(0, -1) }}...</span>
        </div>
      </div>
    </div>

    <!-- Fetch Citations/References (for nodes with DOI) -->
    <template v-if="doiCount && doiCount > 0">
      <div class="context-menu-item" @click="handleFetchCitations">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 19V5M5 12l7-7 7 7"/>
        </svg>
        <span>{{ t('contextMenu.fetchCitations') }}{{ doiCount > 1 ? ` (${doiCount})` : '' }}</span>
      </div>
      <div class="context-menu-item" @click="handleFetchReferences">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 5v14M5 12l7 7 7-7"/>
        </svg>
        <span>{{ t('contextMenu.fetchReferences') }}{{ doiCount > 1 ? ` (${doiCount})` : '' }}</span>
      </div>
      <div class="context-menu-item" @click="handleFetchBoth">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 2v20M5 5l7 7 7-7M5 19l7-7 7 7"/>
        </svg>
        <span>{{ t('contextMenu.fetchBoth') }}{{ doiCount > 1 ? ` (${doiCount})` : '' }}</span>
      </div>
    </template>

    <!-- Add to Zotero (for citation nodes, PRODUCT_DESIGN.md > Zotero takes citation nodes) -->
    <div v-if="citationNodeCount && citationNodeCount > 0" class="context-menu-item" @click="handleAddToZotero">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
        <line x1="12" y1="6" x2="12" y2="14"/>
        <line x1="8" y1="10" x2="16" y2="10"/>
      </svg>
      <span>{{ t('contextMenu.addToZotero') }}{{ citationNodeCount > 1 ? ` (${citationNodeCount})` : '' }}</span>
    </div>

    <div class="context-menu-divider"></div>

    <div
      class="context-menu-item has-submenu"
      @mouseenter="$emit('update:storylineSubmenu', true)"
      @mouseleave="$emit('update:storylineSubmenu', false)"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
      </svg>
      <span>{{ t('contextMenu.addToStoryline') }}{{ nodeCount > 1 ? ` (${nodeCount})` : '' }}</span>
      <svg class="submenu-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 18 15 12 9 6"/>
      </svg>

      <!-- Storyline submenu -->
      <div
        v-if="storylineSubmenu"
        class="context-submenu"
        :class="{ 'flip-left': shouldFlipSubmenu }"
        :style="{ maxHeight: '250px', overflowY: 'auto' }"
        @wheel.stop
      >
        <div
          v-for="storyline in storylines"
          :key="storyline.id"
          class="context-menu-item"
          @click="handleAddToStoryline(storyline.id)"
        >
          <span>{{ storyline.title }}</span>
        </div>
        <div v-if="storylines.length > 0" class="context-menu-divider"></div>
        <div class="context-menu-item" @click="handleCreateStoryline">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/>
            <line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          <span>{{ t('contextMenu.newStoryline') }}</span>
        </div>
      </div>
    </div>

    <!-- Send to Workspace submenu -->
    <div
      class="context-menu-item has-submenu"
      @mouseenter="$emit('update:workspaceSubmenu', true)"
      @mouseleave="$emit('update:workspaceSubmenu', false)"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
      </svg>
      <span>{{ t('contextMenu.sendToWorkspace') }}{{ nodeCount > 1 ? ` (${nodeCount})` : '' }}</span>
      <svg class="submenu-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="9 18 15 12 9 6"/>
      </svg>

      <!-- Workspace submenu -->
      <div
        v-if="workspaceSubmenu"
        class="context-submenu"
        :class="{ 'flip-left': shouldFlipSubmenu }"
        :style="{ maxHeight: '250px', overflowY: 'auto' }"
        @wheel.stop
      >
        <div
          v-if="currentWorkspaceId !== null"
          class="context-menu-item"
          @click="handleMoveToWorkspace(null)"
        >
          <span>{{ t('contextMenu.defaultWorkspace') }}</span>
        </div>
        <div
          v-for="workspace in otherWorkspaces"
          :key="workspace.id"
          class="context-menu-item"
          @click="handleMoveToWorkspace(workspace.id)"
        >
          <span>{{ workspace.name }}</span>
        </div>
        <div v-if="otherWorkspaces.length === 0 && currentWorkspaceId === null" class="context-menu-item disabled">
          <span>{{ t('contextMenu.noOtherWorkspaces') }}</span>
        </div>
      </div>
    </div>

    <div class="context-menu-divider"></div>

    <div v-if="nodeId" class="context-menu-item" @click="handleReadNode">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
      </svg>
      <span>{{ t('contextMenu.readNode') }}</span>
    </div>

    <div class="context-menu-item" @click="handleExportSelection">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
      </svg>
      <span>{{ t('contextMenu.exportSelection') }}</span>
    </div>

    <div class="context-menu-item" @click="handlePrintToPdf">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="6 9 6 2 18 2 18 9"/>
        <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
        <rect x="6" y="14" width="12" height="8"/>
      </svg>
      <span>{{ t('contextMenu.printToPdf') }}</span>
    </div>

    <div v-if="canExport" class="context-menu-item" @click="handleExportDrawing('png')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2"/>
        <circle cx="8.5" cy="8.5" r="1.5"/>
        <polyline points="21 15 16 10 5 21"/>
      </svg>
      <span>{{ t('contextMenu.exportPng') }}</span>
    </div>

    <div v-if="canExport" class="context-menu-item" @click="handleExportDrawing('pdf')">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="12" y1="12" x2="12" y2="18"/>
        <polyline points="9 15 12 18 15 15"/>
      </svg>
      <span>{{ t('contextMenu.exportPdf') }}</span>
    </div>

    <div class="context-menu-divider"></div>

    <div v-if="tagCollapse" class="context-menu-item" @click="handleToggleCollapse">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline v-if="tagCollapse === 'collapse'" points="4 14 10 14 10 20"/>
        <polyline v-if="tagCollapse === 'collapse'" points="20 10 14 10 14 4"/>
        <polyline v-if="tagCollapse === 'expand'" points="15 3 21 3 21 9"/>
        <polyline v-if="tagCollapse === 'expand'" points="9 21 3 21 3 15"/>
      </svg>
      <span>{{ tagCollapse === 'collapse' ? t('contextMenu.collapseTag') : t('contextMenu.expandTag') }}</span>
    </div>

    <div class="context-menu-item" @click="handleTogglePin">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M9 3h6l-1 7 3 3v2H7v-2l3-3z"/>
        <line x1="12" y1="15" x2="12" y2="21"/>
      </svg>
      <span>{{ pinned ? t('contextMenu.unpin') : t('contextMenu.pin') }}</span>
    </div>

    <div class="context-menu-item danger" @click="handleDelete">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
      </svg>
      <span>{{ t('common.delete') }}</span>
    </div>
  </div>

  <!-- Click outside to close context menu -->
  <div
    v-if="visible"
    class="context-menu-backdrop"
    @click="$emit('close')"
    @contextmenu.prevent="$emit('close')"
  ></div>
</template>

<style scoped>
.context-submenu {
  max-height: 300px;
  overflow-y: auto;
  z-index: 1001;
}

.context-submenu.flip-left {
  left: auto;
  right: 100%;
}

.entity-submenu {
  /* Entity submenu may need smaller height due to sections */
}

.submenu-section-header {
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  padding: 6px 12px 4px;
}

.entity-color-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
</style>
