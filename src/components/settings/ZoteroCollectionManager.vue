<script setup lang="ts">
/**
 * New, Rename, Move and Delete for Zotero collections, as the collection
 * tools do (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 * Deleting a collection removes the grouping only; its items stay.
 */
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ZoteroManager } from '../../lib/zoteroManage'
import type { CollectionOption } from './zoteroCollectionOptions'

const props = defineProps<{ collections: CollectionOption[]; manager: ZoteroManager }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const { t } = useI18n()

/** The collection Rename, Move and Delete act on */
const picked = ref('')
const name = ref('')
/** Where New creates and Move puts a collection; '' is the top level */
const parent = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

/** A collection cannot be moved under itself */
const parentOptions = computed(() => props.collections.filter(c => c.key !== picked.value))

async function run(write: () => Promise<unknown>) {
  busy.value = true
  error.value = null
  try {
    await write()
    emit('changed')
  } catch (e) {
    error.value = String(e)
  } finally {
    busy.value = false
  }
}

function create() {
  return run(async () => {
    await props.manager.createCollection(name.value.trim(), parent.value || null)
    name.value = ''
  })
}

function remove() {
  return run(async () => {
    await props.manager.deleteCollection(picked.value)
    picked.value = ''
  })
}
</script>

<template>
  <div class="collections">
    <span class="label">{{ t('settings.zotero.library.collections') }}</span>
    <div class="row">
      <select v-model="picked" data-test="zotero-collection-pick">
        <option value="">{{ t('settings.zotero.library.chooseCollection') }}</option>
        <option v-for="c in collections" :key="c.key" :value="c.key">{{ c.label }}</option>
      </select>
      <input v-model="name" data-test="zotero-collection-name" type="text" :placeholder="t('settings.zotero.library.collectionName')" />
      <select v-model="parent" data-test="zotero-collection-parent">
        <option value="">{{ t('settings.zotero.library.topLevel') }}</option>
        <option v-for="c in parentOptions" :key="c.key" :value="c.key">{{ c.label }}</option>
      </select>
    </div>
    <div class="row">
      <button data-test="zotero-collection-new" :disabled="busy || !name.trim()" @click="create">
        {{ t('settings.zotero.library.newCollection') }}
      </button>
      <button
        data-test="zotero-collection-rename"
        :disabled="busy || !picked || !name.trim()"
        @click="run(() => props.manager.renameCollection(picked, { name: name.trim() }))"
      >
        {{ t('settings.zotero.library.renameCollection') }}
      </button>
      <button
        data-test="zotero-collection-move"
        :disabled="busy || !picked"
        @click="run(() => props.manager.renameCollection(picked, { parentKey: parent || null }))"
      >
        {{ t('settings.zotero.library.moveCollection') }}
      </button>
      <button data-test="zotero-collection-delete" :disabled="busy || !picked" @click="remove">
        {{ t('settings.zotero.library.deleteCollection') }}
      </button>
    </div>
    <div v-if="error" class="error">{{ error }}</div>
  </div>
</template>

<style scoped>
.collections {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.label {
  font-size: 11px;
  color: var(--text-muted, #71717a);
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

.error {
  font-size: 12px;
  color: #dc2626;
}
</style>
