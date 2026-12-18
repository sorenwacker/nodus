import { isColorValue } from '../../lib/colorValue'
/**
 * Node color utilities
 *
 * Handles legacy color mapping, theme color conversion, and node background generation
 */

// Light theme colors (rgba tints) - 28% opacity for better visibility
const lightColors = [
  'rgba(239, 68, 68, 0.28)',   // red
  'rgba(249, 115, 22, 0.28)',  // orange
  'rgba(234, 179, 8, 0.28)',   // yellow
  'rgba(34, 197, 94, 0.28)',   // green
  'rgba(59, 130, 246, 0.28)',  // blue
  'rgba(168, 85, 247, 0.28)',  // purple
  'rgba(236, 72, 153, 0.28)',  // pink
]

// Dark theme colors (solid dark backgrounds)
const darkColors = [
  '#4d1f30', // red
  '#4d3300', // orange
  '#4d4d00', // yellow
  '#004d20', // green
  '#003d4d', // blue
  '#2e194d', // purple
  '#4d004d', // magenta/pink
]

// Create bidirectional mappings
const lightToDark: Record<string, string> = {}
const darkToLight: Record<string, string> = {}
for (let i = 0; i < lightColors.length; i++) {
  lightToDark[lightColors[i]] = darkColors[i]
  darkToLight[darkColors[i]] = lightColors[i]
}

// Also map old opacity values (0.08 and 0.18)
const oldLightColors = [
  'rgba(239, 68, 68, 0.08)',
  'rgba(249, 115, 22, 0.08)',
  'rgba(234, 179, 8, 0.08)',
  'rgba(34, 197, 94, 0.08)',
  'rgba(59, 130, 246, 0.08)',
  'rgba(168, 85, 247, 0.08)',
  'rgba(236, 72, 153, 0.08)',
]
const old18LightColors = [
  'rgba(239, 68, 68, 0.18)',
  'rgba(249, 115, 22, 0.18)',
  'rgba(234, 179, 8, 0.18)',
  'rgba(34, 197, 94, 0.18)',
  'rgba(59, 130, 246, 0.18)',
  'rgba(168, 85, 247, 0.18)',
  'rgba(236, 72, 153, 0.18)',
]
for (let i = 0; i < oldLightColors.length; i++) {
  lightToDark[oldLightColors[i]] = darkColors[i]
  lightToDark[old18LightColors[i]] = darkColors[i]
  darkToLight[darkColors[i]] = lightColors[i] // Map to new 0.28 opacity
}

// Map legacy color values to current colors (28% opacity)
const legacyColorMap: Record<string, string> = {
  // Old solid pastels -> new rgba
  '#fecaca': 'rgba(239, 68, 68, 0.28)',
  '#fed7aa': 'rgba(249, 115, 22, 0.28)',
  '#fef08a': 'rgba(234, 179, 8, 0.28)',
  '#bbf7d0': 'rgba(34, 197, 94, 0.28)',
  '#bfdbfe': 'rgba(59, 130, 246, 0.28)',
  '#e9d5ff': 'rgba(168, 85, 247, 0.28)',
  '#fbcfe8': 'rgba(236, 72, 153, 0.28)',
  // Old very light pastels
  '#fef2f2': 'rgba(239, 68, 68, 0.28)',
  '#fff7ed': 'rgba(249, 115, 22, 0.28)',
  '#fefce8': 'rgba(234, 179, 8, 0.28)',
  '#f0fdf4': 'rgba(34, 197, 94, 0.28)',
  '#eff6ff': 'rgba(59, 130, 246, 0.28)',
  '#faf5ff': 'rgba(168, 85, 247, 0.28)',
  '#fdf2f8': 'rgba(236, 72, 153, 0.28)',
  // Old rgba values with different alphas
  'rgba(239, 68, 68, 0.08)': 'rgba(239, 68, 68, 0.28)',
  'rgba(249, 115, 22, 0.08)': 'rgba(249, 115, 22, 0.28)',
  'rgba(234, 179, 8, 0.08)': 'rgba(234, 179, 8, 0.28)',
  'rgba(34, 197, 94, 0.08)': 'rgba(34, 197, 94, 0.28)',
  'rgba(59, 130, 246, 0.08)': 'rgba(59, 130, 246, 0.28)',
  'rgba(168, 85, 247, 0.08)': 'rgba(168, 85, 247, 0.28)',
  'rgba(236, 72, 153, 0.08)': 'rgba(236, 72, 153, 0.28)',
  'rgba(239, 68, 68, 0.15)': 'rgba(239, 68, 68, 0.28)',
  'rgba(249, 115, 22, 0.15)': 'rgba(249, 115, 22, 0.28)',
  'rgba(234, 179, 8, 0.15)': 'rgba(234, 179, 8, 0.28)',
  'rgba(34, 197, 94, 0.15)': 'rgba(34, 197, 94, 0.28)',
  'rgba(59, 130, 246, 0.15)': 'rgba(59, 130, 246, 0.28)',
  'rgba(168, 85, 247, 0.15)': 'rgba(168, 85, 247, 0.28)',
  'rgba(236, 72, 153, 0.15)': 'rgba(236, 72, 153, 0.28)',
  // Old 0.18 opacity -> new 0.28
  'rgba(239, 68, 68, 0.18)': 'rgba(239, 68, 68, 0.28)',
  'rgba(249, 115, 22, 0.18)': 'rgba(249, 115, 22, 0.28)',
  'rgba(234, 179, 8, 0.18)': 'rgba(234, 179, 8, 0.28)',
  'rgba(34, 197, 94, 0.18)': 'rgba(34, 197, 94, 0.28)',
  'rgba(59, 130, 246, 0.18)': 'rgba(59, 130, 246, 0.28)',
  'rgba(168, 85, 247, 0.18)': 'rgba(168, 85, 247, 0.28)',
  'rgba(236, 72, 153, 0.18)': 'rgba(236, 72, 153, 0.28)',
  // Saturated values written by the agent tools, which kept a palette of their
  // own. They appear in no canvas palette, so they were layered over the
  // surface opaque and the card became a solid slab that ignored the theme
  // (PRODUCT_DESIGN.md > The colour a node is given)
  '#ef4444': 'rgba(239, 68, 68, 0.28)',
  '#f97316': 'rgba(249, 115, 22, 0.28)',
  '#eab308': 'rgba(234, 179, 8, 0.28)',
  '#22c55e': 'rgba(34, 197, 94, 0.28)',
  '#3b82f6': 'rgba(59, 130, 246, 0.28)',
  '#8b5cf6': 'rgba(168, 85, 247, 0.28)',
  '#ec4899': 'rgba(236, 72, 153, 0.28)',
  // The ontology importer's "purple for classes", written onto every class
  // node it created. The same value on a subClassOf edge is left alone: an
  // edge stroke is drawn as given.
  '#9333ea': 'rgba(168, 85, 247, 0.28)',
  // Recognised but not offered: the node palette holds no grey, and a node
  // already carrying it should still not render as a slab.
  '#6b7280': 'rgba(107, 114, 128, 0.28)',
}

/**
 * Normalize legacy color values to current format
 */
function normalizeLegacyColor(color: string): string {
  return legacyColorMap[color] || color
}

/**
 * The position of a card colour in the node palette (red, orange, yellow,
 * green, blue, purple, pink), whichever theme or older opacity it was written
 * in, or null for a colour the palette does not hold.
 */
export function paletteIndex(color: string): number | null {
  const normalized = normalizeLegacyColor(color)
  const dark = lightToDark[normalized] ?? normalized
  const index = darkColors.indexOf(dark)
  return index === -1 ? null : index
}

/**
 * Check if a theme is dark
 */
function isDarkTheme(theme: string): boolean {
  return theme === 'dark' || theme === 'pitch-black' || theme === 'cyber'
}

/**
 * Convert a color to the appropriate palette for the current theme
 * This ensures colors look consistent when switching themes
 */
function convertColorForTheme(color: string, currentTheme: string): string {
  const isDark = isDarkTheme(currentTheme)

  // First normalize legacy colors
  const normalized = normalizeLegacyColor(color)

  if (isDark) {
    // In dark mode, convert light colors to dark equivalents
    if (lightToDark[normalized]) {
      return lightToDark[normalized]
    }
    // Check if it's already a dark color
    if (darkColors.includes(normalized)) {
      return normalized
    }
  } else {
    // In light mode, convert dark colors to light equivalents
    if (darkToLight[normalized]) {
      return darkToLight[normalized]
    }
    // Check if it's already a light color
    if (lightColors.includes(normalized)) {
      return normalized
    }
  }

  return normalized
}

/**
 * Get node background - layers transparent color over solid base
 * Handles legacy color normalization and theme-aware color conversion
 */
export function getNodeBackground(colorTheme: string | null, currentTheme: string): string | undefined {
  // A word that is not a colour would be discarded when the background is
  // computed, leaving the card with none
  // (PRODUCT_DESIGN.md > A node's colour is a colour or nothing)
  if (!colorTheme || !isColorValue(colorTheme)) return undefined

  // Convert color to appropriate palette for current theme
  const themeColor = convertColorForTheme(colorTheme, currentTheme)

  // Use linear-gradient to layer transparent color over solid background
  return `linear-gradient(${themeColor}, ${themeColor}), var(--bg-surface)`
}


/** A colour a node or frame currently carries, with the swatch to draw for it. */
export interface ColorInUse {
  value: string
  display: string
}

/** A palette entry the colour bar offers. */
export interface PaletteColor {
  value: string | null
  display: string | null
}

/**
 * The colours currently in use that the colour bar should offer as a row.
 *
 * Only colours the palette does not already offer: the row exists to reach a
 * colour the presets do not carry, and one that is already a swatch directly
 * below it repeats the same choice twice and crowds out the custom colours
 * (PRODUCT_DESIGN.md > The colour a node is given). The palette is the active
 * theme's, so a colour this theme does not offer still belongs in the row,
 * being unreachable otherwise.
 *
 * Args:
 *   colored: Stored colour of every node and frame; empty values are ignored.
 *   palette: The presets the bar already offers, for the active theme.
 *
 * Returns:
 *   One entry per distinct colour the palette does not carry. Its display is
 *   the stored value, which is the only thing there is to draw it with.
 */
export function colorsInUseFor(colored: Array<string | null | undefined>, palette: PaletteColor[]): ColorInUse[] {
  const values = new Set<string>()
  for (const value of colored) {
    if (value) values.add(value)
  }

  return Array.from(values)
    .filter(value => !palette.some(preset => preset.value === value))
    .map(value => ({ value, display: value }))
}
