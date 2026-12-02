<script setup lang="ts">
/**
 * What the library browser does to the selected items: tag, file in a
 * collection, and move to or out of the trash, each as the matching tool does
 * (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ZoteroItemWriteResult, ZoteroManager } from '../../lib/zoteroManage'
import type { CollectionOption } from './zoteroCollectionOptions'

const props = defineProps<{
  keys: string[]
  collections: CollectionOption[]
  /** Whether the listed items are the trash, which offers Restore instead of Move to trash */
  trash: boolean
  manager: ZoteroManager
}>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const { t } = useI18n()

const tag = ref('')
const collectionKey = ref('')
const busy = ref(false)

/** Run one write; the manager reports it in a toast */
async function run(write: () => Promise<ZoteroItemWriteResult>) {
  busy.value = true
  try {
    await write()
    emit('changed')
  } finally {
    busy.value = false
  }
}

const tags = () => [tag.value.trim()]
</script>

<template>
  <div class="selection-actions">
    <input
      v-model="tag"
      data-test="zotero-tag-input"
      type="text"
      :placeholder="t('settings.zotero.library.tagName')"
    />
    <button data-test="zotero-add-tag" :disabled="busy || keys.length === 0 || !tag.trim()" @click="run(() => props.manager.addTags(keys, tags()))">
      {{ t('settings.zotero.library.addTag') }}
    </button>
    <button data-test="zotero-remove-tag" :disabled="busy || keys.length === 0 || !tag.trim()" @click="run(() => props.manager.removeTags(keys, tags()))">
      {{ t('settings.zotero.library.removeTag') }}
    </button>

    <select v-model="collectionKey" data-test="zotero-target-collection">
      <option value="">{{ t('settings.zotero.library.chooseCollection') }}</option>
      <option v-for="c in collections" :key="c.key" :value="c.key">{{ c.label }}</option>
    </select>
    <button
      data-test="zotero-add-to-collection"
      :disabled="busy || keys.length === 0 || !collectionKey"
      @click="run(() => props.manager.addToCollection(keys, collectionKey))"
    >
      {{ t('settings.zotero.library.addToCollection') }}
    </button>
    <button
      data-test="zotero-remove-from-collection"
      :disabled="busy || keys.length === 0 || !collectionKey"
      @click="run(() => props.manager.removeFromCollection(keys, collectionKey))"
    >
      {{ t('settings.zotero.library.removeFromCollection') }}
    </button>

    <button v-if="trash" data-test="zotero-restore-items" :disabled="busy || keys.length === 0" @click="run(() => props.manager.restoreItems(keys))">
      {{ t('settings.zotero.library.restore') }}
    </button>
    <button v-else data-test="zotero-trash-items" :disabled="busy || keys.length === 0" @click="run(() => props.manager.trashItems(keys))">
      {{ t('settings.zotero.library.moveToTrash') }}
    </button>
  </div>
</template>

<style scoped>
.selection-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

input,
select,
button {
  padding: 6px 8px;
  font-size: 12px;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
  background: var(--bg-node, #ffffff);
  color: var(--text-main, #18181b);
}

button:disabled {
  opacity: 0.5;
}
</style>
