/**
 * The app guide in the app's language, shared by the in-app agent's app_guide
 * tool and the MCP handler of the same name, so the two cannot describe a
 * feature differently (PRODUCT_DESIGN.md > Answering questions about the app).
 *
 * Kept apart from the feature catalog because the starter titles come from the
 * templates, which import the catalog.
 */
import { describeFeature, featureNames, type FeatureDescription, type FeatureId } from './featureCatalog'
import { getStarterTitles } from './templates'

/** The app's language, as the starter content is seeded in it */
function appLocale(): string {
  return localStorage.getItem('nodus-locale') || 'en'
}

/** One feature in the app's language, or null for an unknown id */
export function guideFeature(id: string): FeatureDescription | null {
  const locale = appLocale()
  return describeFeature(id, locale, getStarterTitles(locale))
}

/** Every feature id with its name in the app's language */
export function guideFeatureList(): Array<{ id: FeatureId; name: string }> {
  return featureNames(appLocale())
}

/** The message for an id the catalog does not have */
export function unknownFeatureMessage(id: string): string {
  return `Unknown feature "${id}". Feature ids: ${guideFeatureList().map(f => f.id).join(', ')}`
}
