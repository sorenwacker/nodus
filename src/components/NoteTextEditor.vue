<script setup lang="ts">
/**
 * A note's text being edited in place - in a card on the canvas or a section
 * of the reader: live preview, or the Markdown source when Settings chooses it
 * (PRODUCT_DESIGN.md > Live preview editing).
 */
import { computed } from 'vue'
import { useDisplayStore } from '../stores/display'
import { useNodesStore } from '../stores/nodes'
import { wikilinkExists } from '../lib/wikilink'
import { joinFrontmatter, splitFrontmatter } from '../lib/contentParser'
import LivePreviewEditor from './LivePreviewEditor.vue'

const props = defineProps<{
  modelValue: string
  /** Off unless set, as in the reader, which never checked spelling */
  spellcheckEnabled?: boolean
  placeholder?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  /** Focus left the editor: the canvas decides whether that ends the edit */
  (e: 'save', event: FocusEvent): void
  (e: 'keydown', event: KeyboardEvent): void
  /** Cmd/Ctrl-click on a link, handled as a click on the card's content */
  (e: 'content-click', event: MouseEvent): void
}>()

const display = useDisplayStore()
const store = useNodesStore()
const live = computed(() => display.livePreviewEnabled)

// The frontmatter is kept out of the editor and put back unchanged on every
// edit; a caller that already split it off passes a body without one
const parts = computed(() => splitFrontmatter(props.modelValue))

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
</script>

<template>
  <LivePreviewEditor
    v-if="live"
    class="live-note-editor"
    :model-value="parts.body"
    :wikilink-exists="exists"
    :spellcheck="!!spellcheckEnabled"
    :placeholder="placeholder"
    @update:model-value="onInput"
    @focusout="onFocusOut"
    @keydown="emit('keydown', $event)"
    @click="onClick"
    @pointerdown.stop
    @pointerup.stop
  />
  <textarea
    v-else
    :value="parts.body"
    :placeholder="placeholder"
    :spellcheck="!!spellcheckEnabled"
    :autocorrect="spellcheckEnabled ? 'on' : 'off'"
    :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
    @input="onInput(($event.target as HTMLTextAreaElement).value)"
    @pointerdown.stop
    @pointerup.stop
    @blur="emit('save', $event)"
    @keydown="emit('keydown', $event)"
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
