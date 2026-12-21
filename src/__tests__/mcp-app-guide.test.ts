/**
 * app_guide over MCP: an assistant connected from outside asks what Nodus can
 * do and gets the same answer as the in-app agent
 * (PRODUCT_DESIGN.md > Answering questions about the app).
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { createMcpMessageHandler, type McpStoreInterface } from '../mcp/messageHandler'
import { JsonRpcErrorCodes } from '../mcp/types'
import { FEATURE_CATALOG, getFeatureTexts } from '../lib/featureCatalog'
import { getStarterTitles } from '../lib/templates'
import { toolRegistry, type ToolContext } from '../llm/registry'
import { registerCoreTools } from '../llm/tools'
import { NODUS_TOOLS } from '../../packages/nodus-mcp-server/src/tools'

registerCoreTools()

// A store that answers nothing: the guide must not read the graph
const handler = createMcpMessageHandler({} as McpStoreInterface)
const agentContext = { store: { filteredNodes: [] }, log: () => {} } as unknown as ToolContext

function request(params: Record<string, unknown> = {}) {
  return { jsonrpc: '2.0' as const, id: 1, method: 'app_guide', params }
}

describe('MCP app_guide', () => {
  beforeEach(() => localStorage.removeItem('nodus-locale'))

  it('is advertised with an optional feature', () => {
    const tool = NODUS_TOOLS.find(t => t.name === 'app_guide')
    expect(tool).toBeDefined()
    expect(tool?.inputSchema.required ?? []).not.toContain('feature')
  })

  it('lists every feature with its name in the app language when no feature is given', async () => {
    localStorage.setItem('nodus-locale', 'fr')
    const res = await handler.handleRequest(request(), 'conn-a')

    expect(res.error).toBeUndefined()
    const fr = getFeatureTexts('fr')
    expect(res.result).toEqual({
      features: FEATURE_CATALOG.map(entry => ({ id: entry.id, name: fr.features[entry.id].name })),
    })
  })

  it('describes a feature as the in-app agent does', async () => {
    localStorage.setItem('nodus-locale', 'de')
    const res = await handler.handleRequest(request({ feature: 'timelines' }), 'conn-a')

    expect(res.error).toBeUndefined()
    const result = res.result as { id: string; name: string; description: string }
    const de = getFeatureTexts('de').features.timelines
    expect(result.id).toBe('timelines')
    expect(result.name).toBe(de.name)
    expect(result.description).toContain(de.where)
    expect(result.description).toContain(getStarterTitles('de').projectKickoff)

    const agent = await toolRegistry.execute('app_guide', { feature: 'timelines' }, agentContext)
    expect(agent).toBe(`${result.name}: ${result.description}`)
  })

  it('refuses an unknown feature as invalid parameters and names the ids', async () => {
    const res = await handler.handleRequest(request({ feature: 'teleport' }), 'conn-a')

    expect(res.error?.code).toBe(JsonRpcErrorCodes.INVALID_PARAMS)
    for (const entry of FEATURE_CATALOG) expect(res.error?.message).toContain(entry.id)
  })
})
