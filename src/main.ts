import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { i18n } from './i18n'
import './assets/main.css'

import { loadApiKeys } from './lib/apiKeys'

// Performance monitor (available as window.perfMonitor in dev mode)
import './lib/perfMonitor'

async function start() {
  // Providers read their keys when they are set up, so the keys come first
  await loadApiKeys()
  const app = createApp(App)
  app.use(createPinia())
  app.use(i18n)
  app.mount('#app')
}

start().catch(e => {
  console.error('Nodus: Failed to mount app', e)
  const errorEl = document.createElement('pre')
  errorEl.style.cssText = 'color:red;padding:20px'
  errorEl.textContent = `Error: ${e instanceof Error ? e.message : String(e)}`
  document.body.innerHTML = ''
  document.body.appendChild(errorEl)
})
