<script setup lang="ts">
/**
 * Form that creates one Zotero item, as the zotero_create_item tool does
 * (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 */
import { ref, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { zoteroApi, ZOTERO_ITEM_TYPES } from '../../lib/zoteroApi'
import { createZoteroItem } from '../../lib/zoteroLibrary'

const emit = defineEmits<{ (e: 'done'): void }>()

const { t } = useI18n()
const showToast = inject<(message: string, type: 'error' | 'success' | 'info' | 'warning') => void>('showToast')

const itemType = ref('dataset')
const title = ref('')
const creators = ref('')
const date = ref('')
const doi = ref('')
const url = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

/** One creator per line, written `Last, First` */
function parseCreators(text: string) {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const [lastName, firstName] = line.split(',').map(part => part.trim())
      return { creatorType: '', lastName, firstName: firstName ?? '' }
    })
}

async function create() {
  if (!title.value.trim()) return
  busy.value = true
  error.value = null
  const fields: Record<string, unknown> = { title: title.value.trim(), creators: parseCreators(creators.value) }
  if (date.value.trim()) fields.date = date.value.trim()
  if (doi.value.trim()) fields.DOI = doi.value.trim()
  if (url.value.trim()) fields.url = url.value.trim()
  try {
    const result = await createZoteroItem(zoteroApi, itemType.value, fields)
    if (result.created) {
      showToast?.(t('settings.zotero.library.created', { title: fields.title }), 'success')
      emit('done')
    } else {
      showToast?.(t('settings.zotero.library.duplicate', { key: result.duplicate_of }), 'info')
    }
  } catch (e) {
    error.value = String(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="new-item">
    <select v-model="itemType" data-test="zotero-new-type">
      <option v-for="type in ZOTERO_ITEM_TYPES" :key="type" :value="type">{{ type }}</option>
    </select>
    <input v-model="title" data-test="zotero-new-title" type="text" :placeholder="t('settings.zotero.library.newTitle')" />
    <textarea
      v-model="creators"
      data-test="zotero-new-creators"
      rows="2"
      :placeholder="t('settings.zotero.library.newCreators')"
    />
    <input v-model="date" data-test="zotero-new-date" type="text" :placeholder="t('settings.zotero.library.newDate')" />
    <input v-model="doi" data-test="zotero-new-doi" type="text" placeholder="DOI" />
    <input v-model="url" type="url" placeholder="URL" />
    <div v-if="error" class="error">{{ error }}</div>
    <button data-test="zotero-new-create" class="primary" :disabled="busy || !title.trim()" @click="create">
      {{ t('settings.zotero.library.create') }}
    </button>
  </div>
</template>

<style scoped>
.new-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
}

.new-item input,
.new-item select,
.new-item textarea,
.new-item button {
  padding: 6px 8px;
  font-size: 12px;
  font-family: inherit;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
  background: var(--bg-node, #ffffff);
  color: var(--text-main, #18181b);
}

.new-item .primary {
  align-self: flex-end;
  color: white;
  background: var(--primary-color, #3b82f6);
  border-color: var(--primary-color, #3b82f6);
}

.new-item button:disabled {
  opacity: 0.5;
}

.error {
  font-size: 12px;
  color: #dc2626;
}
</style>
