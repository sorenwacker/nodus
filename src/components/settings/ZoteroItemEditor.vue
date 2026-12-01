<script setup lang="ts">
/**
 * One Zotero item opened for editing: its text fields and creators, saved
 * against the version it was opened at, and its child notes with a field to
 * add one (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 */
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { zoteroApi } from '../../lib/zoteroApi'
import { getZoteroItem, type ZoteroItemDetail } from '../../lib/zoteroLibrary'
import type { ZoteroManager } from '../../lib/zoteroManage'
import { formatCreators, parseCreators } from './zoteroCreators'

const props = defineProps<{ itemKey: string; manager: ZoteroManager }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'changed'): void }>()

const { t } = useI18n()

/** Fields Zotero sets itself; shown nowhere and never sent */
const READ_ONLY = ['key', 'version', 'itemType', 'dateAdded', 'dateModified', 'accessDate', 'deleted']

const detail = ref<ZoteroItemDetail | null>(null)
const edits = ref<Record<string, string>>({})
const creators = ref('')
const note = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

const textFields = computed(() =>
  Object.entries(detail.value?.fields ?? {})
    .filter(([name, value]) => typeof value === 'string' && !READ_ONLY.includes(name))
    .map(([name]) => name)
)

/** A note's text without its HTML, so nothing from the library is rendered as markup */
function noteText(html: string): string {
  return new DOMParser().parseFromString(html, 'text/html').body.textContent ?? ''
}

async function load() {
  busy.value = true
  error.value = null
  try {
    detail.value = await getZoteroItem(zoteroApi, props.itemKey, [])
    edits.value = Object.fromEntries(textFields.value.map(name => [name, String(detail.value!.fields[name])]))
    creators.value = formatCreators(detail.value.fields.creators as Parameters<typeof formatCreators>[0])
  } catch (e) {
    error.value = String(e)
  } finally {
    busy.value = false
  }
}

onMounted(load)

/** Only the fields that differ from the item as opened */
function changedFields(): Record<string, unknown> {
  const fields = detail.value!.fields
  const changed: Record<string, unknown> = Object.fromEntries(
    Object.entries(edits.value).filter(([name, value]) => value !== fields[name])
  )
  const original = fields.creators as Parameters<typeof formatCreators>[0]
  if (creators.value !== formatCreators(original)) {
    const roles = (original ?? []).map(c => c.creatorType)
    changed.creators = parseCreators(creators.value, index => roles[index] ?? roles[0] ?? 'author')
  }
  return changed
}

async function save() {
  if (!detail.value) return
  const fields = changedFields()
  if (Object.keys(fields).length === 0) return
  busy.value = true
  error.value = null
  try {
    const result = await props.manager.updateItem(props.itemKey, fields, detail.value.version ?? undefined)
    if (result.conflicts.length > 0) error.value = t('settings.zotero.library.conflict')
    else if (result.failed.length > 0) error.value = result.failed[0].error
    else {
      emit('changed')
      await load()
    }
  } finally {
    busy.value = false
  }
}

async function addNote() {
  if (!note.value.trim()) return
  busy.value = true
  error.value = null
  try {
    await props.manager.addNote(props.itemKey, note.value)
    note.value = ''
    await load()
  } catch (e) {
    error.value = String(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div data-test="zotero-editor" class="editor">
    <div class="header">
      <span class="type">{{ detail?.item_type }} · {{ itemKey }}</span>
      <button data-test="zotero-close" @click="emit('close')">{{ t('settings.zotero.library.close') }}</button>
    </div>
    <div v-if="error" class="error">{{ error }}</div>
    <template v-if="detail">
      <label class="field">
        <span>creators</span>
        <textarea v-model="creators" data-test="zotero-field-creators" rows="2" />
      </label>
      <label v-for="name in textFields" :key="name" class="field">
        <span>{{ name }}</span>
        <textarea v-if="name === 'abstractNote' || name === 'extra'" v-model="edits[name]" :data-test="`zotero-field-${name}`" rows="3" />
        <input v-else v-model="edits[name]" :data-test="`zotero-field-${name}`" type="text" />
      </label>
      <div class="row">
        <button data-test="zotero-save" class="primary" :disabled="busy" @click="save">
          {{ t('settings.zotero.library.save') }}
        </button>
      </div>
      <div class="notes">
        <span class="label">{{ t('settings.zotero.library.notes') }}</span>
        <p v-for="n in detail.notes" :key="n.key" class="note">{{ noteText(n.note) }}</p>
        <textarea v-model="note" data-test="zotero-note-text" rows="2" :placeholder="t('settings.zotero.library.notePlaceholder')" />
        <div class="row">
          <button data-test="zotero-add-note" :disabled="busy || !note.trim()" @click="addNote">
            {{ t('settings.zotero.library.addNote') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
}

.header,
.row {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
}

.row {
  justify-content: flex-end;
}

.type,
.field span,
.label {
  font-size: 11px;
  color: var(--text-muted, #71717a);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

input,
textarea,
button {
  padding: 6px 8px;
  font-size: 12px;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
  background: var(--bg-node, #ffffff);
  color: var(--text-main, #18181b);
}

.primary {
  color: white;
  background: var(--primary-color, #3b82f6);
  border-color: var(--primary-color, #3b82f6);
}

.notes {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.note {
  margin: 0;
  font-size: 12px;
  color: var(--text-main, #18181b);
  white-space: pre-wrap;
}

button:disabled {
  opacity: 0.5;
}

.error {
  font-size: 12px;
  color: #dc2626;
}
</style>
