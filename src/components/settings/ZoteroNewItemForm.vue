<script setup lang="ts">
/**
 * Form that creates one Zotero item through the manager, as the
 * zotero_create_item tool does (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ZOTERO_ITEM_TYPES } from '../../lib/zoteroApi'
import type { ZoteroManager } from '../../lib/zoteroManage'
import { parseCreators } from './zoteroCreators'

const props = defineProps<{ manager: ZoteroManager }>()
const emit = defineEmits<{ (e: 'done'): void }>()

const { t } = useI18n()

const itemType = ref('dataset')
const title = ref('')
const creators = ref('')
const date = ref('')
const doi = ref('')
const url = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

async function create() {
  if (!title.value.trim()) return
  busy.value = true
  error.value = null
  const fields: Record<string, unknown> = { title: title.value.trim(), creators: parseCreators(creators.value) }
  if (date.value.trim()) fields.date = date.value.trim()
  if (doi.value.trim()) fields.DOI = doi.value.trim()
  if (url.value.trim()) fields.url = url.value.trim()
  try {
    const result = await props.manager.createItem(itemType.value, fields)
    if (result.created) emit('done')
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
