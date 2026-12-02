#!/usr/bin/env node

/**
 * Nodus MCP Server
 *
 * An MCP server that connects to a running Nodus instance via WebSocket,
 * allowing AI tools like Claude Desktop to interact with your knowledge graph.
 *
 * Usage:
 *   npx nodus-mcp-server
 *
 * Configuration for Claude Desktop (~/.config/claude/claude_desktop_config.json):
 *   {
 *     "mcpServers": {
 *       "nodus": {
 *         "command": "npx",
 *         "args": ["nodus-mcp-server"]
 *       }
 *     }
 *   }
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { NodusWebSocketClient } from './websocket-client.js'
import { NODUS_TOOLS } from './tools/index.js'

// Normally the port comes from ~/.nodus/mcp-server.json, which Nodus writes;
// NODUS_MCP_PORT overrides it (PRODUCT_DESIGN.md > Finding Nodus)
const PORT = process.env.NODUS_MCP_PORT ? parseInt(process.env.NODUS_MCP_PORT, 10) : undefined

class NodusMcpServer {
  private server: Server
  private wsClient: NodusWebSocketClient

  constructor() {
    this.server = new Server(
      {
        name: 'nodus-mcp-server',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
        instructions: [
          'Nodus stores knowledge in Open Knowledge Format (OKF v0.2): Markdown',
          'with YAML frontmatter, readable by Obsidian.',
          '',
          'When writing node content:',
          '- Write the body only. Nodus adds the frontmatter (type, title, tags,',
          '  generated); authoring a frontmatter block in content duplicates it.',
          '- Link concepts with [[wikilinks]] to node titles, not Markdown links.',
          '- Use #tags, **bold** and lists in the body.',
          '- A node title is the entity or concept name, not a sentence.',
        ].join('\n'),
      }
    )

    this.wsClient = new NodusWebSocketClient({
      port: PORT,
      onConnected: () => {
        console.error('[Nodus MCP] Connected to Nodus')
      },
      onDisconnected: () => {
        console.error('[Nodus MCP] Disconnected from Nodus')
      },
      onApproved: () => {
        console.error('[Nodus MCP] Connection approved')
      },
      onError: (error) => {
        console.error('[Nodus MCP] Error:', error.message)
      },
    })

    this.setupHandlers()
  }

  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: NODUS_TOOLS,
      }
    })

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params

      // Startup says the server retries when a tool is called, so it does
      // (PRODUCT_DESIGN.md > Reconnecting to Nodus)
      if (!this.wsClient.isConnected()) {
        try {
          await this.wsClient.ensureConnected()
        } catch {
          // Fall through to the message below, which says which state applies
        }
      }

      // "Not connected" covered three different situations, and the advice
      // suited only one of them: Nodus not running, the MCP server switched
      // off, and a connection waiting for the user to approve it. Say which
      // (PRODUCT_DESIGN.md > Reporting MCP errors)
      if (!this.wsClient.isConnected()) {
        return {
          content: [
            {
              type: 'text',
              text: this.wsClient.wasRefused()
                ? 'Error: Nodus refused this connection. Forget this client in Settings > Integrations, then restart it to ask again.'
                : this.wsClient.isAwaitingApproval()
                  ? 'Error: Waiting for this connection to be approved in Nodus. Approve it in the prompt Nodus is showing.'
                  : this.wsClient.hasEverConnected()
                    ? 'Error: The connection to Nodus dropped. Nodus may have closed, or the MCP server may have been switched off in Settings > Integrations.'
                    : 'Error: Could not reach Nodus. Check that Nodus is running and that the MCP server is enabled in Settings > Integrations.',
            },
          ],
          isError: true,
        }
      }

      try {
        const result = await this.wsClient.request(name, args as Record<string, unknown>)

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${message}`,
            },
          ],
          isError: true,
        }
      }
    })
  }

  async start(): Promise<void> {
    console.error('[Nodus MCP] Starting server...')

    // Connect to Nodus WebSocket server
    try {
      await this.wsClient.connect()
    } catch (error) {
      console.error('[Nodus MCP] Failed to connect to Nodus. Make sure Nodus is running.')
      console.error('[Nodus MCP] Will continue and retry connection when tools are called.')
    }

    // Start MCP server using stdio transport
    const transport = new StdioServerTransport()
    await this.server.connect(transport)

    console.error('[Nodus MCP] Server running')
  }
}

// Start the server
const server = new NodusMcpServer()
server.start().catch((error) => {
  console.error('[Nodus MCP] Fatal error:', error)
  process.exit(1)
})
