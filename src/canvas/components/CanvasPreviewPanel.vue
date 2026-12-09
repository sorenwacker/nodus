<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import NodePicker from '../../components/NodePicker.vue'
import LivePreviewEditor from '../../components/LivePreviewEditor.vue'
import { useNodesStore } from '../../stores/nodes'
import { useDisplayStore } from '../../stores/display'
import { splitFrontmatter, joinFrontmatter, upsertFrontmatterField } from '../../lib/contentParser'
import { extractFrontmatterField } from '../../lib/timelineDates'
import { openExternal } from '../../lib/tauri'
import { notifications$ } from '../../composables/useNotifications'
import { resolveWikilink, wikilinkExists } from '../../lib/wikilink'
import { useNodeAgent, type NodeAgentContext } from '../composables/agent/useNodeAgent'
import MarkdownContent from '../../components/MarkdownContent.vue'

const { t } = useI18n()
const store = useNodesStore()
const displayStore = useDisplayStore()
const { spellcheckEnabled } = storeToRefs(displayStore)
const nodeAgent = useNodeAgent()

const props = defineProps<{
  visible: boolean
  title: string
  content: string
  rawContent: string
  nodeId: string
  connectedNodes?: Array<{ title: string; content: string }>
}>()

const emit = defineEmits<{
  close: []
  zoomToNode: []
  openFullscreen: []
  save: [nodeId: string, content: string]
  saveTitle: [nodeId: string, title: string]
  renderMermaid: []
  contentUpdated: [nodeId: string, content: string]
  navigateToNode: [nodeId: string]
}>()

const isEditing = ref(false)
const editContent = ref('')
const editTitle = ref('')
const editorRef = ref<HTMLTextAreaElement | null>(null)
const liveEditorRef = ref<InstanceType<typeof LivePreviewEditor> | null>(null)
// Live preview unless Settings chooses the source (PRODUCT_DESIGN.md > Live preview editing)
const livePreview = computed(() => displayStore.livePreviewEnabled)

function linkTargetExists(target: string): boolean {
  return wikilinkExists(target, { nodes: store.nodes })
}

// `[[` typed in live preview: the picker opens below the cursor
function onLiveWikilinkTrigger(at: { top: number; left: number }) {
  linkPickerPosition.value = {
    top: Math.max(20, Math.min(at.top + 4, window.innerHeight - 320)),
    left: Math.max(20, Math.min(at.left, window.innerWidth - 340)),
  }
  showLinkPicker.value = true
}

// AI prompt state
const nodePrompt = ref('')
const isNodeLLMLoading = ref(false)

// Wikilink autocomplete state
const showLinkPicker = ref(false)
const linkPickerPosition = ref({ top: 0, left: 0 })
const wikilinkStart = ref(-1)

// Metadata header of the edited node: hidden from the editor, kept on save
let editingFrontmatter: string | null = null

// Date metadata editor (works at any zoom level, unlike the card chips)
const showDateEditor = ref(false)
const dateInput = ref('')
const dateEndInput = ref('')

const dateLabel = computed(() => {
  const date = extractFrontmatterField(props.rawContent, 'date')
  if (!date) return null
  const dateEnd = extractFrontmatterField(props.rawContent, 'date_end')
  return dateEnd ? `${date} – ${dateEnd}` : date
})

function openDateEditor() {
  dateInput.value = extractFrontmatterField(props.rawContent, 'date') || ''
  dateEndInput.value = extractFrontmatterField(props.rawContent, 'date_end') || ''
  showDateEditor.value = true
}

function saveDate() {
  let content = props.rawContent
  content = upsertFrontmatterField(content, 'date', dateInput.value || null)
  content = upsertFrontmatterField(content, 'date_end', dateEndInput.value || null)
  showDateEditor.value = false
  if (content !== props.rawContent) {
    emit('save', props.nodeId, content)
  }
}

// Tag editor (same store method as the card chips and MCP)
const showTagInput = ref(false)
const tagInput = ref('')

/**
 * Close every editor the panel holds for the node it shows. An editor opened
 * for one field belongs to that node, so changing the node or closing the
 * panel drops it without writing
 * (PRODUCT_DESIGN.md > Saving edits when the open node changes).
 */
function closeFieldEditors() {
  isEditing.value = false
  showDateEditor.value = false
  dateInput.value = ''
  dateEndInput.value = ''
  // Cleared before the input unmounts, so a blur on removal saves nothing
  tagInput.value = ''
  showTagInput.value = false
  showLinkPicker.value = false
  wikilinkStart.value = -1
}

watch(() => props.visible, (visible) => {
  if (!visible) closeFieldEditors()
})

watch(() => props.nodeId, closeFieldEditors)

const nodeTags = computed<string[]>(() => {
  const raw = store.getNode(props.nodeId)?.tags
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
})

async function addTag() {
  const tag = tagInput.value.replace(/^#/, '').trim()
  tagInput.value = ''
  showTagInput.value = false
  if (!tag || nodeTags.value.includes(tag)) return
  await store.updateNodeTags(props.nodeId, [...nodeTags.value, tag])
}

async function removeTag(tag: string) {
  await store.updateNodeTags(
    props.nodeId,
    nodeTags.value.filter(existing => existing !== tag)
  )
}

function startEditing() {
  const { frontmatter, body } = splitFrontmatter(props.rawContent)
  editingFrontmatter = frontmatter
  editContent.value = body
  editTitle.value = props.title
  isEditing.value = true
}

function saveAndClose() {
  if (editTitle.value !== props.title) {
    emit('saveTitle', props.nodeId, editTitle.value)
  }
  const fullContent = joinFrontmatter(editingFrontmatter, editContent.value)
  if (fullContent !== props.rawContent) {
    emit('save', props.nodeId, fullContent)
  }
  isEditing.value = false
}

function cancelEditing() {
  isEditing.value = false
  showLinkPicker.value = false
}

// Handle editor input for wikilink detection
function onEditorInput(e: Event) {
  const textarea = e.target as HTMLTextAreaElement
  const cursorPos = textarea.selectionStart
  const textBeforeCursor = editContent.value.slice(0, cursorPos)

  // Check if we just typed `[[`
  if (textBeforeCursor.endsWith('[[')) {
    wikilinkStart.value = cursorPos - 2
    showLinkPicker.value = true
    // Position the picker near the cursor
    nextTick(() => {
      if (editorRef.value) {
        const rect = editorRef.value.getBoundingClientRect()
        // Approximate picker dimensions
        const pickerWidth = 320
        const pickerHeight = 300
        // Calculate position, clamped to viewport
        let top = rect.top + 60
        let left = rect.left + 20
        const maxTop = window.innerHeight - pickerHeight - 20
        const maxLeft = window.innerWidth - pickerWidth - 20
        top = Math.max(20, Math.min(top, maxTop))
        left = Math.max(20, Math.min(left, maxLeft))
        linkPickerPosition.value = { top, left }
      }
    })
  } else if (showLinkPicker.value) {
    // Check if we're still inside a wikilink
    const textFromStart = editContent.value.slice(wikilinkStart.value, cursorPos)
    if (textFromStart.includes(']]') || !textFromStart.startsWith('[[')) {
      showLinkPicker.value = false
    }
  }
}

// Handle node selection from picker
function onLinkSelect(_nodeId: string, nodeTitle: string) {
  if (wikilinkStart.value >= 0 && editorRef.value) {
    const cursorPos = editorRef.value.selectionStart
    const before = editContent.value.slice(0, wikilinkStart.value)
    const after = editContent.value.slice(cursorPos)
    editContent.value = before + '[[' + nodeTitle + ']]' + after
    showLinkPicker.value = false

    // Restore focus and cursor position
    nextTick(() => {
      if (editorRef.value) {
        editorRef.value.focus()
        const newPos = wikilinkStart.value + nodeTitle.length + 4 // [[ + title + ]]
        editorRef.value.setSelectionRange(newPos, newPos)
      }
    })
  }
}

function closeLinkPicker() {
  showLinkPicker.value = false
}

function handleLinkPickerSelect(nodeId: string) {
  const node = store.getNode(nodeId)
  if (!node) return
  if (livePreview.value) {
    liveEditorRef.value?.insertWikilink(node.title)
    showLinkPicker.value = false
  } else {
    onLinkSelect(nodeId, node.title)
  }
}

// Handle wikilink click from MarkdownContent component
function handleWikilinkClick(target: string) {
  const linkedNode = resolveWikilink(target, {
    nodes: store.nodes,
  })
  if (linkedNode) {
    emit('navigateToNode', linkedNode.id)
  } else {
    notifications$.warning(`Node "${target}" not found`)
  }
}

// Handle keyboard in editor
function onEditorKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (showLinkPicker.value) {
      e.stopPropagation()
      showLinkPicker.value = false
    } else {
      cancelEditing()
    }
  }
}

// AI prompt handling
async function sendNodePrompt() {
  if (!nodePrompt.value.trim() || isNodeLLMLoading.value || !props.nodeId) return

  // Get current content - from edit buffer if editing, otherwise from props
  const currentContent = isEditing.value ? editContent.value : props.rawContent

  isNodeLLMLoading.value = true
  const prompt = nodePrompt.value
  nodePrompt.value = ''

  try {
    const ctx: NodeAgentContext = {
      nodeId: props.nodeId,
      nodeTitle: props.title || 'Untitled',
      nodeContent: currentContent,
      connectedNodes: props.connectedNodes || [],
      updateContent: async (content: string) => {
        if (isEditing.value) {
          editContent.value = content
        }
        emit('contentUpdated', props.nodeId, content)
      },
      updateTitle: async (title: string) => {
        emit('saveTitle', props.nodeId, title)
      },
    }

    await nodeAgent.run(prompt, ctx)
    setTimeout(() => emit('renderMermaid'), 100)
  } finally {
    isNodeLLMLoading.value = false
  }
}

function stopNodeAgent() {
  nodeAgent.stop()
  isNodeLLMLoading.value = false
}
</script>

<template>
  <Transition name="slide-in">
    <div
      v-if="visible"
      class="node-preview-panel"
      :class="{ 'is-editing': isEditing }"
      @wheel.stop
      @pointerdown.stop
      @pointerup.stop
      @click.stop
      @dblclick.stop
    >
      <div class="preview-header">
        <input
          v-if="isEditing"
          v-model="editTitle"
          class="preview-title-input"
          :spellcheck="spellcheckEnabled"
          :autocorrect="spellcheckEnabled ? 'on' : 'off'"
          :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
          @keydown.enter="saveAndClose"
          @keydown.escape="cancelEditing"
        />
        <h3 v-else @dblclick="startEditing">{{ title }}</h3>
        <button class="preview-close" @click="emit('close')">&times;</button>
      </div>

      <!-- Date metadata: view chip and inline editor -->
      <div class="preview-meta">
        <button
          v-if="!showDateEditor"
          class="preview-date-chip"
          :class="{ ghost: !dateLabel }"
          @click="openDateEditor"
        >
          {{ dateLabel || `+ ${t('canvas.node.setDate')}` }}
        </button>
        <template v-else>
          <input
            v-model.trim="dateInput"
            type="text"
            class="preview-date-input"
            :placeholder="t('canvas.node.datePlaceholder')"
            @keydown.enter="saveDate"
            @keydown.escape="showDateEditor = false"
          />
          <input
            v-model.trim="dateEndInput"
            type="text"
            class="preview-date-input"
            :placeholder="t('canvas.node.dateEndPlaceholder')"
            @keydown.enter="saveDate"
            @keydown.escape="showDateEditor = false"
          />
          <button class="preview-date-save" @click="saveDate">{{ t('common.save') }}</button>
        </template>

        <!-- Tags: chips with remove, plus add input -->
        <span v-for="tag in nodeTags" :key="tag" class="preview-tag-chip">
          #{{ tag }}
          <button class="preview-tag-remove" @click="removeTag(tag)">&times;</button>
        </span>
        <input
          v-if="showTagInput"
          v-model.trim="tagInput"
          type="text"
          class="preview-date-input preview-tag-input"
          :placeholder="t('canvas.node.addTagPlaceholder')"
          @keydown.enter="addTag"
          @keydown.escape="showTagInput = false"
          @blur="addTag"
        />
        <button
          v-else
          class="preview-date-chip ghost"
          :data-tooltip="t('canvas.node.addTag')"
          @click="showTagInput = true"
        >
          + #
        </button>
      </div>

      <!-- AI toolbar -->
      <div class="preview-ai-bar">
        <input
          v-model="nodePrompt"
          type="text"
          :placeholder="isNodeLLMLoading ? t('canvas.node.processing') : t('canvas.node.askPlaceholder')"
          class="preview-ai-input"
          :class="{ loading: isNodeLLMLoading }"
          :disabled="isNodeLLMLoading"
          @keydown.enter.stop="sendNodePrompt"
        />
        <button
          v-if="!isNodeLLMLoading"
          class="preview-ai-btn"
          :disabled="!nodePrompt.trim()"
          @click="sendNodePrompt"
        >
          AI
        </button>
        <button
          v-else
          class="preview-ai-btn preview-ai-stop"
          @click="stopNodeAgent"
        >
          Stop
        </button>
      </div>

      <!-- Edit mode -->
      <div v-if="isEditing" class="editor-wrapper">
        <LivePreviewEditor
          v-if="livePreview"
          ref="liveEditorRef"
          v-model="editContent"
          class="preview-editor live-panel-editor"
          :wikilink-exists="linkTargetExists"
          :spellcheck="spellcheckEnabled"
          @wikilink-trigger="onLiveWikilinkTrigger"
          @wikilink-cancel="closeLinkPicker"
          @open-wikilink="handleWikilinkClick"
          @open-url="openExternal"
          @keydown="onEditorKeydown"
        />
        <textarea
          v-else
          ref="editorRef"
          v-model="editContent"
          class="preview-editor"
          :spellcheck="spellcheckEnabled"
          :autocorrect="spellcheckEnabled ? 'on' : 'off'"
          :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
          @input="onEditorInput"
          @keydown="onEditorKeydown"
        ></textarea>

        <!-- Wikilink picker -->
        <NodePicker
          v-if="showLinkPicker"
          class="wikilink-picker"
          :style="{ position: 'fixed', top: linkPickerPosition.top + 'px', left: linkPickerPosition.left + 'px' }"
          :exclude-node-ids="[nodeId]"
          :allow-create="false"
          :show-search="true"
          @select="handleLinkPickerSelect"
          @close="closeLinkPicker"
        />
      </div>

      <!-- View mode -->
      <MarkdownContent
        v-else
        :content="rawContent"
        content-class="preview-content"
        @wikilink-click="handleWikilinkClick"
        @link-click="openExternal"
        @dblclick="startEditing"
      />

      <div class="preview-actions">
        <template v-if="isEditing">
          <button class="preview-btn-secondary" @click="cancelEditing">Cancel</button>
          <button class="preview-btn-primary" @click="saveAndClose">Save</button>
        </template>
        <template v-else>
          <button @click="startEditing">View / Edit</button>
          <button @click="emit('openFullscreen')">Fullscreen</button>
          <button @click="emit('zoomToNode')">Zoom</button>
        </template>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.preview-title-input {
  flex: 1;
  font-size: 1rem;
  font-weight: 600;
  padding: 4px 8px;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  background: var(--bg-surface);
  color: var(--text-main);
}

.preview-title-input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.preview-editor {
  flex: 1;
  min-height: 300px;
  padding: 16px;
  font-family: inherit;
  font-size: calc(13px * var(--font-scale, 1));
  line-height: 1.6;
  border: none;
  border-top: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--text-main);
  resize: none;
  overflow-y: auto;
}

/* Live preview scrolls in its own scroller and pads its own content */
.preview-editor.live-panel-editor {
  padding: 0;
  overflow: hidden;
}

.preview-editor:focus {
  outline: none;
}

.preview-btn-primary {
  background: var(--primary-color);
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-weight: 500;
}

.preview-btn-primary:hover {
  opacity: 0.9;
}

.preview-btn-secondary {
  background: transparent !important;
  color: var(--text-muted) !important;
  border: 1px solid var(--border-default) !important;
  padding: 6px 12px;
  border-radius: 4px;
  cursor: pointer;
}

.preview-btn-secondary:hover {
  background: var(--bg-surface-alt) !important;
  color: var(--text-main) !important;
}

.preview-content {
  cursor: text;
}

.preview-content :deep(a.wikilink) {
  color: var(--primary-color);
  cursor: pointer;
  text-decoration: none;
}

.preview-content :deep(a.wikilink:hover) {
  text-decoration: underline;
}

.preview-content :deep(a.wikilink.missing) {
  color: var(--danger-color, #dc2626);
  opacity: 0.7;
}

.preview-header h3 {
  cursor: text;
}

.editor-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  position: relative;
}

.wikilink-picker {
  z-index: 3000;
}

/* AI toolbar styles */
.preview-ai-bar {
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-default);
  background: var(--bg-surface-alt, rgba(0, 0, 0, 0.02));
}

.preview-ai-input {
  flex: 1;
  padding: 6px 10px;
  font-size: 13px;
  border: 1px solid var(--border-default);
  border-radius: 4px;
  background: var(--bg-surface);
  color: var(--text-main);
}

.preview-ai-input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.preview-ai-input.loading {
  opacity: 0.7;
  cursor: wait;
}

.preview-ai-input::placeholder {
  color: var(--text-muted);
}

.preview-ai-btn {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  border: none;
  border-radius: 4px;
  background: var(--primary-color);
  color: white;
  cursor: pointer;
  transition: opacity 0.15s;
}

.preview-ai-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.preview-ai-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.preview-ai-stop {
  background: var(--error-bg, #ef4444);
}

:global([data-theme='dark']) .preview-ai-bar {
  background: rgba(255, 255, 255, 0.03);
}
</style>
