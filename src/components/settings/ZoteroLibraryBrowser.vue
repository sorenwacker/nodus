<script setup lang="ts">
/**
 * Zotero library browser: search the library, a collection or the trash,
 * import chosen items as citation nodes, and manage items and collections.
 * Each action is the function the agent tools call, and every write goes
 * through the Zotero manager (PRODUCT_DESIGN.md > Zotero Integration > Library browser).
 */
import { ref, computed, onMounted, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNodesStore } from '../../stores/nodes'
import { zoteroApi } from '../../lib/zoteroApi'
import {
  importFromZotero,
  linkedNodeIds,
  listZoteroCollections,
  searchZoteroItems,
  type ZoteroCollectionSummary,
  type ZoteroItemSummary,
} from '../../lib/zoteroLibrary'
import { createZoteroManager } from '../../lib/zoteroManage'
import { importToasts } from './zoteroImportReport'
import { collectionOptions } from './zoteroCollectionOptions'
import ZoteroNewItemForm from './ZoteroNewItemForm.vue'
import ZoteroItemEditor from './ZoteroItemEditor.vue'
import ZoteroSelectionActions from './ZoteroSelectionActions.vue'
import ZoteroCollectionManager from './ZoteroCollectionManager.vue'

const ITEM_TYPES = [
  'journalArticle',
  'book',
  'bookSection',
  'conferencePaper',
  'preprint',
  'thesis',
  'report',
  'dataset',
  'computerProgram',
  'webpage',
  'presentation',
]

const { t } = useI18n()
const store = useNodesStore()
const showToast = inject<(message: string, type: 'error' | 'success' | 'info' | 'warning') => void>('showToast')
const manager = createZoteroManager(zoteroApi, showToast)

const collections = ref<ZoteroCollectionSummary[]>([])
const collectionList = computed(() => collectionOptions(collections.value))
const query = ref('')
const collectionKey = ref('')
const tag = ref('')
const itemType = ref('')
const trashed = ref(false)

const items = ref<ZoteroItemSummary[]>([])
const nextStart = ref<number | null>(null)
const searched = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const selected = ref<Set<string>>(new Set())
const selectedKeys = computed(() => [...selected.value])
/** Whether the listed items are the trash: set by the search, not by the checkbox alone */
const listedTrash = ref(false)
const creating = ref(false)
/** The item open in the editor */
const opened = ref<string | null>(null)

async function loadCollections() {
  try {
    collections.value = await listZoteroCollections(zoteroApi)
  } catch (e) {
    error.value = String(e)
  }
}

onMounted(loadCollections)

async function search(start = 0) {
  busy.value = true
  error.value = null
  try {
    const page = await searchZoteroItems(
      zoteroApi,
      {
        query: query.value.trim() || undefined,
        collection_key: collectionKey.value || undefined,
        tag: tag.value.trim() || undefined,
        item_type: itemType.value || undefined,
        trashed: trashed.value,
        start,
      },
      store.graphNodes
    )
    items.value = start === 0 ? page.items : [...items.value, ...page.items]
    nextStart.value = page.next_start
    if (start === 0) selected.value = new Set()
    listedTrash.value = trashed.value
    searched.value = true
  } catch (e) {
    error.value = String(e)
  } finally {
    busy.value = false
  }
}

function toggle(key: string, on: boolean) {
  const next = new Set(selected.value)
  if (on) next.add(key)
  else next.delete(key)
  selected.value = next
}

async function importSelected() {
  if (selected.value.size === 0) return
  busy.value = true
  error.value = null
  try {
    const result = await importFromZotero(
      zoteroApi,
      { keys: [...selected.value] },
      { nodes: store.graphNodes, createNode: store.createNode },
      { workspaceId: store.currentWorkspaceId || undefined }
    )
    if (result.node_ids.length > 0) await store.layoutNodes(result.node_ids)
    for (const [message, type] of importToasts(result, t)) showToast?.(message, type)
    const linked = linkedNodeIds(store.graphNodes)
    items.value = items.value.map(item => ({ ...item, node_id: linked.get(item.key) ?? item.node_id }))
    selected.value = new Set()
  } catch (e) {
    error.value = String(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="library">
    <div class="filters">
      <input
        v-model="query"
        data-test="zotero-query"
        type="search"
        :placeholder="t('settings.zotero.library.queryPlaceholder')"
        @keydown.enter="search()"
      />
      <select v-model="collectionKey" data-test="zotero-collection-filter">
        <option value="">{{ t('settings.zotero.library.allCollections') }}</option>
        <option v-for="c in collectionList" :key="c.key" :value="c.key">{{ c.label }}</option>
      </select>
      <input v-model="tag" type="text" :placeholder="t('settings.zotero.library.tagPlaceholder')" @keydown.enter="search()" />
      <select v-model="itemType">
        <option value="">{{ t('settings.zotero.library.allTypes') }}</option>
        <option v-for="type in ITEM_TYPES" :key="type" :value="type">{{ type }}</option>
      </select>
      <label class="trash">
        <input v-model="trashed" data-test="zotero-trash" type="checkbox" />
        {{ t('settings.zotero.library.trash') }}
      </label>
      <button data-test="zotero-search" :disabled="busy" @click="search()">
        {{ t('settings.zotero.library.search') }}
      </button>
    </div>

    <div v-if="error" data-test="zotero-error" class="error">{{ error }}</div>
    <div v-else-if="searched && items.length === 0" data-test="zotero-empty" class="empty">
      {{ t('settings.zotero.library.noResults') }}
    </div>

    <ul v-if="items.length > 0" class="items">
      <li v-for="item in items" :key="item.key" data-test="zotero-item" class="item">
        <input
          data-test="zotero-select"
          type="checkbox"
          :checked="selected.has(item.key)"
          @change="toggle(item.key, ($event.target as HTMLInputElement).checked)"
        />
        <div class="item-text">
          <span class="item-title">{{ item.title }}</span>
          <span class="item-meta">
            {{ [item.creators.slice(0, 2).join(', '), item.date, item.item_type].filter(Boolean).join(' · ') }}
          </span>
        </div>
        <span v-if="item.node_id" data-test="zotero-linked" class="linked">{{ t('settings.zotero.library.linked') }}</span>
        <button data-test="zotero-open" class="open" @click="opened = item.key">{{ t('settings.zotero.library.open') }}</button>
      </li>
    </ul>

    <ZoteroSelectionActions
      v-if="items.length > 0"
      :keys="selectedKeys"
      :collections="collectionList"
      :trash="listedTrash"
      :manager="manager"
      @changed="search()"
    />

    <ZoteroItemEditor v-if="opened" :key="opened" :item-key="opened" :manager="manager" @close="opened = null" />

    <ZoteroNewItemForm v-if="creating" :manager="manager" @done="creating = false" />

    <div class="actions">
      <button data-test="zotero-new" @click="creating = !creating">
        {{ t('settings.zotero.library.newItem') }}
      </button>
      <button v-if="nextStart !== null" data-test="zotero-more" :disabled="busy" @click="search(nextStart)">
        {{ t('settings.zotero.library.more') }}
      </button>
      <button
        data-test="zotero-import"
        class="primary"
        :disabled="busy || selected.size === 0"
        @click="importSelected"
      >
        {{ t('settings.zotero.library.importSelected', { count: selected.size }) }}
      </button>
    </div>

    <ZoteroCollectionManager :collections="collectionList" :manager="manager" @changed="loadCollections" />
  </div>
</template>

<style scoped>
.library {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.filters input[type='search'] {
  flex: 1 1 100%;
}

.filters input,
.filters select,
.actions button,
.filters button {
  padding: 6px 8px;
  font-size: 12px;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
  background: var(--bg-node, #ffffff);
  color: var(--text-main, #18181b);
}

.trash {
  display: flex;
  gap: 4px;
  align-items: center;
  font-size: 12px;
  color: var(--text-main, #18181b);
}

.items {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 280px;
  overflow-y: auto;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
}

.item {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border-node, #e4e4e7);
}

.item:last-child {
  border-bottom: none;
}

.item-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.item-title {
  overflow: hidden;
  font-size: 12px;
  color: var(--text-main, #18181b);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.item-meta {
  font-size: 11px;
  color: var(--text-muted, #71717a);
}

.open {
  padding: 2px 6px;
  font-size: 11px;
  border: 1px solid var(--border-node, #e4e4e7);
  border-radius: 6px;
  background: var(--bg-node, #ffffff);
  color: var(--text-main, #18181b);
}

.linked {
  padding: 1px 6px;
  font-size: 10px;
  color: var(--primary-color, #3b82f6);
  border: 1px solid var(--primary-color, #3b82f6);
  border-radius: 999px;
}

.actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}

.actions .primary {
  color: white;
  background: var(--primary-color, #3b82f6);
  border-color: var(--primary-color, #3b82f6);
}

button:disabled {
  opacity: 0.5;
}

.error {
  font-size: 12px;
  color: #dc2626;
}

.empty {
  font-size: 12px;
  color: var(--text-muted, #71717a);
}
</style>
