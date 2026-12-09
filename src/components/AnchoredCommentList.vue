<script setup lang="ts">
/**
 * Comment nodes anchored in a note's text, shown below it
 * (PRODUCT_DESIGN.md > Anchored nodes). The fullscreen editor shows them in
 * live preview and in source mode alike.
 */
import Icon from './Icon.vue'
import { COMMENT_STYLES, type Node } from '../types'
import { parseCommentMeta } from '../composables/useCommentMeta'
import { renderMarkdown } from '../services/MarkdownRenderService'

const props = defineProps<{
  comments: Node[]
  wikilinkExists: (target: string) => boolean
}>()

function style(comment: Node) {
  return COMMENT_STYLES[parseCommentMeta(comment.markdown_content).meta.type]
}

function html(comment: Node): string {
  return renderMarkdown(comment.markdown_content || '', { wikilinkExists: props.wikilinkExists })
}
</script>

<template>
  <aside
    v-for="comment in comments"
    :key="comment.id"
    class="fullscreen-comment"
    :style="{ '--comment-color': style(comment).color }"
  >
    <Icon :name="style(comment).icon" :size="14" />
    <!-- Safe: renderMarkdown returns sanitizeHtml() output -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div class="fullscreen-comment-text" v-html="html(comment)"></div>
  </aside>
</template>

<style scoped>
.fullscreen-comment {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin: 12px 24px;
  padding: 10px 12px;
  border-left: 3px solid var(--comment-color, var(--border-default));
  border-radius: 4px;
  background: color-mix(in srgb, var(--comment-color, transparent) 10%, transparent);
  font-size: calc(13px * var(--font-scale, 1));
}

.fullscreen-comment-text {
  min-width: 0;
}
</style>
