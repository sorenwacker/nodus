/**
 * An edge drawn in a card's colour is drawn in a colour that shows on the
 * canvas (PRODUCT_DESIGN.md > Colouring edges by source card).
 *
 * The colour was read as hex. Light-theme card colours are rgba tints, which
 * parsed as nothing, so the edge took the card's 28 % tint and all but
 * vanished; the cyber theme looked colours up by pastel values no palette
 * writes any more, so its edges took the card's dark background colour on a
 * dark canvas.
 */
import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useEdgeStyling } from '../canvas/composables/edges/useEdgeStyling'

function highlightIn(theme: string) {
  const styling = useEdgeStyling({
    store: { updateEdgeLinkType: () => {}, updateEdgeColor: async () => {} },
    selectedEdgeId: ref(null),
    currentTheme: ref(theme),
    scale: ref(1),
    workspaceId: ref(null),
  })
  return styling
}

const RED_LIGHT = 'rgba(239, 68, 68, 0.28)'
const RED_LIGHT_OLD = 'rgba(239, 68, 68, 0.18)'
const RED_DARK = '#4d1f30'
const BLUE_LIGHT = 'rgba(59, 130, 246, 0.28)'
const BLUE_DARK = '#003d4d'

describe('the colour of an edge drawn in its card colour', () => {
  it.each([RED_LIGHT, RED_LIGHT_OLD, RED_DARK])('is an opaque red in the light theme for %s', card => {
    expect(highlightIn('light').getEdgeHighlightColor(card)).toBe('#dc2626')
  })

  it.each([RED_LIGHT, RED_DARK])('is a neon red in the cyber theme for %s', card => {
    expect(highlightIn('cyber').getEdgeHighlightColor(card)).toBe('#ff3366')
  })

  it.each(['dark', 'pitch-black'])('is a bright red in the %s theme, not the card background', theme => {
    expect(highlightIn(theme).getEdgeHighlightColor(RED_DARK)).toBe('#f87171')
  })

  it.each(['light', 'dark', 'cyber'])('follows the card: a blue card gives a blue edge in the %s theme', theme => {
    const styling = highlightIn(theme)
    const expected = { light: '#2563eb', dark: '#60a5fa', cyber: '#00ccff' }[theme]
    expect(styling.getEdgeHighlightColor(BLUE_LIGHT)).toBe(expected)
    expect(styling.getEdgeHighlightColor(BLUE_DARK)).toBe(expected)
  })

  it('has an arrowhead marker for every highlight colour', () => {
    for (const theme of ['light', 'dark', 'cyber']) {
      const styling = highlightIn(theme)
      const markers = new Set(styling.allMarkerColors.value.map(c => c.value))
      for (const card of [RED_LIGHT, RED_DARK]) {
        expect(markers.has(styling.getEdgeHighlightColor(card)), `${theme} ${card}`).toBe(true)
      }
    }
  })

  it('keeps a custom colour, and falls back for one it cannot read', () => {
    expect(highlightIn('light').getEdgeHighlightColor('#336699')).toBe('#336699')
    const fallback = highlightIn('light')
    expect(fallback.getEdgeHighlightColor('hsl(10 50% 50%)')).toBe(fallback.highlightColor.value)
  })
})
