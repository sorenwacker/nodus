<script setup lang="ts">
/**
 * Sync between computers over SSH (docs/content/features.md > Sync between
 * computers). The other computer is set here and nowhere else.
 */
import { computed, inject, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { readLastSync, readSyncSettings, syncNow, writeSyncSettings, type SyncStatus } from '../../lib/peerSync'

const { t, locale } = useI18n()

/** Reloads the graph after a sync that brought changes; App.vue provides it. */
const reloadData = inject<() => Promise<unknown> | unknown>('reloadData', () => undefined)

const settings = readSyncSettings()
const host = ref(settings.host)
const command = ref(settings.command)
const last = ref<SyncStatus | null>(readLastSync())
const syncing = ref(false)

const canSync = computed(() => host.value.trim() !== '' && !syncing.value)

function save() {
  writeSyncSettings(host.value, command.value)
}

async function sync() {
  save()
  syncing.value = true
  try {
    last.value = await syncNow(reloadData)
  } finally {
    syncing.value = false
  }
}

function formatTime(ms: number): string {
  return new Date(ms).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
}
</script>

<template>
  <div class="sync-settings">
    <label class="setting-group">
      <span class="field-label">{{ t('sync.host') }}</span>
      <input
        v-model="host"
        data-test="sync-host"
        class="text-input"
        type="text"
        spellcheck="false"
        autocapitalize="off"
        placeholder="y2"
        @change="save"
      />
      <span class="hint">{{ t('sync.hostHint') }}</span>
    </label>

    <label class="setting-group">
      <span class="field-label">{{ t('sync.command') }}</span>
      <input
        v-model="command"
        data-test="sync-command"
        class="text-input"
        type="text"
        spellcheck="false"
        autocapitalize="off"
        placeholder="nodus"
        @change="save"
      />
      <span class="hint">{{ t('sync.commandHint') }}</span>
    </label>

    <div class="setting-group">
      <button data-test="sync-now" class="sync-btn" :disabled="!canSync" @click="sync">
        {{ syncing ? t('sync.syncing') : t('sync.now') }}
      </button>
      <span class="hint">{{ t('sync.atStartup') }}</span>
    </div>

    <div v-if="last" class="sync-status" data-test="sync-status">
      <span class="hint">{{ t('sync.lastSync', { date: formatTime(last.at) }) }}</span>
      <span v-if="last.error" class="error-message" data-test="sync-error">{{ last.error }}</span>
      <span v-else class="hint">
        {{ t('sync.counts', { sent: last.sent ?? 0, received: last.received ?? 0, version: last.peerVersion ?? '' }) }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.sync-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-main);
}

.text-input {
  padding: 6px 8px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-main);
  font-family: var(--font-mono, monospace);
  font-size: 13px;
}

.hint {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.sync-btn {
  align-self: flex-start;
  padding: 5px 14px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 13px;
  cursor: pointer;
}

.sync-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.sync-status {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.error-message {
  font-size: 12px;
  color: var(--danger-color, #ef4444);
  white-space: pre-wrap;
}
</style>
