<script setup lang="ts">
/**
 * A note's text being edited - in the fullscreen editor, a card on the canvas,
 * a section of the reader or the preview panel: live preview, or the Markdown
 * source when Settings chooses it (PRODUCT_DESIGN.md > Live preview editing).
 *
 * It also runs linking while typing for both kinds of editor, so every view
 * links the same way (PRODUCT_DESIGN.md > Live preview editing > Linking while
 * typing).
 */
import { computed, getCurrentInstance, h, nextTick, onBeforeUnmount, ref, render, watchEffect } from 'vue'
import { useDisplayStore } from '../stores/display'
import { useNodesStore } from '../stores/nodes'
import { wikilinkExists } from '../lib/wikilink'
import { joinFrontmatter, splitFrontmatter } from '../lib/contentParser'
import { linkReplacement, openLinkAt, suggestionsFor, type OpenLink } from '../lib/wikilinkSuggest'
import { NEW_CARD_SIZE, cardRect, placeCard } from '../lib/cardPlacement'
import LivePreviewEditor from './LivePreviewEditor.vue'
import WikilinkSuggest from './WikilinkSuggest.vue'


const props = withDefaults(
  defineProps<{
    modelValue: string
    /** The note being edited: left out of the list, and where a created note goes */
    nodeId?: string | null
    /** Overrides the Settings choice, as the fullscreen editor's toggle does */
    mode?: 'live' | 'source'
    /** Set aside a leading frontmatter block; off for a caller that already did */
    hideFrontmatter?: boolean
    /** Off unless set, as in the reader, which never checked spelling */
    spellcheckEnabled?: boolean
    placeholder?: string
  }>(),
  { nodeId: null, mode: undefined, hideFrontmatter: true, spellcheckEnabled: false, placeholder: '' }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  /** Focus left the editor: the caller decides whether that ends the edit */
  (e: 'save', event: FocusEvent): void
  (e: 'keydown', event: KeyboardEvent): void
  /** Cmd/Ctrl-click on a link, for a caller that handles clicks on content */
  (e: 'content-click', event: MouseEvent): void
  (e: 'open-wikilink', target: string): void
  (e: 'open-url', url: string): void
}>()

const display = useDisplayStore()
const store = useNodesStore()
const live = computed(() => (props.mode ? props.mode === 'live' : display.livePreviewEnabled))
const liveRef = ref<InstanceType<typeof LivePreviewEditor> | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)

const parts = computed(() =>
  props.hideFrontmatter ? splitFrontmatter(props.modelValue) : { frontmatter: null, body: props.modelValue }
)

function onInput(body: string) {
  emit('update:modelValue', joinFrontmatter(parts.value.frontmatter, body))
}

function exists(target: string): boolean {
  return wikilinkExists(target, { nodes: store.filteredNodes })
}

// Focus moving between parts of the editor is not leaving it
function onFocusOut(event: FocusEvent) {
  const root = event.currentTarget as HTMLElement
  if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return
  emit('save', event)
}

function onClick(event: MouseEvent) {
  if ((event.metaKey || event.ctrlKey) && (event.target as HTMLElement).closest('a')) emit('content-click', event)
}

// ---- Linking while typing ----

const link = ref<OpenLink | null>(null)
const highlight = ref(0)
const listAt = ref({ top: 0, left: 0 })
/** The text and cursor the link was last read from */
let text = ''
let cursor = 0
/** A link closed with Escape stays closed while it is typed on */
let dismissedStart = -1

const suggestions = computed(() =>
  link.value ? suggestionsFor(link.value.query, store.filteredNodes, { excludeId: props.nodeId ?? undefined }) : []
)

/** Read the link at the cursor; a list opens only on typing */
function readLink(at: { text: string; head: number; typed: boolean }) {
  text = at.text
  cursor = at.head
  const found = openLinkAt(at.text, at.head)
  if (!found) dismissedStart = -1
  if (!found || found.start === dismissedStart || (!link.value && !at.typed)) {
    link.value = null
    return
  }
  if (!link.value || link.value.query !== found.query) highlight.value = 0
  link.value = found
  listAt.value = live.value ? liveRef.value!.caretCoords() : textareaCoords()
}

/** The textarea reports no caret position; the list opens below its top line */
function textareaCoords() {
  const box = textareaRef.value?.getBoundingClientRect()
  return box ? { top: box.top + 28, left: box.left + 16 } : { top: 0, left: 0 }
}

/** Handle a list key; false when the list is closed and the key is the text's */
function listKey(key: string): boolean {
  if (!link.value) return false
  const count = suggestions.value.length
  if (key === 'ArrowDown') highlight.value = count ? (highlight.value + 1) % count : 0
  else if (key === 'ArrowUp') highlight.value = count ? (highlight.value - 1 + count) % count : 0
  else if (key === 'Enter' || key === 'Tab') {
    if (!count) return false
    void choose(highlight.value)
  } else if (key === 'Escape') {
    dismissedStart = link.value.start
    link.value = null
  } else return false
  return true
}

/** Write the chosen link, creating its note first when it is new */
async function choose(index: number) {
  const open = link.value
  const item = suggestions.value[index]
  if (!open || !item) return
  link.value = null
  if (item.create) await createBeside(item.title)
  const { from, to, insert } = linkReplacement(text, cursor, open, item.title)
  if (live.value) {
    liveRef.value?.replaceRange(from, to, insert)
    return
  }
  onInput(text.slice(0, from) + insert + text.slice(to))
  await nextTick()
  textareaRef.value?.focus()
  textareaRef.value?.setSelectionRange(from + insert.length, from + insert.length)
}

/** A new note beside the one being edited, in its workspace */
async function createBeside(title: string) {
  const anchor = props.nodeId ? store.getNode(props.nodeId) : undefined
  const position = placeCard({
    anchor: anchor ? cardRect(anchor) : { x: 100, y: 100 },
    size: NEW_CARD_SIZE,
    others: store.filteredNodes.map(cardRect),
  })
  await store.createNode({
    title,
    node_type: 'note',
    markdown_content: '',
    canvas_x: position.x,
    canvas_y: position.y,
    workspace_id: anchor?.workspace_id ?? undefined,
  })
}

function onTextareaInput(event: Event) {
  const area = event.target as HTMLTextAreaElement
  onInput(area.value)
  readLink({ text: area.value, head: area.selectionStart, typed: true })
}

function onTextareaCursor() {
  const area = textareaRef.value
  if (area && link.value) readLink({ text: area.value, head: area.selectionStart, typed: false })
}

function onTextareaKeydown(event: KeyboardEvent) {
  if (listKey(event.key)) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  emit('keydown', event)
}

// The list is drawn into the page itself, outside this component, which keeps
// a single root: the caller's class and scoped styles then reach the editor
const appContext = getCurrentInstance()!.appContext
let listHost: HTMLElement | null = null

function removeList() {
  if (!listHost) return
  render(null, listHost)
  listHost.remove()
  listHost = null
}

watchEffect(() => {
  if (!link.value || !suggestions.value.length) return removeList()
  if (!listHost) listHost = document.body.appendChild(document.createElement('div'))
  const list = h(WikilinkSuggest, {
    suggestions: suggestions.value,
    highlight: highlight.value,
    top: listAt.value.top,
    left: listAt.value.left,
    onChoose: choose,
    onHover: (index: number) => (highlight.value = index),
  })
  list.appContext = appContext
  render(list, listHost)
})

onBeforeUnmount(removeList)

function focus() {
  if (live.value) liveRef.value?.focus()
  else textareaRef.value?.focus()
}

/** The textarea in source mode, for a caller that syncs its scrolling */
function textarea(): HTMLTextAreaElement | null {
  return live.value ? null : textareaRef.value
}

defineExpose({ focus, textarea })
</script>

<template>
  <LivePreviewEditor
    v-if="live"
    ref="liveRef"
    class="live-note-editor"
    :model-value="parts.body"
    :wikilink-exists="exists"
    :spellcheck="spellcheckEnabled"
    :placeholder="placeholder"
    :link-open="link !== null"
    @update:model-value="onInput"
    @cursor-change="readLink"
    @link-key="listKey"
    @open-wikilink="emit('open-wikilink', $event)"
    @open-url="emit('open-url', $event)"
    @focusout="onFocusOut"
    @keydown="emit('keydown', $event)"
    @click="onClick"
    @pointerdown.stop
    @pointerup.stop
  />
  <textarea
    v-else
    ref="textareaRef"
    :value="parts.body"
    :placeholder="placeholder"
    :spellcheck="spellcheckEnabled"
    :autocorrect="spellcheckEnabled ? 'on' : 'off'"
    :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
    @input="onTextareaInput"
    @click="onTextareaCursor"
    @keyup="onTextareaCursor"
    @pointerdown.stop
    @pointerup.stop
    @blur="emit('save', $event)"
    @keydown="onTextareaKeydown"
  ></textarea>
</template>

<style scoped>
.live-note-editor {
  flex: 1;
  min-height: 0;
  cursor: text;
}

.live-note-editor :deep(.cm-content) {
  padding: 8px 12px;
}

.live-note-editor :deep(.cm-editor) {
  font-size: inherit;
}
</style>
