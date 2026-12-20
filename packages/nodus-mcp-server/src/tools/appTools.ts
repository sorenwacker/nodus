/**
 * The app itself: what Nodus can do and where each feature is
 * (PRODUCT_DESIGN.md > Answering questions about the app)
 */
import type { McpToolDeclaration } from './types'

export const APP_TOOLS: McpToolDeclaration[] = [
  {
    name: 'app_guide',
    description:
      'What a Nodus feature does, where it is in the app, and the starter note to try it on or what it needs from outside, in the language of the app. Call it without a feature for the list of feature ids and names. Reads no graph data.',
    inputSchema: {
      type: 'object',
      properties: {
        feature: {
          type: 'string',
          description: 'Feature id from the list app_guide returns without a feature, for example timelines.',
        },
      },
    },
  },
]
