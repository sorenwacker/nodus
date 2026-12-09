<script setup lang="ts">
/**
 * The text of a card being edited on the canvas: live preview, or the
 * Markdown source when Settings chooses it (PRODUCT_DESIGN.md > Live preview
 * editing, rollout step 2).
 */
import { computed } from 'vue'
import { useDisplayStore } from '../../stores/display'
import { useNodesStore } from '../../stores/nodes'
import { wikilinkExists } from '../../lib/wikilink'
import LivePreviewEditor from '../../components/LivePreviewEditor.vue'

defineProps<{
  modelValue: string
  spellcheckEnabled: boolean
  placeholder: string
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
    class="inline-editor live-card-editor"
    :model-value="modelValue"
    :wikilink-exists="exists"
    :spellcheck="spellcheckEnabled"
    :placeholder="placeholder"
    @update:model-value="emit('update:modelValue', $event)"
    @focusout="onFocusOut"
    @keydown="emit('keydown', $event)"
    @click="onClick"
    @pointerdown.stop
    @pointerup.stop
  />
  <textarea
    v-else
    :value="modelValue"
    class="inline-editor"
    :placeholder="placeholder"
    :spellcheck="spellcheckEnabled"
    :autocorrect="spellcheckEnabled ? 'on' : 'off'"
    :autocapitalize="spellcheckEnabled ? 'sentences' : 'off'"
    @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    @pointerdown.stop
    @pointerup.stop
    @blur="emit('save', $event)"
    @keydown="emit('keydown', $event)"
  ></textarea>
</template>

<style scoped>
.live-card-editor {
  flex: 1;
  min-height: 0;
  cursor: text;
}

.live-card-editor :deep(.cm-content) {
  padding: 8px 12px;
}

.live-card-editor :deep(.cm-editor) {
  font-size: inherit;
}
</style>
