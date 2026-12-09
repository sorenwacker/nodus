<script setup lang="ts">
/**
 * MCP Server Settings Panel
 *
 * Configure and control the MCP WebSocket server for AI tool integrations.
 * Uses shared MCP state from App.vue via inject.
 */
import { computed, onMounted, inject, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { invoke } from '../../lib/tauri'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'

const { t, locale } = useI18n()

// Trusted clients (persisted approvals), each revocable alone
// (PRODUCT_DESIGN.md > MCP Server)
interface TrustedClient {
  id: number
  label: string
  created_at: number
  last_used_at: number
}
const trustedClients = ref<TrustedClient[]>([])

async function refreshTrustedClients() {
  try {
    const clients = await invoke<TrustedClient[]>('list_mcp_trusted_clients')
    trustedClients.value = Array.isArray(clients) ? clients : []
  } catch {
    trustedClients.value = []
  }
}

async function forgetTrustedClient(id: number) {
  try {
    await invoke<boolean>('forget_mcp_trusted_client', { id })
    await refreshTrustedClients()
  } catch (e) {
    console.error('[McpSettings] Failed to forget trusted client:', e)
  }
}

async function forgetTrustedClients() {
  try {
    await invoke<number>('forget_mcp_trusted_clients')
    await refreshTrustedClients()
  } catch (e) {
    console.error('[McpSettings] Failed to forget trusted clients:', e)
  }
}

/** A stored Unix time as a date and time in the interface language */
function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
}

// Inject shared MCP state from App.vue
const mcpRunning = inject<Ref<boolean>>('mcpRunning')
const mcpConnections = inject<Ref<string[]>>('mcpConnections')
const mcpPort = inject<Ref<number | null>>('mcpPort')
const mcpStartServer = inject<() => Promise<void>>('mcpStartServer')
const mcpStopServer = inject<() => Promise<void>>('mcpStopServer')
const mcpGetStatus = inject<() => Promise<{ running: boolean; port: number | null }>>('mcpGetStatus')

// Computed from injected state
const isRunning = computed(() => mcpRunning?.value ?? false)
const port = computed(() => mcpPort?.value ?? null)
const activeConnections = computed(() => mcpConnections?.value?.length ?? 0)
// The reason a start or stop failed. Injected rather than hardcoded: a computed
// that can never be non-null made the error row unreachable and every failure
// silent (PRODUCT_DESIGN.md > Reporting MCP server failures)
const mcpError = inject<Ref<string | null>>('mcpError')
const localError = ref<string | null>(null)
const error = computed(() => localError.value ?? mcpError?.value ?? null)

const MCP_ENABLED_KEY = 'nodus-mcp-enabled'

onMounted(async () => {
  refreshTrustedClients()
  loadSetup()
  // Sync state with backend
  if (mcpGetStatus && mcpRunning) {
    try {
      const status = await mcpGetStatus()
      mcpRunning.value = status.running
    } catch (e) {
      console.error('[McpSettings] Failed to get status:', e)
    }
  }
})

async function toggleServer() {
  localError.value = null
  // The stored flag records what the user asked for AND got: writing "enabled"
  // after a failed start would try again on the next launch
  try {
    if (isRunning.value) {
      if (mcpStopServer) {
        await mcpStopServer()
        localStorage.setItem(MCP_ENABLED_KEY, 'false')
      }
    } else {
      if (mcpStartServer) {
        await mcpStartServer()
        localStorage.setItem(MCP_ENABLED_KEY, 'true')
      }
    }
  } catch (e) {
    localError.value = e instanceof Error ? e.message : String(e)
  }
}

// The setup for this machine: the client ships with the app, and Node is named
// by its full path because an assistant starts the client with a minimal
// environment (PRODUCT_DESIGN.md > MCP Server > Connecting a client)
interface ClientSetup {
  client_path: string | null
  node_path: string | null
}
const setup = ref<ClientSetup | null>(null)

async function loadSetup() {
  try {
    setup.value = await invoke<ClientSetup>('mcp_client_setup')
  } catch (e) {
    console.error('[McpSettings] Failed to get the MCP client setup:', e)
  }
}

const nodeCommand = computed(() => setup.value?.node_path ?? 'node')

const desktopEntry = computed(() =>
  JSON.stringify(
    { mcpServers: { nodus: { command: nodeCommand.value, args: [setup.value?.client_path] } } },
    null,
    2
  )
)

const codeCommand = computed(() => `claude mcp add nodus -- "${nodeCommand.value}" "${setup.value?.client_path}"`)

const copied = ref<'desktop' | 'code' | null>(null)

async function copy(which: 'desktop' | 'code') {
  const text = which === 'desktop' ? desktopEntry.value : codeCommand.value
  try {
    await writeText(text)
  } catch {
    // Outside the app, where the clipboard plugin is absent
    await navigator.clipboard.writeText(text)
  }
  copied.value = which
}
</script>

<template>
  <div class="mcp-settings">
    <div class="setting-group">
      <label class="checkbox-label">
        <input type="checkbox" :checked="isRunning" @change="toggleServer" />
        {{ t('mcp.enableServer') }}
      </label>
      <span class="hint">{{ t('mcp.serverHint') }}</span>
    </div>

    <!-- Outside the running block: a start that failed leaves the server
         stopped, and that is exactly when the reason must be visible -->
    <div v-if="error" class="error-message">
      {{ error }}
    </div>

    <div v-if="isRunning" class="server-status">
      <div class="status-row">
        <span class="status-label">{{ t('mcp.status') }}:</span>
        <span :class="['status-value', { running: isRunning }]">
          {{ isRunning ? t('mcp.running') : t('mcp.stopped') }}
        </span>
      </div>

      <div v-if="isRunning" class="status-row">
        <span class="status-label">{{ t('mcp.port') }}:</span>
        <code class="status-value">{{ port }}</code>
      </div>

      <div v-if="activeConnections > 0" class="status-row">
        <span class="status-label">{{ t('mcp.connections') }}:</span>
        <span class="status-value">{{ activeConnections }}</span>
      </div>
    </div>

    <div v-if="setup" class="setting-group config-section">
      <span class="hint app-must-run">{{ t('mcp.appMustRun') }}</span>
      <span v-if="!setup.client_path" class="hint client-missing">{{ t('mcp.clientMissing') }}</span>
      <template v-else>
        <div class="setup-desktop">
          <div class="setup-heading">
            <span class="hint">{{ t('mcp.setupDesktop') }}</span>
            <button class="forget-btn copy-btn" @click="copy('desktop')">
              {{ copied === 'desktop' ? t('mcp.copied') : t('mcp.copy') }}
            </button>
          </div>
          <pre class="config-snippet">{{ desktopEntry }}</pre>
        </div>
        <div class="setup-code">
          <div class="setup-heading">
            <span class="hint">{{ t('mcp.setupCode') }}</span>
            <button class="forget-btn copy-btn" @click="copy('code')">
              {{ copied === 'code' ? t('mcp.copied') : t('mcp.copy') }}
            </button>
          </div>
          <pre class="config-snippet">{{ codeCommand }}</pre>
        </div>
        <span v-if="!setup.node_path" class="hint node-missing">{{ t('mcp.nodeMissing') }}</span>
      </template>
    </div>

    <div class="setting-group">
      <div class="status-row">
        <span class="status-label">{{ t('mcp.trustedClients') }}:</span>
        <span class="status-value">{{ trustedClients.length }}</span>
        <button
          v-if="trustedClients.length > 0"
          class="forget-btn"
          @click="forgetTrustedClients"
        >
          {{ t('mcp.forgetTrusted') }}
        </button>
      </div>
      <ul v-if="trustedClients.length > 0" class="trusted-list">
        <li v-for="client in trustedClients" :key="client.id" class="trusted-client">
          <span class="trusted-label">{{ client.label || 'MCP client' }}</span>
          <span class="trusted-approved">{{ t('mcp.trustedApproved', { date: formatTime(client.created_at) }) }}</span>
          <span class="trusted-last-used">{{ t('mcp.trustedLastUsed', { date: formatTime(client.last_used_at) }) }}</span>
          <button class="forget-btn forget-one" @click="forgetTrustedClient(client.id)">
            {{ t('mcp.forgetOne') }}
          </button>
        </li>
      </ul>
      <span v-else class="hint">{{ t('mcp.noTrustedClients') }}</span>
      <span class="hint">{{ t('mcp.trustedHint') }}</span>
    </div>
  </div>
</template>

<style scoped>
.mcp-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-main);
}

.checkbox-label input {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: var(--primary-color);
}

.hint {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.server-status {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-default);
  border-radius: 8px;
}

.trusted-list {
  list-style: none;
  margin: 4px 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.trusted-client {
  display: grid;
  grid-template-columns: 1fr auto;
  column-gap: 8px;
  align-items: center;
  padding: 6px 8px;
  border: 1px solid var(--border-node);
  border-radius: 4px;
  font-size: 12px;
}

.trusted-label {
  font-weight: 500;
  color: var(--text-main);
}

.trusted-approved,
.trusted-last-used {
  grid-column: 1;
  color: var(--text-secondary, var(--text-main));
  opacity: 0.8;
}

.trusted-client .forget-one {
  grid-column: 2;
  grid-row: 1 / span 3;
}

.forget-btn {
  margin-left: auto;
  padding: 3px 10px;
  border: 1px solid var(--border-default);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.forget-btn:hover {
  border-color: var(--danger-color, #ef4444);
  color: var(--danger-color, #ef4444);
}

.status-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-label {
  font-size: 13px;
  color: var(--text-secondary);
  min-width: 90px;
}

.status-value {
  font-size: 13px;
  color: var(--text-main);
}

.status-value.running {
  color: var(--success-color, #22c55e);
  font-weight: 500;
}

.status-value code,
code.status-value {
  font-family: ui-monospace, monospace;
  background: var(--bg-surface);
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid var(--border-default);
}

.error-message {
  padding: 10px 12px;
  background: var(--danger-bg, rgba(239, 68, 68, 0.1));
  color: var(--danger-color, #ef4444);
  border-radius: 6px;
  font-size: 12px;
  border: 1px solid var(--danger-border, rgba(239, 68, 68, 0.2));
}

.config-section {
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border-default);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setup-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.config-snippet {
  font-family: ui-monospace, monospace;
  font-size: 11px;
  line-height: 1.5;
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  border-radius: 6px;
  padding: 12px;
  margin: 0;
  overflow-x: auto;
  white-space: pre;
  color: var(--text-main);
}
</style>
