<script setup lang="ts">
/**
 * The list `[[` opens while a link is typed
 * (PRODUCT_DESIGN.md > Live preview editing > Linking while typing).
 *
 * It never takes the keyboard: the editor keeps the focus and passes the list
 * keys on. The editor draws it into the page itself, so a scaled canvas card
 * cannot misplace it.
 */
import { useI18n } from 'vue-i18n'
import type { Suggestion } from '../lib/wikilinkSuggest'

defineProps<{
  suggestions: Suggestion[]
  highlight: number
  top: number
  left: number
}>()

const emit = defineEmits<{
  (e: 'choose', index: number): void
  (e: 'hover', index: number): void
}>()

const { t } = useI18n()
</script>

<template>
  <ul class="wikilink-suggest" role="listbox" :style="{ top: `${top}px`, left: `${left}px` }">
    <li
      v-for="(item, index) in suggestions"
      :key="item.create ? `create:${item.title}` : item.id"
      role="option"
      :aria-selected="index === highlight"
      :class="{ highlighted: index === highlight, create: item.create }"
      @mousedown.prevent="emit('choose', index)"
      @mouseenter="emit('hover', index)"
    >
      {{ item.create ? t('nodePicker.createTitled', { title: item.title }) : item.title }}
    </li>
  </ul>
</template>

<style scoped>
.wikilink-suggest {
  position: fixed;
  z-index: 10002;
  min-width: 200px;
  max-width: 320px;
  margin: 0;
  padding: 4px;
  list-style: none;
  background: var(--bg-elevated, var(--bg-surface));
  border: 1px solid var(--border-default);
  border-radius: 6px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
  font-size: 13px;
}

.wikilink-suggest li {
  padding: 5px 8px;
  border-radius: 4px;
  color: var(--text-main);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wikilink-suggest li.highlighted {
  background: var(--primary-color);
  color: white;
}

.wikilink-suggest li.create {
  font-style: italic;
}
</style>
