/**
 * Node CRUD tool registrations
 *
 * Handles: create_node, create_edge, create_edges_batch, delete_node, delete_edges, update_edge, delete_matching
 */

import { defineTool, findNodeByTitle } from '../registry'
import { cleanContent } from '../utils'
import { withDateFields } from '../../lib/contentParser'
import { placeCard, cardRect, NEW_CARD_SIZE } from '../../lib/cardPlacement'

export function registerNodeTools(): void {
  defineTool<{
    title: string
    content?: string
    x?: number
    y?: number
    near?: string
    date?: string
    date_end?: string
    tags?: string[]
    border_style?: 'solid' | 'dashed'
  }>(
    'create_node',
    'Create a new node on the canvas with a title and markdown content',
    {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Node title' },
        content: { type: 'string', description: 'Markdown content for the node' },
        x: { type: 'number', description: 'X position (optional)' },
        y: { type: 'number', description: 'Y position (optional)' },
        near: {
          type: 'string',
          description:
            'Title of an existing node to place the new node beside, e.g. the node it will link to. Without x, y or near the node takes a free spot at the centre of the view.',
        },
        date: {
          type: 'string',
          description: 'Point in time for the timeline, e.g. "1969-07-20", "1500", "20 BC"',
        },
        date_end: { type: 'string', description: 'End of a date range (optional)' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Tags for the node (optional)' },
        border_style: {
          type: 'string',
          enum: ['solid', 'dashed'],
          description: 'Border of the card: solid (default) or dashed, to set it apart, e.g. a risk or an open point',
        },
      },
      required: ['title'],
    },
    async (args, ctx) => {
      try {
        // Beside `near`, or at a free spot at the centre of the view, never on
        // another card (PRODUCT_DESIGN.md > Placing a new card)
        const nodes = ctx.store.filteredNodes
        const anchorNode = args.near ? findNodeByTitle(nodes, args.near) : undefined
        if (args.near && !anchorNode) {
          return `No node titled "${args.near}" to place the new node beside; nothing was created`
        }
        const position =
          args.x !== undefined && args.y !== undefined
            ? { x: args.x, y: args.y }
            : placeCard({
                anchor: anchorNode
                  ? cardRect(anchorNode)
                  : ctx.screenToCanvas(window.innerWidth / 2, window.innerHeight / 2),
                size: NEW_CARD_SIZE,
                others: nodes.map(cardRect),
              })

        const node = await ctx.store.createNode({
          title: args.title || '',
          node_type: 'note',
          // Dates live in frontmatter, written by the same helper the MCP
          // surface uses
          markdown_content: withDateFields(
            cleanContent(args.content),
            args.date,
            args.date_end
          ),
          tags: args.tags,
          canvas_x: ctx.snapToGrid(position.x),
          canvas_y: ctx.snapToGrid(position.y),
          border_style: args.border_style === 'dashed' ? 'dashed' : undefined,
        })

        return `Created node "${args.title}" with id ${node.id}`
      } catch (e) {
        console.error('[create_node] Error:', e)
        return `Error creating node: ${e}`
      }
    },
    { category: 'crud' }
  )

  defineTool<{ from_title: string; to_title: string; label?: string; color?: string }>(
    'create_edge',
    'Create an edge connecting two nodes by their titles',
    {
      type: 'object',
      properties: {
        from_title: { type: 'string', description: 'Title of source node' },
        to_title: { type: 'string', description: 'Title of target node' },
        label: { type: 'string', description: 'Edge label (optional)' },
        color: { type: 'string', description: 'Edge color as hex code, e.g. #ff0000 (optional)' },
      },
      required: ['from_title', 'to_title'],
    },
    async (args, ctx) => {
      const fromNode = findNodeByTitle(ctx.store.filteredNodes, args.from_title)
      const toNode = findNodeByTitle(ctx.store.filteredNodes, args.to_title)
      if (!fromNode) return `Error: Node "${args.from_title}" not found`
      if (!toNode) return `Error: Node "${args.to_title}" not found`

      await ctx.store.createEdge({
        source_node_id: fromNode.id,
        target_node_id: toNode.id,
        label: args.label,
        color: args.color,
      })
      return `Created edge from "${args.from_title}" to "${args.to_title}"`
    },
    { category: 'crud' }
  )

  defineTool<{ edges: Array<{ from_title: string; to_title: string; label?: string; color?: string }> }>(
    'create_edges_batch',
    'Create multiple edges at once. More efficient than create_edge for mind maps and graphs.',
    {
      type: 'object',
      properties: {
        edges: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from_title: { type: 'string', description: 'Source node title' },
              to_title: { type: 'string', description: 'Target node title' },
              label: { type: 'string', description: 'Edge label (optional)' },
              color: { type: 'string', description: 'Edge color as hex code, e.g. #ff0000 (optional)' },
            },
            required: ['from_title', 'to_title'],
          },
          description: 'Array of edges to create',
        },
      },
      required: ['edges'],
    },
    async (args, ctx) => {
      const results: string[] = []
      let created = 0
      let failed = 0

      ctx.log(`> Creating ${args.edges.length} edges...`)

      for (const edge of args.edges) {
        const fromNode = findNodeByTitle(ctx.store.filteredNodes, edge.from_title)
        const toNode = findNodeByTitle(ctx.store.filteredNodes, edge.to_title)

        if (!fromNode) {
          results.push(`Skip: "${edge.from_title}" not found`)
          ctx.log(`    ! "${edge.from_title}" not found`)
          failed++
          continue
        }
        if (!toNode) {
          results.push(`Skip: "${edge.to_title}" not found`)
          ctx.log(`    ! "${edge.to_title}" not found`)
          failed++
          continue
        }

        await ctx.store.createEdge({
          source_node_id: fromNode.id,
          target_node_id: toNode.id,
          label: edge.label,
          color: edge.color,
        })
        const label = edge.label ? ` [${edge.label}]` : ''
        ctx.log(`    → "${edge.from_title}" → "${edge.to_title}"${label}`)
        created++
      }

      ctx.log(`> Done: ${created} edges created, ${failed} failed`)

      if (failed > 0) {
        return `Created ${created} edges, ${failed} failed: ${results.join('; ')}`
      }
      return `Created ${created} edges`
    },
    { category: 'batch' }
  )

  defineTool<{ title: string }>(
    'delete_node',
    'Delete a single node by its title',
    {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Title of node to delete' },
      },
      required: ['title'],
    },
    async (args, ctx) => {
      const node = findNodeByTitle(ctx.store.filteredNodes, args.title)
      if (!node) return `Error: Node "${args.title}" not found`
      // Use NodeService for guaranteed undo, fall back to store
      if (ctx.service) {
        await ctx.service.deleteNode(node.id)
      } else {
        await ctx.store.deleteNode(node.id)
      }
      return `Deleted node "${args.title}"`
    },
    { category: 'crud' }
  )

  defineTool<{ filter: string }>(
    'delete_edges',
    'Delete edges. Use to remove connections without deleting nodes.',
    {
      type: 'object',
      properties: {
        filter: { type: 'string', description: '"all" to delete all edges, or node title to delete edges from/to that node' },
      },
      required: ['filter'],
    },
    async (args, ctx) => {
      // Everything only when asked for by name: arguments the registry could
      // not parse arrive as none (PRODUCT_DESIGN.md > Agent tools that delete
      // in bulk)
      const filter = args.filter?.trim()
      if (!filter) return 'Error: give a filter: "all", or the title of a node whose edges to delete'
      let edges = [...ctx.store.filteredEdges]

      if (filter !== 'all') {
        const node = findNodeByTitle(ctx.store.filteredNodes, filter)
        if (node) {
          edges = edges.filter(e => e.source_node_id === node.id || e.target_node_id === node.id)
        } else {
          return `Node "${filter}" not found`
        }
      }

      if (edges.length === 0) return 'No edges to delete'

      ctx.log(`> Deleting ${edges.length} edges...`)
      for (const edge of edges) {
        await ctx.store.deleteEdge(edge.id)
      }
      return `Deleted ${edges.length} edges`
    },
    { category: 'crud' }
  )

  defineTool<{ from_title: string; to_title: string; label?: string; color?: string }>(
    'update_edge',
    'Update an edge label or color by specifying the connected node titles',
    {
      type: 'object',
      properties: {
        from_title: { type: 'string', description: 'Title of source node' },
        to_title: { type: 'string', description: 'Title of target node' },
        label: { type: 'string', description: 'New edge label (optional)' },
        color: { type: 'string', description: 'New edge color as hex code, e.g. #ff0000 (optional)' },
      },
      required: ['from_title', 'to_title'],
    },
    async (args, ctx) => {
      const fromNode = findNodeByTitle(ctx.store.filteredNodes, args.from_title)
      const toNode = findNodeByTitle(ctx.store.filteredNodes, args.to_title)
      if (!fromNode) return `Error: Node "${args.from_title}" not found`
      if (!toNode) return `Error: Node "${args.to_title}" not found`

      // Find the edge between these nodes
      const edge = ctx.store.filteredEdges.find(
        e => (e.source_node_id === fromNode.id && e.target_node_id === toNode.id) ||
             (e.source_node_id === toNode.id && e.target_node_id === fromNode.id)
      )
      if (!edge) return `Error: No edge between "${args.from_title}" and "${args.to_title}"`

      const updates: string[] = []

      if (args.label !== undefined && ctx.store.updateEdgeLabel) {
        await ctx.store.updateEdgeLabel(edge.id, args.label || null)
        updates.push(`label="${args.label || '(none)'}"`)
      }

      if (args.color !== undefined && ctx.store.updateEdgeColor) {
        await ctx.store.updateEdgeColor(edge.id, args.color || null)
        updates.push(`color="${args.color || 'default'}"`)
      }

      if (updates.length === 0) {
        return 'No updates provided (specify label or color)'
      }

      return `Updated edge "${args.from_title}" -> "${args.to_title}": ${updates.join(', ')}`
    },
    { category: 'crud' }
  )

  defineTool<{ filter: string }>(
    'delete_matching',
    'Delete multiple nodes matching a filter.',
    {
      type: 'object',
      properties: {
        filter: { type: 'string', description: '"all", "even", "odd", "empty", or search term' },
      },
      required: ['filter'],
    },
    async (args, ctx) => {
      // Everything only when asked for by name: arguments the registry could
      // not parse arrive as none (PRODUCT_DESIGN.md > Agent tools that delete
      // in bulk)
      const filter = args.filter?.trim()
      if (!filter) return 'Error: give a filter: "all", "even", "odd", "empty", or a search term'
      let nodes = [...ctx.store.filteredNodes]

      // The first number in a title; a title without one is neither even nor odd
      const numberIn = (title: string) => title.match(/\d+/)?.[0]
      if (filter === 'even' || filter === 'odd') {
        const remainder = filter === 'even' ? 0 : 1
        nodes = nodes.filter(n => {
          const digits = numberIn(n.title)
          return digits !== undefined && parseInt(digits) % 2 === remainder
        })
      } else if (filter === 'empty') {
        nodes = nodes.filter(n => !n.markdown_content?.trim())
      } else if (filter !== 'all') {
        const term = filter.toLowerCase()
        nodes = nodes.filter(n => n.title.toLowerCase().includes(term))
      }

      if (nodes.length === 0) return `No nodes match filter "${filter}"`

      ctx.log(`> Deleting ${nodes.length} nodes...`)
      // Use NodeService for guaranteed undo, fall back to store
      if (ctx.service) {
        await ctx.service.deleteNodes(nodes.map(n => n.id))
      } else {
        for (const node of nodes) {
          await ctx.store.deleteNode(node.id)
        }
      }
      return `Deleted ${nodes.length} nodes (${filter})`
    },
    { category: 'crud' }
  )
}
