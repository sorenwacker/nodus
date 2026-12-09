<script setup lang="ts">
/**
 * A note's Markdown, edited as text and drawn rendered
 * (PRODUCT_DESIGN.md > Live preview editing).
 *
 * The text handed back is exactly the text typed: nothing converts it, so a
 * file changes only where the user changed it.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Compartment, EditorState, Prec, Transaction } from '@codemirror/state'
import { EditorView, keymap, placeholder as placeholderText, type ViewUpdate } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { livePreview } from '../lib/livePreview'

const props = defineProps<{
  modelValue: string
  wikilinkExists: (target: string) => boolean
  spellcheck?: boolean
  placeholder?: string
  /** A `[[` link is being typed: the list's keys go to the list, not the text */
  linkOpen?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  /** The text or the cursor changed; `typed` when the user typed */
  (e: 'cursor-change', at: { text: string; head: number; typed: boolean }): void
  /** A list key pressed while a link is being typed */
  (e: 'link-key', key: string): void
  /** Cmd/Ctrl+Enter is left to the surrounding view, which saves with it */
  (e: 'open-wikilink', target: string): void
  (e: 'open-url', url: string): void
}>()

const host = ref<HTMLElement | null>(null)
let view: EditorView | null = null
const spelling = new Compartment()

/** The keys that move through and choose from the link list */
const LIST_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'])

function spellingAttributes(on: boolean) {
  return EditorView.contentAttributes.of({
    spellcheck: String(on),
    autocorrect: on ? 'on' : 'off',
    autocapitalize: on ? 'sentences' : 'off',
  })
}

function onUpdate(update: ViewUpdate) {
  if (!update.docChanged && !update.selectionSet) return
  const text = update.state.doc.toString()
  if (update.docChanged) emit('update:modelValue', text)
  const typed = update.transactions.some(tr => tr.isUserEvent('input'))
  emit('cursor-change', { text, head: update.state.selection.main.head, typed })
}

// Ahead of every other key handling, and kept from the surrounding view: an
// Escape that closes the list must not also close the editor
const listKeys = Prec.highest(
  EditorView.domEventHandlers({
    keydown(event) {
      if (!props.linkOpen || !LIST_KEYS.has(event.key)) return false
      event.preventDefault()
      event.stopPropagation()
      emit('link-key', event.key)
      return true
    },
  })
)

/** Screen position of a document position; jsdom and hidden views have none */
function safeCoords(v: EditorView, pos: number) {
  try {
    const c = v.coordsAtPos(pos)
    if (c) return c
  } catch {
    // Not laid out
  }
  const box = v.dom.getBoundingClientRect()
  return { left: box.left, bottom: box.top }
}

onMounted(() => {
  view = new EditorView({
    parent: host.value!,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        listKeys,
        history(),
        keymap.of([...defaultKeymap.filter(binding => binding.key !== 'Mod-Enter'), ...historyKeymap]),
        livePreview({
          // Read through props, so a renamed or new node is seen at the next edit
          wikilinkExists: target => props.wikilinkExists(target),
          openWikilink: target => emit('open-wikilink', target),
          openUrl: url => emit('open-url', url),
        }),
        placeholderText(props.placeholder ?? ''),
        spelling.of(spellingAttributes(props.spellcheck ?? false)),
        EditorView.updateListener.of(onUpdate),
      ],
    }),
  })
})

// A new text from outside - another node, a restored version, the file
// changed - replaces the document without becoming an undo step of this editor
watch(
  () => props.modelValue,
  value => {
    if (!view || value === view.state.doc.toString()) return
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
      annotations: Transaction.addToHistory.of(false),
    })
  }
)

watch(
  () => props.spellcheck,
  on => view?.dispatch({ effects: spelling.reconfigure(spellingAttributes(on ?? false)) })
)

onBeforeUnmount(() => {
  view?.destroy()
  view = null
})

/** Replace a range and put the cursor after what was written */
function replaceRange(from: number, to: number, insert: string) {
  if (!view) return
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.complete' })
  view.focus()
}

/** Where the cursor is on screen, for placing the link list below it */
function caretCoords(): { top: number; left: number } {
  if (!view) return { top: 0, left: 0 }
  const c = safeCoords(view, view.state.selection.main.head)
  return { top: c.bottom, left: c.left }
}

function focus() {
  view?.focus()
}

defineExpose({ replaceRange, caretCoords, focus })
</script>

<template>
  <div ref="host" class="live-preview-editor"></div>
</template>

<style scoped>
.live-preview-editor {
  height: 100%;
  overflow: hidden;
  color: var(--text-main);
}

.live-preview-editor :deep(.cm-editor) {
  height: 100%;
}
</style>
