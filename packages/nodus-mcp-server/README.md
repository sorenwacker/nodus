# nodus-mcp-server

MCP (Model Context Protocol) server for Nodus. Allows AI tools like Claude Desktop to interact with your Nodus knowledge graph.

## Installation

The client ships with Nodus: each packaged build carries it as one bundled file, and Nodus copies it to `~/.nodus/mcp/nodus-mcp-server.mjs` when it starts the MCP server. It is not published to npm. Running it needs Node.js 18 or later.

The client connects to the running app over a local WebSocket. Nodus must be open with the MCP server enabled whenever an assistant uses it.

## Configuration

Open Nodus, go to **Settings > Integrations** and select **Enable MCP Server**. The panel shows the setup for your machine, with the full paths to Node and to the client filled in:

- **Claude Desktop:** a JSON entry for its configuration file
- **Claude Code:** a `claude mcp add` command to run in a terminal

Both name Node by its absolute path: an assistant starts the client with a minimal environment, in which a Node installed by nvm, fnm or Volta is often not found by name. When the assistant connects for the first time, approve the connection in Nodus.

## Building from source

```bash
cd packages/nodus-mcp-server
npm ci
npm run build    # type-checks and writes dist/index.js
```

A development build of the app (`make dev`) shows the setup for `dist/index.js`. `npm run build:mcp-client`, run from the repository root, writes the bundled file a packaged build carries.

## Available Tools

### Read Operations

- **list_nodes** - List nodes in the current workspace; `fields` picks which fields to return, and `degree` is available as a field
- **get_nodes_by_tag** - List the nodes carrying a tag
- **get_node** - Get a specific node by ID with full content
- **search_nodes** - Search nodes by title or content
- **get_edges** - Get edges between nodes; filter by node, by label, or to unlabelled edges only, and optionally include the endpoint titles
- **get_edge_labels** - Count the edges carrying each distinct label, and the unlabelled ones
- **list_tags** - List every tag in use with its note count, its tag node if one is drawn, and the edges at that node

### Write Operations

- **create_node** - Create a new node
- **update_node** - Update an existing node (title, content, position)
- **batch_update_nodes** - Update several nodes in one call; a batch that would outrun the request timeout stops in time and lists the ids it did not attempt, to be resent
- **delete_node** - Delete a node
- **rebuild_tag_nodes** - Regenerate the tag nodes and tagged edges of the open workspace from the notes' tags: merge duplicates, drop unused tag nodes, and connect every shared tag

### Edge Operations

- **create_edge** - Create a connection between two nodes, named by id or by title
- **update_edge** - Update an edge (label, directed)
- **batch_update_edges** - Update the label, direction, or color of many edges in one call, with a result per edge
- **delete_edge** - Delete an edge

### Zotero

- **add_to_zotero** - Add nodes to the Zotero library as items of the node's item type and link each node to its item; DOIs already in the library are skipped
- **zotero_list_collections** - List the collections of the library
- **zotero_search_items** - Search the library, a collection or the trash; each result names the workspace node linked to it
- **zotero_get_item** - Read one item with all its fields and child notes
- **import_zotero_items** - Create citation nodes for named items or a collection; items already in the workspace are skipped
- **zotero_create_item** - Create an item of any Zotero item type, e.g. a dataset or software; a DOI already in the library is refused
- **zotero_update_item** - Set fields of one item against the version it was read at; a change made in Zotero since is reported as a conflict
- **zotero_add_tags**, **zotero_remove_tags** - Add or remove tags on items, keeping their other tags
- **zotero_add_to_collection**, **zotero_remove_from_collection** - File items in a collection or take them out
- **zotero_trash_items**, **zotero_restore_items** - Move items to the Zotero trash or back; nothing is deleted permanently
- **zotero_add_note** - Add a child note to an item
- **zotero_create_collection**, **zotero_rename_collection**, **zotero_delete_collection** - Create, rename or move, and delete collections; deleting a collection keeps its items

### Workspaces

- **list_workspaces** - List all workspaces; the one open in the app is marked
- **set_workspace** - Scope this connection to a workspace by id or name
- **get_workspace** - Show which workspace this connection is scoped to
- **create_workspace** - Create an empty workspace; a name already in use is rejected

### Canvas Operations

- **get_viewport** - Get current canvas viewport position and zoom
- **focus_node** - Focus the canvas on a specific node

### The app

- **app_guide** - What a Nodus feature does, where it is in the app, and the starter note to try it on or what it needs, in the app's language. Without a feature, the list of feature ids and names

## Environment Variables

- `NODUS_MCP_PORT` - WebSocket port. Normally unset: the port is read from `~/.nodus/mcp-server.json`, which Nodus writes while its MCP server runs

## Security

- All connections require explicit user approval in Nodus; an approved client keeps a token in `~/.nodus/mcp-token`, which stops working after 90 days without use
- The WebSocket server only listens on localhost (127.0.0.1)
- No remote connections are allowed
- Before sending its token or anything else, the client makes the server prove it knows the secret Nodus wrote to `~/.nodus/mcp-server.json` (readable only by your account). A program that holds the port, or the port of a stale file, cannot prove it and gets nothing

## License

MIT
