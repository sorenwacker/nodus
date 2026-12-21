/**
 * The agent's guide to the app itself, from the feature catalog that writes
 * the starter note "What Nodus can do" (PRODUCT_DESIGN.md > Answering
 * questions about the app).
 *
 * Handles: app_guide
 */

import { defineTool } from '../registry'
import { guideFeature, unknownFeatureMessage } from '../../lib/appGuide'

export function registerAppGuideTools(): void {
  defineTool<{ feature: string }>(
    'app_guide',
    'Look up a Nodus feature by its id from the APP FEATURES list: what it does, where it is in the app, and the starter note to try it on or what it needs. Answers are in the language of the app',
    {
      type: 'object',
      properties: {
        feature: { type: 'string', description: 'Feature id from the APP FEATURES list, for example timelines' },
      },
      required: ['feature'],
    },
    async args => {
      const described = guideFeature(args.feature)
      return described ? `${described.name}: ${described.description}` : unknownFeatureMessage(args.feature)
    },
    { category: 'query' }
  )
}
