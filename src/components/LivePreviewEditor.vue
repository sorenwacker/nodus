<script setup lang="ts">
/**
 * A note's Markdown, edited as text and drawn rendered
 * (PRODUCT_DESIGN.md > Live preview editing).
 *
 * The text handed back is exactly the text typed: nothing converts it, so a
 * file changes only where the user changed it.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Compartment, EditorState, Transaction } from '@codemirror/state'
import { EditorView, keymap, placeholder as placeholderText, type ViewUpdate } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { livePreview } from '../lib/livePreview'

const props = defineProps<{
  modelValue: string
  wikilinkExists: (target: string) => boolean
  spellcheck?: boolean
  placeholder?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  /** `[[` was typed at `start`; top and left place the node picker */
  (e: 'wikilink-trigger', at: { start: number; top: number; left: number }): void
  (e: 'wikilink-cancel'): void
  /** Cmd/Ctrl+Enter is left to the surrounding view, which saves with it */
  (e: 'open-wikilink', target: string): void
  (e: 'open-url', url: string): void
}>()

const host = ref<HTMLElement | null>(null)
let view: EditorView | null = null
const spelling = new Compartment()

/** Where the `[[` the picker is open for starts; -1 when it is closed */
let wikilinkStart = -1

function spellingAttributes(on: boolean) {
  return EditorView.contentAttributes.of({
    spellcheck: String(on),
    autocorrect: on ? 'on' : 'off',
    autocapitalize: on ? 'sentences' : 'off',
  })
}

function onUpdate(update: ViewUpdate) {
  if (!update.docChanged) return
  const state = update.state
  emit('update:modelValue', state.doc.toString())

  const head = state.selection.main.head
  const typed = update.transactions.some(tr => tr.isUserEvent('input'))
  if (typed && state.sliceDoc(head - 2, head) === '[[') {
    wikilinkStart = head - 2
    const coords = safeCoords(update.view, head)
    emit('wikilink-trigger', { start: wikilinkStart, top: coords.bottom, left: coords.left })
  } else if (wikilinkStart >= 0) {
    const query = head >= wikilinkStart ? state.sliceDoc(wikilinkStart, head) : ''
    if (!query.startsWith('[[') || query.includes(']]')) {
      wikilinkStart = -1
      emit('wikilink-cancel')
    }
  }
}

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

/** Put the picked title in place of the `[[` and the query typed after it */
function insertWikilink(title: string) {
  if (!view || wikilinkStart < 0) return
  const head = view.state.selection.main.head
  const link = `[[${title}]]`
  view.dispatch({
    changes: { from: wikilinkStart, to: head, insert: link },
    selection: { anchor: wikilinkStart + link.length },
  })
  wikilinkStart = -1
  view.focus()
}

function focus() {
  view?.focus()
}

defineExpose({ insertWikilink, focus })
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
