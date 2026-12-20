# Getting Started

## Installation

Nodus is not yet signed with an Apple or Microsoft certificate, so macOS and Windows warn before the first launch. Before overriding that warning, check that the file is the one the release published: every release lists the SHA-256 checksum of each installer in `SHA256SUMS.txt` on its [release page](https://github.com/sorenwacker/nodus/releases).

1. Download `SHA256SUMS.txt` from the same release as the installer.
2. Compute the installer's checksum:
   - macOS and Linux: `shasum -a 256 Nodus_*` (Linux also: `sha256sum Nodus_*`)
   - Windows (PowerShell): `Get-FileHash .\Nodus_*_x64-setup.exe -Algorithm SHA256`
3. Compare it with the line for that file in `SHA256SUMS.txt`. If they differ, do not open the file.

### macOS
1. Download `Nodus_x.x.x_universal.dmg` from [Releases](https://github.com/sorenwacker/nodus/releases)
2. Check its checksum (see above)
3. Open the DMG and drag Nodus to Applications
4. On first launch, right-click Nodus and select "Open" to get past the Gatekeeper warning

### Windows
1. Download `Nodus_x.x.x_x64-setup.exe` from [Releases](https://github.com/sorenwacker/nodus/releases)
2. Check its checksum (see above)
3. Run the installer; if SmartScreen warns, click "More info" and "Run anyway"

### Linux
1. Download `Nodus_x.x.x_amd64.AppImage` from [Releases](https://github.com/sorenwacker/nodus/releases)
2. Check its checksum (see above)
3. Make executable: `chmod +x Nodus_*.AppImage`
4. Run: `./Nodus_*.AppImage`

Or install the `.deb` package:
```bash
sudo dpkg -i Nodus_x.x.x_amd64.deb
```

## First Steps

The default workspace opens with starter notes to try things on. The note **What Nodus can do** lists every feature in one line each, with where to find it and the starter note that shows it. Features that need something from outside, such as a PDF or a language model, are listed at its end. To get the starter notes back, open the default workspace, select **Edit Workspace** in the toolbar and select **Reset to starter content**; this deletes the other notes in the default workspace.

### Creating Your First Node
1. Double-click anywhere on the canvas to create a new node
2. Type a title and press Enter
3. Add content using Markdown syntax

### Connecting Nodes
1. Hover over a node to see connection handles
2. Drag from one handle to another node
3. Select edge type: related, cites, supports, contradicts

### Using Typst Math
Wrap math expressions in dollar signs:
- Inline: `$x^2 + y^2 = z^2$`
- Block: `$$integral_0^1 f(x) dif x$$`

See [Typst Math Reference](typst-math-reference.md) for syntax.

### Importing an Obsidian Vault
1. Select **Import Vault** in the toolbar (the upload icon)
2. Select **Browse** and choose your Obsidian vault folder
3. Choose whether the notes go into a new workspace or the current one
4. Select **Import**

## Connecting an AI assistant

An AI assistant that supports the Model Context Protocol (MCP), such as Claude Desktop or Claude Code, can read and change your notes. The assistant runs a small client that is installed with Nodus and connects to the running app.

**Prerequisite:** Node.js 18 or later.

1. Open **Settings > Integrations**.
2. Select **Enable MCP Server**.
3. Copy the setup for your assistant. For Claude Desktop, add the JSON entry to its configuration file. For Claude Code, run the `claude mcp add` command in a terminal.
4. Restart the assistant.
5. When Nodus asks whether to approve the connection, select **Approve**.

The assistant lists the Nodus tools, and Settings > Integrations lists it under **Trusted clients**. Nodus must be open with the server enabled whenever the assistant uses it.

## Staying up to date

Nodus asks the release server once per launch whether a newer version exists and shows a strip at the bottom of the window when there is one. Nothing is downloaded until you choose to install; choosing to install downloads the update, verifies its signature and restarts the application.

Turn the check off in Settings > General if you would rather update by hand.

## Keyboard Shortcuts

| Action | Shortcut |
|--------|----------|
| New node | Double-click |
| Delete selected | `Backspace` or `Delete` |
| Select all | `Cmd/Ctrl + A` |
| Undo | `Cmd/Ctrl + Z` |
| Redo | `Cmd/Ctrl + Shift + Z` |
| Fit to screen | `F` |
| Layout | `L` |
| Neighborhood view | `N` |
| Find in node | `Cmd/Ctrl + F` |
