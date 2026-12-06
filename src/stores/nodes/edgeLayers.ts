/**
 * The edge layers the canvas draws, remembered per workspace
 * (PRODUCT_DESIGN.md > Edge layers per workspace).
 */
import { watch, type Ref } from 'vue'
import { edgeLayerStorage, tagStorage } from '../../lib/storage'

export function rememberEdgeLayers(
  layers: { showManualEdges: Ref<boolean>; showStorylineEdges: Ref<boolean>; showWikilinkEdges: Ref<boolean>; showTagEdges: Ref<boolean> },
  getWorkspaceId: () => string | null
): void {
  const { showManualEdges, showStorylineEdges, showWikilinkEdges, showTagEdges } = layers
  const key = () => getWorkspaceId() || 'default'

  // Opening a workspace restores its layers; one with none saved shows the
  // manual, storyline and wikilink layers and the tag layer as the earlier
  // global setting had it
  watch(
    key,
    workspace => {
      const saved = edgeLayerStorage.get(workspace)
      showManualEdges.value = saved?.manual ?? true
      showStorylineEdges.value = saved?.storyline ?? true
      showWikilinkEdges.value = saved?.wikilink ?? true
      showTagEdges.value = saved?.tag ?? tagStorage.getShowTagNodes()
    },
    { immediate: true }
  )

  watch([showManualEdges, showStorylineEdges, showWikilinkEdges, showTagEdges], ([manual, storyline, wikilink, tag]) =>
    edgeLayerStorage.set(key(), { manual, storyline, wikilink, tag })
  )
}
