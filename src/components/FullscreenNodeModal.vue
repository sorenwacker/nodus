<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import { useNodesStore } from '../stores/nodes'
import { useDisplayStore } from '../stores/display'
import {
  splitFrontmatter,
  joinFrontmatter,
  withDateFields,
  extractWikilinks,
} from '../lib/contentParser'
import { extractFrontmatterField } from '../lib/timelineDates'
import { openExternal } from '../lib/tauri'
import {
  renderMarkdown,
  renderPendingContent,
} from '../services/MarkdownRenderService'
import { isComment } from '../composables/useCommentMeta'
import NodePicker from './NodePicker.vue'
import LivePreviewEditor from './LivePreviewEditor.vue'
import AnchoredCommentList from './AnchoredCommentList.vue'
import NodeHistoryPanel from './NodeHistoryPanel.vue'
import type { NodeVersion } from '../types'

const props = defineProps<{
  nodeId: string | null
  visible: boolean
}>()

const { t } = useI18n()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'zoom-to-node', nodeId: string): void
  (e: 'render-mermaid'): void
  (e: 'navigate-to-node', title: string): void
}>()

const store = useNodesStore()
const displayStore = useDisplayStore()
const { spellcheckEnabled } = storeToRefs(displayStore)

// Local edit state
const editTitle = ref('')
const editContent = ref('')
const editorRef = ref<HTMLTextAreaElement | null>(null)
const liveEditorRef = ref<InstanceType<typeof LivePreviewEditor> | null>(null)
const previewRef = ref<HTMLDivElement | null>(null)

// Scroll sync state
let isScrollingSynced = false // Prevents infinite scroll loop
let scrollSyncTimeout: ReturnType<typeof setTimeout> | null = null

// Wikilink autocomplete state
const showLinkPicker = ref(false)
const linkPickerPosition = ref({ top: 0, left: 0 })
const wikilinkStart = ref(-1)

// Track if we have unsaved changes
const hasUnsavedChanges = ref(false)

// Live preview, or the Markdown source beside a preview. Each opening starts
// in the mode Settings chooses (PRODUCT_DESIGN.md > Live preview editing)
const livePreview = ref(displayStore.livePreviewEnabled)

function focusEditor() {
  if (livePreview.value) liveEditorRef.value?.focus()
  else editorRef.value?.focus()
}

// Earlier versions in place of the preview (PRODUCT_DESIGN.md > Node history)
const showHistory = ref(false)
const historyRefresh = ref(0)

// Auto-save timer, and what it was armed to write. The target is captured when
// the timer is armed rather than resolved when it fires: clicking a wikilink
// swaps the open node inside the debounce window, and the pending write belongs
// to the node whose keystrokes armed it
// (PRODUCT_DESIGN.md > Saving edits when the open node changes)
let saveTimeout: ReturnType<typeof setTimeout> | null = null

interface PendingSave {
  nodeId: string
  title: string
  content: string
  frontmatter: string | null
}
let pendingSave: PendingSave | null = null

// Load node data when nodeId changes
const node = computed(() => props.nodeId ? store.getNode(props.nodeId) : null)

/**
 * The node's point in time, which lives in the frontmatter.
 *
 * The only way to set it was the chip on a canvas card, and that chip needs a
 * card: it is hidden once semantic zoom collapses them and does not exist at
 * all in bubble mode, so a date could not be set from the very views a
 * timeline is built from. Editing it here writes the same frontmatter fields
 * through the same save path (canvas > CanvasNodeCard).
 */
const dateInput = ref('')
const dateEndInput = ref('')

// Metadata header of the loaded node: hidden from the editor, kept on save
let editingFrontmatter: string | null = null

/** Fill the buffers from the stored node */
function loadFromNode() {
  if (!node.value) return
  editTitle.value = node.value.title || ''
  const { frontmatter, body } = splitFrontmatter(node.value.markdown_content || '')
  editingFrontmatter = frontmatter
  const stored = node.value.markdown_content || ''
  dateInput.value = extractFrontmatterField(stored, 'date') || ''
  dateEndInput.value = extractFrontmatterField(stored, 'date_end') || ''
  editContent.value = body
  hasUnsavedChanges.value = false
}

watch(() => props.nodeId, (id) => {
  // Store the previous node's keystrokes before the buffers are replaced
  void flushPendingSave()
  if (id) loadFromNode()
}, { immediate: true })

/**
 * Make an earlier version current. The keystrokes still on the timer are
 * written first, so they are not written over the restored text afterwards;
 * the restore itself is one undo step (PRODUCT_DESIGN.md > Node history).
 */
async function restoreVersion(version: NodeVersion) {
  await flushPendingSave()
  await store.restoreNodeVersion(version)
  loadFromNode()
  historyRefresh.value++
  await triggerRender()
}

// Reset state when modal closes
watch(() => props.visible, async (visible) => {
  if (!visible) {
    // Store any pending changes rather than dropping them
    await flushPendingSave()
    showLinkPicker.value = false
    showHistory.value = false
  } else {
    livePreview.value = displayStore.livePreviewEnabled
    // Focus editor when modal opens
    await nextTick()
    focusEditor()
    // Render pending math and mermaid (with proper timing)
    await triggerRender()
  }
})

// Helper to check if wikilink target exists
function wikilinkExists(target: string): boolean {
  return store.filteredNodes.some(
    n => n.title.toLowerCase() === target.toLowerCase()
  )
}

/**
 * Comment nodes anchored in this node's text.
 *
 * A comment is a node of its own, tied to the text it annotates by a wikilink
 * written at that point (PRODUCT_DESIGN.md > Anchored nodes). The reader shows
 * them because it walks a storyline and meets them in sequence; this view has
 * only the one node, so it resolves the anchors itself - otherwise a note
 * written against this text is invisible in the very place it is being edited.
 */
const anchoredComments = computed(() => {
  const content = editContent.value
  if (!content) return []
  // Through the shared parser, not a second copy of the pattern: an inline copy
  // here already disagreed with it about an empty alias
  const linked = extractWikilinks(content)
  if (linked.size === 0) return []
  return store.filteredNodes.filter(
    n => isComment(n) && linked.has(n.title.toLowerCase())
  )
})

// The source mode's preview; live preview draws the text itself
const renderedContent = computed(() => {
  if (livePreview.value || !editContent.value) return ''
  return renderMarkdown(editContent.value, { wikilinkExists })
})

// Trigger async rendering with proper timing
async function triggerRender() {
  if (!props.visible) return
  await nextTick()
  // Wait for transition/DOM to settle
  await new Promise(resolve => requestAnimationFrame(resolve))
  if (previewRef.value) {
    await renderPendingContent(previewRef.value)
  }
}

// Watch for content changes and trigger async rendering
watch(renderedContent, triggerRender)

// Also watch for when previewRef becomes available
watch(() => previewRef.value, (el) => {
  if (el && props.visible) {
    triggerRender()
  }
})

function applyDate() {
  // Through withDateFields, which the MCP handlers and the agent tools also
  // use: a third way of writing a date would let the three surfaces disagree
  const full = joinFrontmatter(editingFrontmatter, editContent.value)
  const withDates = withDateFields(full, dateInput.value, dateEndInput.value)
  editingFrontmatter = splitFrontmatter(withDates).frontmatter
  scheduleSave()
}

// Schedule auto-save with debounce, recording what to write and where
function scheduleSave() {
  if (!props.nodeId) return
  hasUnsavedChanges.value = true
  pendingSave = {
    nodeId: props.nodeId,
    title: editTitle.value,
    content: editContent.value,
    frontmatter: editingFrontmatter,
  }
  if (saveTimeout) clearTimeout(saveTimeout)
  saveTimeout = setTimeout(() => {
    void flushPendingSave()
  }, 500)
}

/** Write the pending edit to the node it was armed for, if there is one */
async function flushPendingSave() {
  if (saveTimeout) {
    clearTimeout(saveTimeout)
    saveTimeout = null
  }
  const target = pendingSave
  pendingSave = null
  if (!target) return

  const stored = store.getNode(target.nodeId)
  if (!stored) return

  // Only write what actually differs from what is stored
  if (target.title !== stored.title) {
    await store.updateNodeTitle(target.nodeId, target.title)
  }
  const fullContent = joinFrontmatter(target.frontmatter, target.content)
  if (fullContent !== stored.markdown_content) {
    await store.updateNodeContent(target.nodeId, fullContent)
  }

  hasUnsavedChanges.value = false
}

/** Write the open node's current buffers at once, for Cmd+S and explicit saves */
async function save() {
  if (!props.nodeId) return
  pendingSave = {
    nodeId: props.nodeId,
    title: editTitle.value,
    content: editContent.value,
    frontmatter: editingFrontmatter,
  }
  await flushPendingSave()
}

// Handle title change
function onTitleInput() {
  scheduleSave()
}

// Handle content change
function onContentInput() {
  scheduleSave()

  // Check for wikilink trigger
  const textarea = editorRef.value
  if (!textarea) return

  const cursorPos = textarea.selectionStart
  const textBeforeCursor = editContent.value.slice(0, cursorPos)

  // Check if we just typed `[[`
  if (textBeforeCursor.endsWith('[[')) {
    wikilinkStart.value = cursorPos - 2
    showLinkPicker.value = true
    nextTick(() => {
      if (editorRef.value) {
        const rect = editorRef.value.getBoundingClientRect()
        const pickerWidth = 260 // NodePicker width + padding
        const pickerHeight = 300 // Approximate height

        // Calculate position, ensuring it stays within viewport
        let top = rect.top + 80
        let left = rect.left + rect.width / 2 - pickerWidth / 2

        // Clamp to viewport bounds
        const maxTop = window.innerHeight - pickerHeight - 20
        const maxLeft = window.innerWidth - pickerWidth - 20
        top = Math.max(20, Math.min(top, maxTop))
        left = Math.max(20, Math.min(left, maxLeft))

        linkPickerPosition.value = { top, left }
      }
    })
  } else if (showLinkPicker.value) {
    const textFromStart = editContent.value.slice(wikilinkStart.value, cursorPos)
    if (textFromStart.includes(']]') || !textFromStart.startsWith('[[')) {
      showLinkPicker.value = false
    }
  }
}

// Typing in live preview; an identical value is the editor echoing a text set here
function onLiveInput(value: string) {
  if (value === editContent.value) return
  editContent.value = value
  scheduleSave()
}

// `[[` typed in live preview: the picker opens below the cursor
function onLiveWikilinkTrigger(at: { top: number; left: number }) {
  const pickerWidth = 260
  const pickerHeight = 300
  linkPickerPosition.value = {
    top: Math.max(20, Math.min(at.top + 4, window.innerHeight - pickerHeight - 20)),
    left: Math.max(20, Math.min(at.left, window.innerWidth - pickerWidth - 20)),
  }
  showLinkPicker.value = true
}

// Handle node selection from picker
function onLinkSelect(_nodeId: string, nodeTitle: string) {
  if (wikilinkStart.value >= 0 && editorRef.value) {
    const cursorPos = editorRef.value.selectionStart
    const before = editContent.value.slice(0, wikilinkStart.value)
    const after = editContent.value.slice(cursorPos)
    editContent.value = before + '[[' + nodeTitle + ']]' + after
    showLinkPicker.value = false
    scheduleSave()

    nextTick(() => {
      if (editorRef.value) {
        editorRef.value.focus()
        const newPos = wikilinkStart.value + nodeTitle.length + 4
        editorRef.value.setSelectionRange(newPos, newPos)
      }
    })
  }
}

function closeLinkPicker() {
  showLinkPicker.value = false
}

function handleLinkPickerSelect(selectedNodeId: string) {
  const selectedNode = store.getNode(selectedNodeId)
  if (!selectedNode) return
  if (livePreview.value) {
    liveEditorRef.value?.insertWikilink(selectedNode.title)
    showLinkPicker.value = false
  } else {
    onLinkSelect(selectedNodeId, selectedNode.title)
  }
}

// Keyboard handler
function onKeydown(e: KeyboardEvent) {
  // Escape closes modal
  if (e.key === 'Escape') {
    if (showLinkPicker.value) {
      e.stopPropagation()
      showLinkPicker.value = false
    } else {
      save()
      emit('close')
    }
    return
  }

  // Cmd/Ctrl+S saves immediately
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault()
    save()
    return
  }

  // Cmd/Ctrl+C - handle copy manually for Tauri WebView compatibility
  if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
    const selection = window.getSelection()
    if (selection && selection.toString().trim()) {
      e.preventDefault()
      navigator.clipboard.writeText(selection.toString()).catch(err => {
        console.error('Failed to copy:', err)
      })
    }
  }
}

// Scroll sync between editor and preview
function onEditorScroll() {
  if (isScrollingSynced || !editorRef.value || !previewRef.value) return

  const editor = editorRef.value
  const preview = previewRef.value

  // Calculate scroll percentage in editor
  const maxScroll = editor.scrollHeight - editor.clientHeight
  if (maxScroll <= 0) return
  const scrollPercent = editor.scrollTop / maxScroll

  // Apply to preview
  isScrollingSynced = true
  const previewMaxScroll = preview.scrollHeight - preview.clientHeight
  preview.scrollTop = scrollPercent * previewMaxScroll

  // Reset flag after a longer delay to prevent momentum feedback loop
  if (scrollSyncTimeout) clearTimeout(scrollSyncTimeout)
  scrollSyncTimeout = setTimeout(() => {
    isScrollingSynced = false
  }, 150)
}

function onPreviewScroll() {
  if (isScrollingSynced || !editorRef.value || !previewRef.value) return

  const editor = editorRef.value
  const preview = previewRef.value

  // Calculate scroll percentage in preview
  const maxScroll = preview.scrollHeight - preview.clientHeight
  if (maxScroll <= 0) return
  const scrollPercent = preview.scrollTop / maxScroll

  // Apply to editor
  isScrollingSynced = true
  const editorMaxScroll = editor.scrollHeight - editor.clientHeight
  editor.scrollTop = scrollPercent * editorMaxScroll

  // Reset flag after a longer delay to prevent momentum feedback loop
  if (scrollSyncTimeout) clearTimeout(scrollSyncTimeout)
  scrollSyncTimeout = setTimeout(() => {
    isScrollingSynced = false
  }, 150)
}

// Handle clicks in preview content (for external links and wikilinks)
function handlePreviewClick(e: MouseEvent) {
  const target = e.target as HTMLElement
  const link = target.closest('a')
  if (link) {
    e.preventDefault()
    e.stopPropagation()
    // Check if it's a wikilink
    if (link.classList.contains('wikilink')) {
      const linkTarget = link.dataset.target
      if (linkTarget) {
        emit('navigate-to-node', linkTarget)
      }
    } else if (link.href) {
      // External link - open in system browser
      openExternal(link.href)
    }
  }
}

// Handle zoom to node action
function handleZoomToNode() {
  if (props.nodeId) {
    save()
    emit('zoom-to-node', props.nodeId)
    emit('close')
  }
}

// Close modal
function handleClose() {
  save()
  emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  if (saveTimeout) {
    clearTimeout(saveTimeout)
  }
  if (scrollSyncTimeout) {
    clearTimeout(scrollSyncTimeout)
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="visible && nodeId"
        class="fullscreen-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fullscreen-node-title"
        @wheel.stop
      >
        <div class="fullscreen-modal-content">
          <!-- Header -->
          <div class="fullscreen-modal-header">
            <input
              v-model="editTitle"
              class="fullscreen-title-input"
              :placeholder="t('fullscreen.untitled')"
              :spellcheck="spellcheckEnabled"
              :autocorrect="spellcheckEnabled ? 'on' : 'off'"
              :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
              @input="onTitleInput"
              @keydown.enter.prevent="focusEditor()"
            />
            <div class="fullscreen-header-actions">
              <input
                v-model.trim="dateInput"
                type="text"
                class="fullscreen-date-input"
                :placeholder="t('canvas.node.datePlaceholder')"
                @change="applyDate"
              />
              <input
                v-model.trim="dateEndInput"
                type="text"
                class="fullscreen-date-input"
                :placeholder="t('canvas.node.dateEndPlaceholder')"
                @change="applyDate"
              />
              <span v-if="hasUnsavedChanges" class="unsaved-indicator">{{ t('fullscreen.unsaved') }}</span>
              <button class="fullscreen-close-btn" :aria-label="t('common.close')" @click="handleClose">
                &times;
              </button>
            </div>
          </div>

          <!-- Live preview, or the source beside its preview -->
          <div class="fullscreen-modal-body" :class="{ 'live-mode': livePreview }">
            <div v-if="livePreview" class="live-pane">
              <LivePreviewEditor
                ref="liveEditorRef"
                class="live-editor"
                :model-value="editContent"
                :wikilink-exists="wikilinkExists"
                :spellcheck="spellcheckEnabled"
                :placeholder="t('fullscreen.contentPlaceholder')"
                @update:model-value="onLiveInput"
                @wikilink-trigger="onLiveWikilinkTrigger"
                @wikilink-cancel="closeLinkPicker"
                @open-wikilink="target => emit('navigate-to-node', target)"
                @open-url="openExternal"
              />
              <AnchoredCommentList :comments="anchoredComments" :wikilink-exists="wikilinkExists" />
            </div>

            <!-- Editor pane -->
            <div v-else class="editor-pane">
              <div class="pane-header">{{ t('fullscreen.editor') }}</div>
              <textarea
                ref="editorRef"
                v-model="editContent"
                class="fullscreen-editor"
                :placeholder="t('fullscreen.contentPlaceholder')"
                :spellcheck="spellcheckEnabled"
                :autocorrect="spellcheckEnabled ? 'on' : 'off'"
                :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
                @input="onContentInput"
                @scroll="onEditorScroll"
              ></textarea>
            </div>

            <!-- Wikilink picker -->
            <NodePicker
              v-if="showLinkPicker"
              class="wikilink-picker"
              :style="{ position: 'fixed', top: linkPickerPosition.top + 'px', left: linkPickerPosition.left + 'px' }"
              :exclude-node-ids="nodeId ? [nodeId] : []"
              :allow-create="false"
              :show-search="true"
              @select="handleLinkPickerSelect"
              @close="closeLinkPicker"
            />

            <!-- Earlier versions, beside the text -->
            <NodeHistoryPanel
              v-if="showHistory && nodeId"
              :node-id="nodeId"
              :refresh="historyRefresh"
              @restore="restoreVersion"
              @close="showHistory = false"
            />

            <!-- Preview pane -->
            <div v-else-if="!livePreview" class="preview-pane">
              <div class="pane-header">{{ t('fullscreen.preview') }}</div>
              <!-- Safe: renderMarkdown returns sanitizeHtml() output, so this
                   markup has already been through DOMPurify -->
              <!-- eslint-disable vue/no-v-html -->
              <div
                ref="previewRef"
                class="fullscreen-preview node-content"
                @scroll="onPreviewScroll"
                @click="handlePreviewClick"
                v-html="renderedContent"
              ></div>
              <!-- eslint-enable vue/no-v-html -->
              <AnchoredCommentList :comments="anchoredComments" :wikilink-exists="wikilinkExists" />
            </div>
          </div>

          <!-- Footer -->
          <div class="fullscreen-modal-footer">
            <div class="footer-left">
              <button class="fullscreen-btn-secondary" @click="handleZoomToNode">
                {{ t('fullscreen.zoomToNode') }}
              </button>
              <button
                class="fullscreen-btn-secondary mode-toggle"
                :class="{ active: !livePreview }"
                @click="livePreview = !livePreview"
              >
                {{ livePreview ? t('fullscreen.sourceMode') : t('fullscreen.livePreview') }}
              </button>
              <button
                class="fullscreen-btn-secondary history-toggle"
                :class="{ active: showHistory }"
                @click="showHistory = !showHistory"
              >
                {{ t('fullscreen.history') }}
              </button>
            </div>
            <div class="footer-hint">
              <kbd>Esc</kbd> to close &nbsp;&middot;&nbsp; <kbd>Cmd+S</kbd> to save
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Fills the application window: the view replaces the canvas while it is
   open rather than floating over it (features.md > Fullscreen Editor) */
.fullscreen-modal-backdrop {
  position: fixed;
  inset: 0;
  background: var(--bg-surface);
  display: flex;
  z-index: 10000;
}

.fullscreen-modal-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Header */
.fullscreen-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  border-bottom: 1px solid var(--border-default);
  gap: 16px;
}

.fullscreen-title-input {
  flex: 1;
  font-size: 1.25rem;
  font-weight: 600;
  padding: 8px 12px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-md);
  background: var(--bg-surface-alt);
  color: var(--text-main);
}

.fullscreen-title-input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.fullscreen-header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.unsaved-indicator {
  font-size: 12px;
  color: var(--warning-color);
  font-weight: 500;
}

.fullscreen-close-btn {
  background: none;
  border: none;
  font-size: 28px;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0 4px;
  line-height: 1;
}

.fullscreen-close-btn:hover {
  color: var(--text-main);
}

/* Body - split view */
.fullscreen-modal-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}

.editor-pane,
.preview-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.editor-pane {
  border-right: 1px solid var(--border-default);
  position: relative;
}

.pane-header {
  padding: 8px 16px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
  background: var(--bg-surface-alt);
  border-bottom: 1px solid var(--border-subtle);
}

.fullscreen-editor {
  flex: 1;
  padding: 16px;
  font-family: ui-monospace, 'SF Mono', Menlo, Monaco, 'Cascadia Mono', monospace;
  font-size: calc(14px * var(--font-scale, 1));
  line-height: 1.6;
  border: none;
  background: var(--bg-surface);
  color: var(--text-main);
  resize: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
}

.fullscreen-editor:focus {
  outline: none;
}

.fullscreen-preview {
  flex: 1;
  padding: 16px 24px;
  overflow-y: auto;
  font-size: calc(14px * var(--font-scale, 1));
  line-height: 1.7;
  overscroll-behavior: contain;
  user-select: text;
  -webkit-user-select: text;
  cursor: text;
  min-height: 0;
}

.fullscreen-date-input {
  width: 150px;
  padding: 4px 8px;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  background: var(--bg-input, var(--bg-surface));
  color: var(--text-main);
  font-size: calc(12px * var(--font-scale, 1));
}

/* Mermaid diagram text visibility */
.fullscreen-preview :deep(.mermaid) svg text,
.fullscreen-preview :deep(.mermaid) svg .nodeLabel,
.fullscreen-preview :deep(.mermaid) svg .label,
.fullscreen-preview :deep(.mermaid) svg foreignObject div,
.fullscreen-preview :deep(.mermaid) svg foreignObject span {
  fill: var(--text-main, #1a1a1a) !important;
  color: var(--text-main, #1a1a1a) !important;
}

.fullscreen-preview :deep(.mermaid-wrapper) {
  margin: 16px 0;
  overflow-x: auto;
}

.fullscreen-preview :deep(.mermaid) {
  display: flex;
  justify-content: center;
}

.fullscreen-preview :deep(.mermaid) svg {
  max-width: 100%;
  height: auto;
}

/* Live preview: one column at a reading width */
.live-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.live-editor {
  width: 100%;
  max-width: 800px;
  margin: 0 auto;
  font-size: calc(16px * var(--font-scale, 1));
}

/* Footer */
.fullscreen-modal-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 24px;
  border-top: 1px solid var(--border-default);
  background: var(--bg-surface-alt);
}

.footer-left {
  display: flex;
  gap: 8px;
}

.fullscreen-btn-secondary {
  background: transparent;
  color: var(--text-secondary);
  border: 1px solid var(--border-default);
  padding: 8px 16px;
  border-radius: var(--radius-md);
  cursor: pointer;
  font-weight: 500;
  font-size: 13px;
}

.fullscreen-btn-secondary:hover {
  background: var(--bg-elevated);
  color: var(--text-main);
}

.mode-toggle.active,
.history-toggle.active {
  background: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
}

.mode-toggle.active:hover,
.history-toggle.active:hover {
  background: var(--primary-hover);
}

.footer-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.footer-hint kbd {
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  background: var(--bg-elevated);
  padding: 2px 6px;
  border-radius: 3px;
  border: 1px solid var(--border-default);
  font-size: 11px;
}

/* Wikilink picker */
.wikilink-picker {
  z-index: 10001;
}

/* Transitions */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}

.fade-enter-active .fullscreen-modal-content,
.fade-leave-active .fullscreen-modal-content {
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.fade-enter-from .fullscreen-modal-content,
.fade-leave-to .fullscreen-modal-content {
  transform: scale(0.95);
  opacity: 0;
}
</style>
