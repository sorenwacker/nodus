# Changelog

All notable changes to Nodus are documented in this file.

## [Unreleased]

### Added
- MCP clients have `app_guide` too: without a feature it lists the features with their names, with a feature id it returns the same description the in-app agent gets, in the app's language. An assistant connected from outside could not tell how to do something in Nodus
- The agent answers how to do something in Nodus: its prompt lists the features of the same catalog that writes "What Nodus can do", and the read-only tool `app_guide` returns what a feature does and where it is, in the app's language. It suggests at most one feature per reply
- The default workspace has a starter note "What Nodus can do": one line per feature on the Features page, saying what it does, where it is in the app and which starter note to try it on, or what it needs from outside. It is generated from a feature catalog in all five locales, and a test fails when a section of the Features page is missing from the catalog. Existing users get it with Reset to starter content in the Edit Workspace dialog of the default workspace
- Sync between computers over SSH: Settings > Integrations > Sync names another computer by its SSH host, and Sync now, or the start of Nodus, brings the two databases to the same graph in both directions, without a server. A change made on both computers keeps the later one, per property, and a replaced note text or title stays in node history (Features > Sync between computers)

### Security
- The node agent's `fetch_url` refuses loopback and private addresses written as IPv4-mapped IPv6 (`[::ffff:127.0.0.1]`), which passed the check as public, and addresses in the shared range `100.64.0.0/10`
- serde_json 1.0.157 replaces 1.0.154, which could overflow the stack while parsing crafted JSON (RUSTSEC-2026-0650, with RUSTSEC-2026-0649 and RUSTSEC-2026-0659); the MCP connection and the sync parse JSON from outside the app
- The development tools use minimatch 11.0.31 and glob 15.0.20, which replace 11.0.10 (CPU exhaustion from a crafted pattern, GHSA-p9q2-3w37-w9wr, and two flaws in its cache of patterns, GHSA-49wm-jrhm-7jr8 and GHSA-2mvf-44v5-7m6v) and 14.0.7 (ignore patterns that were bypassed, GHSA-c2rc-mfgr-7g6v, GHSA-hp5p-9wvv-f553 and GHSA-ph72-6qx5-m2gq); neither package is part of the app

### Fixed
- The type check no longer depends on mermaid for the types of `d3-force`: `@types/d3-force` arrived only through mermaid 12, so the update to mermaid 13 failed it. It and `@vue/compiler-sfc`, which a test imports, are now declared, and a gate test fails on an imported package, or the types of one that ships none, that `package.json` does not declare
- The starter note "What Nodus can do" shows its whole first list on the canvas in every language; its card was cut off after about half the features (it is now 800 by 1,550 pixels; existing workspaces keep the old size until Reset to starter content)
- Nodus and its sync agent no longer fail to start on an older database that holds an edge of a deleted storyline or an edge to a deleted node; the upgrade clears the storyline reference and leaves out the edge to the missing node (#291)
- A note in a synced vault is saved to its file while it is open in the editor; every save failed with "File is locked by another application" because Nodus refused its own edit lock (#289)
- The node agent in the preview panel writes its result to the node it was asked from; opening another node while it worked wrote the generated text over that node and renamed it (#293)
- A layout run in neighbourhood mode over more than 500 nodes arranges the overlay; it moved and saved the stored positions of those nodes, without an undo entry (#295)
- Resizing one of several selected cards saves the new size of all of them; only the dragged card's size was saved, and the others returned to their old size after a restart (#296)
- PDF and Typst export print a note's `#tags`, e-mail addresses and angle-bracketed words as text and leave out its frontmatter; a note with a tag failed the PDF compile, and note text could run Typst code in the compiler (#297)
- OKF export writes every document inside the chosen folder; a node type containing `..` or a path separator placed a document outside it
- Deleting a note keeps its file in a trash folder of its own (`.nodus-trash/<node id>/`); a second note deleted under the same file name replaced the first one's copy, and undoing the first delete brought back the wrong text
- Reordering a storyline that has a node in the trash is saved; it failed on the trashed node's place, and the storyline showed the new order until the next load. A reorder the backend refuses now restores the stored order and says so
- The fullscreen editor writes only the title or text edited in it; opening a note and closing it again reverted a change the vault, the agent, an MCP client or a sync had made meanwhile
- The agent's `delete_matching` and `delete_edges` delete nothing without a filter; a missing, empty or unparsable filter deleted every node or edge in the workspace. `even` no longer deletes the nodes whose title has no number
- When loading fails, the desktop app shows no nodes and reports the error; it showed two invented sample nodes, whose edits were sent to the database for ids it does not have
- A change to an edge's label, colour, type or direction appears on the canvas at once; it appeared only after a node moved (#294)
- An ontology file in a folder whose name has a space or a `#`, such as one under `Application Support`, imports; it failed with "Invalid base IRI" (#292)
- A `[[link]]` resolves to a note in its own workspace; with same-titled notes in two workspaces it could link to the other workspace's note, an edge no view shows (#290). At startup, a link edge that joins two workspaces is resolved again in its note's own workspace
- Deleting the open workspace stops the watcher on its vault and opens the default workspace; changes in the deleted vault were filed under the default workspace, and its edges stayed on the canvas
- An OKF backfill is applied only to the workspace that was checked; a report from one workspace offered to rewrite the files of the next workspace opened in the editor
- The canvas's edge settings (colour by source card, edge hide threshold, label size, hidden wikilink and storyline edges) follow a workspace switch; they kept the values of the first workspace opened
- The workspace switcher lists the default workspace again, pinned at the top; since the dropdown was replaced only Settings could return to it
- Repair Tag Nodes merges duplicates only in the open workspace; in any other workspace it deleted the duplicates and lost their tagged edges, which were not loaded
- MCP: an unscoped connection looks nodes up in the open workspace only; it could read, change and connect nodes of workspaces its lists did not show
- MCP: a connection scoped to a workspace that is not open lists that workspace's storylines; it listed none
- MCP: adding, removing and reordering storyline nodes is refused on a connection scoped to a workspace that is not open; the chain edges were worked out from the open workspace's edges
- Deleting several nodes at once (agent tools, marker actions) is one undo step, recorded after the delete for the nodes the backend deleted; it was one step per node, recorded before the delete, so a refused batch left steps that restored nodes still on the canvas
- Deleting selected nodes is one undo step, and undo restores their edges in hidden layers too; it was one step per node, and an edge in a hidden layer did not come back
- Deleting or restoring a link, and changing its direction or label, change the canvas only once stored, and a refusal is reported; they changed the canvas whatever the backend answered
- A note whose file was deleted in the vault is deleted as on the canvas: it leaves the canvas once stored, and its tag node goes with it when no other note has the tag; the node vanished before the backend answered, and its tag node stayed
- With vault sync off, a note whose file was deleted loses its file path in the database too; it was cleared in memory only and returned after a restart
- Resetting the default workspace removes only the notes the backend deleted, with their edges, and stops with a notice when a note remains; a refused note vanished and returned beside a new starter set
- A workspace delete the backend refused keeps the workspace and the dialog, and says so; it was removed from the list and reported as deleted
- A node's title, colour, tags, border, pin, workspace and undo restore are stored before the canvas shows them, and a refusal is reported; a refused move or resize puts the node back. All were shown regardless and a refusal only logged
- Turning vault sync on or off takes effect for saves at once; saves read the setting from startup, so turning it off brought a false "Saved to Nodus only" on every save
- An agent tool call is one undo step, its marker actions and registry tools included, and an edit made while it runs keeps a step of its own; editing during an agent run merged the edit into the run's step, and batch and selection tools left one step per node
- The agent's auto_layout can be undone in one step; its moves recorded nothing
- A custom colour is applied once, when the picker closes; dragging inside the picker wrote every selected card and recorded an undo step for each colour passed
- The agent's prompt names at most 20 nodes without edges; a vault of unlinked notes named them all and the run failed on the model's context limit
- Stop takes effect before the next tool call of a reply; the remaining calls of the reply ran after Stop, deletions included
- A model that writes its tool calls as text pauses for plan approval when it asks for it; only its done() was recognised
- A question or answer the agent writes is kept in the conversation, so the user's reply to a question reaches the model with the question
- After a plan is approved, the agent's prompt names the nodes selected when the run started; it named the nodes selected while the approval dialog was open, which the tools did not act on
- smart_connect and smart_move act only on the nodes the model classified, and not at all once stopped; unclassified nodes were chained together, and a stop during classification still moved every node
- The task panel advances through an approved plan; the agent's progress reports on its steps were all refused as invalid
- A new Anthropic configuration uses Claude Opus 5.5, and the models offered when the model list cannot be read are current ones; the default and the list named retired Claude 3 and 3.5 models, which failed on every request
- The context window and token limit set in Settings take effect for every provider; Anthropic and OpenAI ignored the context window, and only Anthropic sent the token limit
- An Ollama generation that fails or is cut off is reported as a failure; its partial text was returned as the answer
- Agent runs on Ollama continue after the first tool call; the tool-call history was sent in a form Ollama refuses
- An OpenAI-compatible chat reply cut off mid-stream fails and is retried; the agent acted on the partial reply
- After Stop, a new agent run starts at once; it waited behind the stopped request until that answered or timed out
- Cards the agent creates in batches go to free spots; create_nodes_batch, generate_sequence and research_topic laid them over existing cards
- The knowledge-base build runs all its phases and passes its findings to the agent in any workspace; in a workspace with 50 notes it stopped after one phase, with 30 it withheld its findings, and an incomplete phase dropped what the earlier ones found
- Entity badges appear on nodes created or loaded after the canvas opened, and storyline actions use the current selection and workspace list; both read copies taken when the canvas was set up
- Edges drawn in a card's colour are visible in every theme; they took the card's faint background tint, and in the cyber theme its dark background colour
- A card shows an edit that keeps the text's length, and re-renders when resized or when the font scale changes; it kept showing the old rendering
- Cards coming into view during a pan or zoom mount a few per frame again; several staging chains ran at once and mounted them in bursts
- After printing or exporting, the canvas no longer keeps re-routing a hidden copy of the printed cards on every change
- Cmd+= and Cmd+- change the text size of the card previews and the printed page too, and no longer shrink text the settings slider set above 1.5
- The zoom buttons keep the centre of the view in place; the graph slid towards a corner with each click
- Orthogonal edges on a canvas wider than 4000 px leave and enter cards straight; most started or ended with a short slanted jog
- An OKF export describes each concept by the first line of its text; notes with a file were all described as "type: Note"
- Ontology import keeps a class's or property's label and description when the file states them before the type, and reads class descriptions from dc:description and dcterms:description too
- An imported ontology's tree has its broadest classes at the top; it was upside down
- The vault watcher reports the notes of a folder moved into, out of or within the vault; they were not reported, so their nodes kept paths that no longer existed
- A paper whose citation lookup failed can be fetched again; it stayed queued and was refused as already in queue
- The node a PDF import is writing into pulses on the canvas, as documented; the canvas never told the import which node that was
- The bibliography import dialog no longer offers "Import attached PDFs" or a force-directed layout, which the import ignored
- A `#` inside a word, a wikilink heading such as `[[Page#Section]]`, a URL fragment or an ontology IRI is no longer read as a tag; tags recorded that way are withdrawn when their workspace loads
- An empty `tags:` property in a synced file's frontmatter no longer turns the next line into a tag
- A PDF imported as a section graph keeps the text before its first heading and the sections of a document whose headings start below the second level; both were dropped
- A long PDF highlight is no longer imported again when its PDF is dropped a second time, and its frontmatter key is quoted so YAML readers parse it
- A Zotero library with more than 25 collections lists all of them; only the first 25 were shown
- Dollar signs and `[[...]]` inside code render as written; they were rendered as math and wikilinks
- Diagrams in a reader opened while the canvas renders a card without diagrams are rendered; they stayed as source text
- Snap to grid and Grid size in Settings > Canvas take effect: dragging, resizing and placing cards snap to the chosen size, and the grid button in the canvas controls is the same setting, kept per workspace. Snapping starts off for every workspace
- Dragging a storyline item while another storyline list was open placed it by the other list's rows, and saved that order
- A storyline item can be dragged to the end of its list, onto the slot after the last row; no drag could make an item last
- In a storyline with comments, the reader's contents highlight, page number and progress bar pointed at the section before the one being read
- The plan approval dialog's summary, step labels and headings appear in German, French, Spanish and Italian; they were English in every locale
- Settings > Zotero shows the Collections and Library sections as soon as a user id and key are entered, and hides them when either is cleared; they changed only after Settings was opened again
- Diagonal edges between close cards leave and enter top and bottom ports straight; where the standoffs crossed, they ran out of the port sideways and their last run tilted (#306)
- The MCP `cleanup_duplicate_edges` tool deleted edges of different link types between the same two notes, such as a wikilink beside a citation; both duplicate tools now use the app's rule for when two edges are the same and keep the oldest of each group.
- Changing a storyline's colour with the MCP `update_storyline` tool left its edges in the old colour; the storyline update now recolours its edges on every path and reports an edge it could not recolour.
- The MCP server hung at startup, and on every tool call, when another program held the Nodus port and never answered the connection; a connection attempt now ends after five seconds.
- The starter notes said Cmd/Ctrl+click connects two notes, which opens the fullscreen editor; that vault import is under File > Import Vault, which does not exist; and that PDF import requires a language model, which only tidies the extracted text. They now say to drag from a handle, point to Import Vault in the toolbar, and describe the model as optional
- The docs named Settings tabs that do not exist (Zotero, Workspaces), a bottom-edge dwell that no longer opens the timelines, and edge gestures that work outside full screen. They now name Settings > Citations, the Edit Workspace dialog, the Timelines toolbar button, and full screen

## [1.8.0] - 2026-12-11

Released three days after 1.7.0, outside the monthly schedule, by the owner's decision; it had no betas or release candidates.

### Added
- Live preview editing in the fullscreen editor, in cards on the canvas, in the storyline reader and in the preview panel: a note is edited where it is read, with Markdown drawn rendered and a line showing its syntax while the cursor is on it. The text is saved exactly as typed. Source mode, the Markdown beside a preview, stays one click away, and Settings > Appearance chooses which one opens (#58)
- Linking while typing: `[[` opens a list of nodes while the typing stays in the note. Up and Down choose, Enter or Tab writes the link, and a title no node has offers Create, which makes the note beside the current one and links it. It works the same in every editor, in live preview and in source mode

### Fixed
- The MCP setup in Settings named an npm package that was never published, so no assistant could connect. The MCP client now ships with the app, and Settings shows the setup for Claude Desktop and Claude Code with the full paths on this machine and a copy button (#56)
- Deleting a drawn edge between two notes whose text links them now shows the wikilink edge it had held back, and undoing the deletion removes it again (#76)

## [1.7.0] - 2026-12-08

Summary of 1.7.0-rc.1 to rc.10 (rc.5, rc.7 and rc.9 were not published); the candidate sections in CHANGELOG.md give the detail and the measurements behind each change.

### Added
- Node history: the fullscreen editor lists the earlier versions of a card and restores one as a single undo step
- Cards can be pinned, so they keep their position through every layout, physics run and drag, and can have a dashed border
- A tag node can be collapsed: the notes carrying the tag are hidden and the tag node stands for them
- Export as PNG and Export as PDF save what Print to PDF prints straight to a file; printing and the exports show the whole graph at the canvas's current level of detail, with its highlighting
- Colour edges by source card, a canvas control remembered per workspace
- Bubble mode also switches on above a number of edges on screen; both thresholds are settings
- Zotero: search, browse and import the library from Settings > Zotero > Library; create, edit, tag, file and trash items there, from MCP clients and from the agent
- MCP and agent `create_node` take `near`, placing the new card beside a given node

### Changed
- Edges in the orthogonal and diagonal styles are routed like a circuit board: on a 12 px lane grid, around the cards they are not attached to, with fewer bends, dips and crossings
- Edge labels move along their edge to a free spot instead of overlapping each other or cards; the hierarchical layout packs ranks tightly and leaves room for labels between them
- Hovering, zooming and dragging are faster on workspaces of a few hundred cards
- There is no comment node type; former comment nodes become notes with a dashed border
- A card created by MCP or the agent without coordinates takes the first free spot near where it would have gone
- The update notice links to the new release's download page instead of offering to install it. Versions go through betas, then release candidates, then the full release; pre-releases are offered only to someone running one
- Dependencies are on their latest versions, among them Tauri 2.13, vite 8, vitest 5, typst 0.15, sqlx 0.9, reqwest 0.13 and notify 9

### Fixed
- Print to PDF prints the canvas as drawn, fitted to one sheet of the chosen paper
- Which edge layers are shown is remembered per workspace across restarts, and bubble mode leaves out the edge kinds hidden in Settings
- MCP: a tool call waits for the handshake, names why it cannot reach Nodus, and a refused client no longer asks again on every call; edges an MCP client changes appear at once
- Neighbourhood mode remembers its layout; the card preview no longer covers the agent toggle; the workspace menu opens above the preview panel
- macOS: no lag on the first scroll or hover after returning from another app

### Security
- API keys are kept in the system credential store instead of the webview's storage
- The webview has no file-system, dialog, updater or process permissions; vault folders must be chosen in Nodus's own dialog, and node files must lie inside a vault
- An MCP client must prove it can read the user's own `~/.nodus/mcp-server.json` before the approval prompt is shown, and the MCP server sends its token only to a Nodus that proves it holds the same secret
- The note agent fetches only URLs found in the note, its neighbours or its own search results; rendered notes keep only text-formatting styles
- Release builds have no web inspector; the release workflow pins its actions and gives credentials only to the steps that use them
- rustls, DOMPurify, vue-i18n, cross-spawn and ip-address are updated past published advisories


## [1.7.0-rc.10] - 2026-12-08

### Fixed
- The test of a failed DNS lookup no longer waits on the machine's resolver, which timed out on the rc.9 release run; rc.9 was not published
- Bubble mode, and the page printed from it, left out the edge kinds hidden in Settings ("Hide wikilink edges", "Hide storyline edges"); it drew them anyway
- Edges cross one another less: the router takes a detour of a few lanes rather than cut across another edge, which it did wherever that saved a step. On a 26-card workspace, crossings among the labelled edges fell from 32 to 21
- An edge between two rows of cards no longer dips toward the target, climbs back and dips again when nothing is in the way: before searching, an edge whose ends face the same way tries the route out, across and in again on free lanes
- Edge labels no longer lie on top of one another or behind cards: each label moves along its own edge to a free spot, placed again as the zoom changes the label size. A hierarchical layout leaves room for the labels of the edges crossing a gap between ranks, measured at the size labels are drawn at the lowest zoom that shows them; gaps without labelled edges stay at 60 px
- The card preview and the hover tooltip open to the right of the agent toggle while the agent panel is folded. They opened over it, so the panel could not be unfolded while a card was previewed
- In bubble mode the status bar counts the edges drawn and reports none hidden. It counted the card-mode edges, which the hover threshold hides, and read "0/2053 edges, 2053 edges hidden" while every edge was drawn
- Print to PDF and Export in the canvas controls take the whole graph, whatever is selected, and show it highlighted as the canvas shows it: the selected cards outlined, their edges lit and the rest dimmed, in bubble mode too. With a card selected, only that card was printed or exported, without its highlighting. A card's context menu still acts on that card or its selection
- Print to PDF prints every card on one sheet of the chosen paper. The page's size was written on the element and outranked the fit-to-paper rule, so the graph was not scaled and was cut off after the first sheet. The printed cards also no longer play the canvas's fade-in, which starts transparent
- Which edge layers are shown (manual, storyline, wikilink, tag) is remembered for each workspace and holds across a restart. The manual, storyline and wikilink toggles reset on every launch and applied to all workspaces; the tag layer was saved globally, and only from the Settings checkbox
- A printed canvas fits on the paper the print dialog uses: the page is one vector drawing that scales to the paper, keeping its proportions. Where the dialog ignored the page size, everything beyond the first sheet was cut off
- Print to PDF prints the canvas as it is drawn: the cards with the content they show, including math and diagrams, and the edges routed as on the canvas, through the system print dialog ("Save as PDF"). It printed its own Typst picture, with content as plain serif text and every edge a straight line

### Added
- A card can have a dashed border: select cards and use the dashed-border button in the colour bar. The style is stored with the card, shown when printed and exported, and available to the agent's and MCP's `create_node` as `border_style`
- Print to PDF and the exports show the level of detail the canvas shows at its current zoom: full cards when zoomed in, title-only cards when zoomed out, circles in bubble mode, with the edge labels the canvas shows at that zoom and lines at their 100 % zoom width
- Export as PNG and Export as PDF, in the canvas controls and the context menu of a card, save what Print to PDF prints straight to a file, without the print dialog: a PNG with two pixels per canvas unit (up to 8192 on the longer side), or a vector PDF. macOS only for now
- A tag node can be collapsed from its context menu: the notes carrying the tag are no longer drawn, and the tag node stands for them, showing how many it holds, with one edge to each card linked to them, labelled with how many edges it stands for. Expand brings every note back where it was; selecting a hidden note expands its tag. Only the drawing changes: search, the agent, MCP and exports see every note, and the collapsed tags are remembered per workspace
- MCP `create_node` takes `near`, the id of a node, and the agent's `create_node` takes `near` as a node's title: the new card is placed beside that node

### Changed
- There is no comment node type. A storyline comment is a normal note recognised by its comment header. Nodes of the former type become notes with a dashed border, so they look as before, and now show their titles; agents and MCP can no longer create the type
- Dependencies are on their latest versions: pinia 4, marked 18, vite 8, vitest 5, eslint 10, jsdom 31, Tauri 2.13 with its plugins (gtk 0.19, webkit2gtk 3), and the MCP client's SDK, ws and Node types. TypeScript is 6.0, the newest that vue-tsc and typescript-eslint accept; TypeScript 7 has no JavaScript API for them. ESLint 10's new rules found 8 re-thrown errors that dropped their cause and 12 assignments never read, all fixed
- The Rust crates are on their latest versions: typst 0.15 for math and Typst export, sqlx 0.9, reqwest 0.13, notify 9, tokio-tungstenite 0.30, lopdf 0.47, sha2 0.11, thiserror 2 and html-escape 0.3. oxiri stays at 0.2, the version rio's RDF parsers take
- A card created by MCP or the agent without coordinates takes the first free spot near where it would have gone and never lands on another card. MCP put every such card at (100, 100), one on top of the other
- Dependencies are updated to their newest versions within the current major and minor ranges: npm packages including vue 3.5.47 and mermaid 12.4.1, and the Rust crates including tauri 2.12.7. Tauri stays on 2.12, because 2.13 needs newer plugin crates and is a separate upgrade

## [1.7.0-rc.8] - 2026-12-05

### Fixed
- An MCP tool call waits up to 5 seconds for the connection handshake before judging the connection. It judged as soon as the socket opened, so a trusted client was told to approve a prompt Nodus never showed
- An MCP tool call that cannot reach Nodus names which of six states applies. A refusal quotes Nodus's reason and says that restarting the client asks again, instead of advising to forget the client in Settings, which fit no refusal. A server that cannot prove it is Nodus is reported as possibly an older Nodus, where it read as a dropped connection
- A refused MCP client no longer reconnects when a tool is called, so a declined approval prompt is not shown again on every call, and a call made while the connection waits for approval no longer opens a second connection with a second prompt
- Release candidates publish `SHA256SUMS.txt` too. The checksums job was skipped on every release candidate because the R2 credential check before it is skipped for candidates; rc.6 has no checksum file

### Security
- vue-i18n and its @intlify packages are updated to 11.4.25, since two advisories against 11.1.10-11.4.21 (GHSA-786j-gfwp-vhm5, GHSA-9qc3-h48f-7h96) failed the release audit gate and rc.7 was not published

## [1.7.0-rc.6] - 2026-12-04

### Changed
- The update notice opens the new release's download page instead of offering to install it. Nodus asks GitHub's list of this repository's releases for a version above the installed one, and offers release candidates only to someone running a release candidate. The built-in updater it replaces had no signing key configured, so it could never install an update
- Releases no longer hand an update-signing key to the build or publish an update manifest, since the app has no updater to use either

### Security
- A note renders empty when the HTML sanitiser returns no result, instead of failing; DOMPurify 3.5 may return none
- DOMPurify is updated to 3.5.1, past two advisories in its `SAFE_FOR_TEMPLATES` option (high and moderate). Nodus does not set that option, but the release gate fails on any advisory against a run-time package
- An MCP client must prove it can read `~/.nodus/mcp-server.json`, readable only by the user's account, before Nodus shows the approval prompt, so a process of another account on the same machine can no longer ask for access. Settings > Integrations lists each trusted client with when it was approved and last connected, and can forget one without the others
- API keys - those of the LLM providers, the web search service and Zotero - are kept in the system's credential store (macOS Keychain, Windows Credential Manager, Secret Service on Linux) instead of the webview's `localStorage`, a plain file that backups and synchronised home folders carried with them. Keys saved by an earlier version are moved at the first start and removed from `localStorage` once the store holds them. Where no credential store can be reached, Settings says so and a key entered is kept only until Nodus closes
- A vault folder is accepted only when it was chosen in Nodus's own folder dialog or is already a vault of a workspace; the file-system root and the home folder are refused. The webview could name any folder for watching, importing or syncing
- A node's file must lie inside a vault of its workspace when the node is created. Deleting a node whose stored file lies outside every vault leaves that file untouched instead of moving it to the trash
- The webview has no file-system, dialog, updater or process permissions any more; the file-system, updater and process plugins are removed, and folders are chosen through a dialog the backend opens
- The MCP server sends its trust token only to a Nodus that proves it holds the secret in `~/.nodus/mcp-server.json`, a file readable only by its owner, and takes the port from the same file; another program listening on the port no longer receives the token. A trust token unused for 90 days expires
- The note agent fetches only URLs that appear in the note, its connected notes or its own search results, so text in a note cannot have it send content to an address of the text's choosing
- Inline styles in a rendered note keep only text formatting (colour, background colour, font weight, style and size, text decoration, alignment); a note can no longer lay an element over the app's interface
- Release builds do not include the web inspector; `make build-inspect` builds one that does, for measurement
- The development container publishes its ports on 127.0.0.1 only; they were reachable from the network
- The release workflow installs rclone from Ubuntu's package archive instead of running a downloaded install script, pins third-party actions to commit SHAs and the documentation generator to an exact version, and gives credentials only to the steps that use them. Each release publishes `SHA256SUMS.txt` beside its installers
- Dependabot updates merge without review only when they raise a development dependency by a patch version
- The MCP server's dependencies are updated past two advisories: `cross-spawn` 7.1.2 (command injection on Windows when spawning batch files, critical) and `ip-address` (quadratic-time parsing of a long IPv6 zone identifier, moderate). Releases now fail on any advisory against an npm package the app or the MCP server uses at run time

## [1.7.0-rc.4] - 2026-12-02

### Added
- Settings > Zotero > Library searches the library, a collection or the trash, and imports chosen items as citation nodes; items already in the workspace are marked
- MCP clients and the in-app agent can read the Zotero library and import from it: `zotero_list_collections`, `zotero_search_items`, `zotero_get_item`, `import_zotero_items`
- Zotero items can be created directly: `zotero_create_item` for MCP clients and the in-app agent, and "New item" in Settings > Zotero > Library. Any Zotero item type works, so a dataset or software release can be recorded as such; a DOI already in the library is refused and the existing item named
- The Zotero library can be managed from Settings > Zotero > Library and by MCP clients and the in-app agent (execute mode): edit an item's fields and creators, add notes, add and remove tags, file items in collections and take them out, move items to the trash and restore them, and create, rename, move and delete collections. Every change is sent with the version it was read at, so a change made in Zotero meanwhile is reported as a conflict instead of overwritten, and every change shows a toast. Nothing is deleted permanently

### Changed
- Warning toasts from the app, such as a stopped "Add to Zotero", use the warning style; they were shown as information
- Importing from Zotero skips items that already have a node in the workspace; importing the same items twice created every node twice
- "Add to Zotero" creates each item with the node's item type (frontmatter `type`, e.g. `dataset`) instead of always a journal article, sends only the fields that type has, and writes the new item's key to the node as `zotero_key`; a node whose `zotero_key` is already in the library counts as a duplicate
- The radial layout with no node, or several, selected shows a hint asking for one node to centre on; it did nothing without a word

### Fixed
- The workspace menu opens above the node preview panel; it opened beneath it where the two overlapped
- Linking two nodes that were already linked by the same link type, but whose link was not drawn, failed with "Could not create the link" and a database constraint error; the stored link is now returned and shown

## [1.7.0-rc.3] - 2026-11-27

### Fixed
- Edges an MCP client creates or deletes while scoped to the open workspace appear on the canvas at once; a reload was needed to see them

### Security
- rustls is updated to 0.23.46, past three TLS advisories: secrets exposed by debug formatting of a session, key-exchange poisoning by an unauthenticated ServerHello, and an unbounded allocation in Brotli certificate decompression

## [1.7.0-rc.2] - 2026-11-21

### Fixed
- The Linux build of a release candidate failed: the RPM bundler rejects a `-` in the version. A release candidate is bundled for Linux as AppImage and deb; full releases also ship an RPM. 1.7.0-rc.1 has no Linux downloads; this candidate carries the same changes with them

## [1.7.0-rc.1] - 2026-11-21

### Added
- Node history: the fullscreen editor's History button lists the earlier versions of a card, shows each one rendered, and restores the chosen one as a single undo step. A version is kept by every write that replaces a card's title or content, from the editor, the agent, MCP clients or the vault file alike; writes within ten minutes of the last kept version extend it, a change from another source is kept at once, and a hundred versions per card are kept
- Cards can be pinned from the context menu: a pinned card keeps its position through every layout, physics and drag until it is unpinned, and shows a small pin
- A canvas control colours every edge by the card it leaves, with twelve palette colours for uncoloured cards and a card's own colour where it has one, so a bundle of traces can be followed to where it goes; remembered per workspace
- Bubble mode also switches on above a number of edges on screen, not only above a number of visible nodes, and both counts are settings under Settings > Appearance (500 nodes and 1500 edges by default). The node threshold existed but had no control; a graph of 200 cards and 560 edges could now be bubbled by lowering the edge threshold

### Changed
- Hovering a card and zooming are fast again on a workspace of a few hundred cards. A hover used to re-trim every edge path under its arrowhead with a regular expression that scanned the whole path, re-render every mounted card, and repaint the whole edge layer twice; zooming restyled every card and rewrote every edge on every frame for two widths that are meant to stay constant on screen. Edge paths are trimmed once per routing, a card's props stay the same objects until the card changes, the lit edges are drawn in a layer of their own above the plain ones, and card borders and edge strokes follow the zoom in steps of 1.5x, settled when a gesture ends. Measured on 216 cards and 973 edges: a hover went from about 550 ms to 60 to 140 ms, of which 20 ms is script; a zoom-out from 58% to 2% that took 12 s of frames takes under 2 s, the switch to dense mode went from 7 s to 0.2 s, and a frame in dense mode from 50 ms to 15 ms
- The hierarchical layout packs the cards in each rank to 24 px, centred over the cards they connect to, instead of leaving dagre's room for edges the canvas never draws; the 40-card test graph is 1800 px wide instead of 4600
- The orthogonal and diagonal edge styles are routed like a circuit board: traces run on a 12 px lane grid, keep out of every card they are not attached to, leave and enter cards straight on, and bend only where they must. Measured on 40 cards in a grid layout with 90 edges, 62 edges used to run through other cards and 557 segment pairs lay on top of each other; now none run through a card and the overlaps that remain are confined to gutters too narrow for their traffic. Orthogonal is the default style for workspaces that have not chosen one
- While a card is dragged only its own edges are re-routed; the others keep their paths, so the drag stays smooth on dense graphs
- The grid, horizontal and vertical layouts leave 96 px between cards instead of 24 px: room for seven routing lanes, so edges between neighbouring cards run side by side instead of on top of each other

### Fixed
- Neighbourhood mode remembers the layout chosen in it, per workspace, and uses it the next time the mode is entered or the focus moves; it was always radial again. Choosing a layout there also keeps the subgraph in view: grid, force and hierarchical runs could place it off screen
- Colour edges by source made hovering and zooming lag on a few hundred cards: every edge looked up its source card with a linear scan of all cards on every frame. Each card's colour is now resolved once per change of the cards
- macOS: coming back to Nodus after a while in another app no longer starts with a second or two of lag on the first scroll or hover. WebKit treated the covered window as hidden and let the web process nap; the window now counts as visible while covered, the web process is kept out of App Nap, and so is the app itself

## [1.6.0] - 2026-10-22

Summary of 1.6.0-rc.1 to rc.15; the candidate sections in CHANGELOG.md give the detail and the measurements behind each change.

### Added
- Smart layout arranges a workspace as a tree built from each note's kind and its connections, so related notes land in one region without drawing edges first. The log states how a run ended, and one Undo restores every position
- Physics mode (`P`) keeps a force simulation running in bubble mode, in a Web Worker on up to 2000 visible nodes; positions are stored once, when the simulation rests or the mode ends
- Print to PDF of the selected nodes, or of the whole workspace, as one vector page
- The workspace list is searchable, shows each workspace's node count, and sorts by last use, name or creation date
- A `#tag` in a note always creates its tag node and edge; loading a workspace scans every body for tags. A tag gets a node of its own once at least two notes share it
- Settings > Canvas > Repair Tag Nodes merges duplicate tag nodes and removes tag nodes no note uses
- Settings > AI has a test message that runs through the same queue, provider and retries as agent work and reports timing and failures
- The agent has a `read_node` tool; MCP clients and the agent have `add_to_zotero`
- An optional performance readout reports frame timing while panning or zooming

### Changed
- Renaming a note renames its vault file and rewrites the wikilinks that point to it
- Neighbourhood mode arranges its subgraph with the canvas layout algorithms, and the layout controls act on the subgraph while it is open
- Frames are removed. Each frame's title becomes a tag on its members, and the MCP frame tools are replaced by tagging
- The hover tooltip appears whenever cards are collapsed, following the semantic zoom threshold
- A collapsed card chooses the largest type size at which its title fits instead of a fixed size
- Agent chat requests stream, transient provider failures are retried after about 5, 15 and 45 seconds, and a failure states how many attempts were made
- The agent answers a question about the notes directly, without a plan or web research
- Ontology classes are linked across separately imported files
- Rendering: card content is capped by card size, cards mount a few per frame during a gesture, edge glow is dropped while the view moves, and edges are drawn as straight lines during layout animations
- Zotero and Wikipedia requests go through the backend, so they work in the installed application

### Fixed
- Data safety, from a review of the whole codebase: an external file change is never written over the note open in the editor; a save that reaches the database but not the vault file is reported; a create or delete the backend refused leaves the canvas unchanged; a node whose record cannot be read is not deleted
- Tags: one tag node per tag under concurrent creation; tag nodes are deleted with the last note using them; text inside code is not read for tags; tags connect only within the open workspace
- MCP: the server starts when built from source; connections scoped to a workspace create their content there; a colour reset no longer leaves a card transparent
- Building the citation graph can be stopped
- Context menus open where they fit; a long workspace name no longer pushes the toolbar off screen; the view zooms out far enough to reach the collapsed overview


## [1.6.0-rc.15] - 2026-10-21

### Added
- Smart layout arranges the notes of a workspace as a tree built from each note's kind and its connections, so related notes land in one region without edges having to be drawn first. A run uses a few model calls rather than one per 15 notes, and the log states how the run ended
- The workspace list can be sorted by last use, by name or by creation date, from a menu next to the filter field. The choice is remembered, and last use covers every workspace that has been opened from the list, not only the latest eight

### Changed
- Renaming a note rewrites the wikilinks that point to it, so the notes linking to it keep working
- The hover tooltip appears whenever cards are collapsed to their titles, following the semantic zoom threshold. It had used a fixed limit of 50% zoom, so with a higher threshold collapsed cards showed no hover information

## [1.6.0-rc.14] - 2026-10-12

### Added
- Print to PDF: the selected nodes, or every node of the workspace when nothing is selected, as one vector page sized to the printed nodes. Each node is drawn as a card at its stored position with its title and the content that fits; only edges between printed nodes are drawn
- A test message in Settings > AI: an editable prompt sent through the same queue, provider, streaming and retries as agent work. The panel shows the reply as it streams, then the time to the first byte, the total time, the length and the attempt count, or the failure text the agent would have shown, so a provider that passes the status check but cannot finish an answer is found there and not in a run
- The agent has a `read_node` tool that returns one note's full content by title, in every mode. Asked what a note was about, the agent had found it by search and then had no way to read it except reading the whole graph in one request, which the provider's gateway timed out on
- The `add_to_zotero` tool, for MCP clients and the in-app agent, adds the named nodes to the Zotero library through the same function as the context-menu action, with the same rules

### Changed
- The agent's chat requests stream, as generation already did. Buffered, the answer after a long read looked like a stalled connection to the gateway in front of the model and was cut; streamed tool calls arrive as fragments and are joined into whole calls
- A transient provider failure is retried after about 5, 15 and 45 seconds instead of 1 and 2, since a backend that stalls does so for longer than a second. Each retry is written to the run's transcript and log, stopping the run interrupts the wait, and a connection the gateway drops mid-body is retried like a timeout
- A request failure that ends a run states how many attempts were made and how long they took, so a stall of a minute per attempt no longer reads like a refusal that came at once
- The agent's search of the notes shows a preview of each hit's content next to its title, and a plural search term also finds its singular, so "FIPs" finds a note titled "FIP". The agent is instructed to search and then read the hits, and to read the whole graph only for a question about the graph as a whole
- "Enable Streaming" is gone from the AI settings. It saved a value that no provider read
- Papers brought in by Fetch Citations and Fetch References are stored as citation nodes, and Add to Zotero takes citation nodes and stubs only: a note that mentions a DOI is a note, not a reference. The menu offers the action when the selection holds at least one such node
- PDFs are compiled by the backend Typst compiler with its bundled fonts, the one that renders math, before the save dialog opens. The compiler in the web view could not be loaded and fetched its fonts from a network the application's content security policy does not allow
- An arrowhead ends the line: the visible line stops inside the base of the head. Zoomed out, the line was wider than the head's tip and showed through it
- The Zotero settings no longer say the connection synchronises both ways. Importing and adding to Zotero are single actions; the hint and the documentation now say so, and the documentation describes the Web API connection in place of the removed local detection
- Double-clicking a section's text in the storyline reader edits it, as double-clicking its title does. A double-click on a link inside the text keeps its own meaning

### Fixed
- Deleting a note no longer fails when the tag node it emptied cannot be deleted; the note is deleted and the tag node is left for the repair action
- A right-click on a bubble opens the context menu, as a right-click on a card does. The viewport closed the menu in the same event that opened it
- Edges to off-screen anchors in physics mode keep their length instead of reeling their neighbours in across the canvas
- Physics mode no longer pushes the whole graph one way on every reheat: the forces between simulated nodes rearrange them and never carry the graph off as a whole
- The hover tooltip no longer turns every line break of a rendered note into an empty line; its spacing comes from the block margins alone
- Physics mode takes in nodes and edges added or removed while it runs, for example by an MCP client: the simulation keeps what it reached, is rebuilt on the graph as it now is and reheats. Creating or deleting a node used to end the mode and discard the simulated positions
- In bubble mode a node no longer stays hovered, with its edges thick and highlighted, after the pointer is released over the preview panel. The release did not reach the canvas, which went on treating the node as held and ignored the pointer
- The colour bar is centred in the free part of the canvas and wraps there. It was centred on the whole canvas, so with the reader open it ran under the reader, and it lay over the minimap
- Tags in the node preview panel are drawn as chips. Their class names had no styles, so each tag appeared at body size with its remove button on a line of its own
- Selecting a node in neighbourhood mode opens its preview panel when its card is collapsed or drawn as a bubble. The mode had been excluded from the rule that opens the preview, so a click showed nothing of the node

## [1.6.0-rc.13] - 2026-10-02

### Fixed
- The MCP server starts when built from source. Its tool index imported the tool groups without the `.js` extension, which `tsc` accepts and Node does not resolve, so a freshly built server stopped at startup and no MCP client could connect
- Building the citation graph can be stopped. The panel had no stop control and the cancel function set a flag the build never read, so a build over 130 papers ran its 20 minutes of Semantic Scholar requests to the end. Stop ends the build before the next paper and keeps what was created; the progress line shows the position (`12 of 130`)

## [1.6.0-rc.12] - 2026-10-02

### Fixed
- A tag gets one tag node when several callers ask for it at once. Loading a workspace and the body scan that follows it each start a pass that connects tags; both found no node for a tag new to the workspace and both created one, leaving two nodes with the same title. A creation in progress is now shared. Settings > Canvas > Repair Tag Nodes merges the duplicates already stored
- The agent is instructed to answer a question about the notes directly: read what the answer needs, then reply, with no plan, approval or web research. Every mode described building, and the default mode prescribed research and a plan for any request, so a plain question took nine tool calls
- A card is no longer see-through when its colour was reset over MCP. The colour tools were sent the word `null` and stored it as the colour, which left the card without a background, so the edges behind it showed. Resetting now stores an empty colour, a value that is not a colour is refused, and the nodes already holding one are reset on load
- A tag node is deleted with the last notes that used it. Deleting a note left its tag node behind as an unconnected node. Settings > Canvas > Repair Tag Nodes deletes the ones already left behind in the open workspace
- The Zotero connection works in the installed application. Its requests, and the Wikipedia requests of the agent research tool, were made by the web view to hosts its content security policy does not list, so they worked in a development build and were refused once packaged. They now go through the backend
- Text inside a fenced code block or an inline code span is not read for tags. The colour codes of a Mermaid diagram (`fill:#f3e5f5`) became tags, tag nodes and edges between every note with a diagram. Loading or switching to a workspace withdraws the recorded tags its notes hold only inside code, with their edges and the tag nodes they leave empty
- Clearing the agent log is drawn with a bin. The standalone log panel drew the same cross for clearing and for closing, side by side, so its header read as two close buttons
- The agent prompt field is emptied when the prompt is sent. It was emptied only when the run ended, so during the run it showed the text already standing in the transcript. A run that fails with an error puts the text back

## [1.6.0-rc.11] - 2026-10-02

### Fixed
- Renaming a node renames its vault file. The file kept the old title as its name, so a vault read in Obsidian showed the spelling a node had when it was imported, and Nodus itself went on writing into the stale file. The rename reuses the file naming of files Nodus creates, keeps the file's content and frontmatter, leaves the name alone when another file already has it, and is hidden from the watcher so that the frontend does not take it for a deleted note and a new one. With sync off nothing on disk changes.

## [1.6.0-rc.10] - 2026-10-01

### Added
- Physics mode (`P`, or the atom button in the canvas controls) keeps a force simulation running in bubble mode: connected nodes pull together, the others make room, and a dragged bubble pulls its connections along. It runs in a Web Worker on up to 2000 visible nodes, one step per painted frame, and the bubble canvas paints circles and straight edges from the worker's position array, so nothing is written to the store or routed while nodes move. Positions are stored once, when the simulation rests, when the mode is switched off or when bubble mode is left; one Undo restores them. A layout command, Undo or a change from another window ends the mode without storing its copy of the positions
- The status bar says when a threshold hides edges, with the count and which threshold, so edges never disappear without explanation

### Changed
- Ontology classes are linked across separately imported files. A relation to a class that an earlier import created is resolved against the workspace by its URI, and one to a class not yet imported is kept and resolved when that file arrives; re-importing a file adds nothing twice
- Edges are drawn as direct lines while a layout animation moves the nodes, and routed in their style once when it ends
- Each layout animation frame moves its nodes in one batch. Written one node at a time, a frame with 333 moving cards in a 1000-node workspace cost 10.9 ms in store writes alone; as one batch it costs 0.8 ms
- Edge routing keys its lane and spatial-index cells by number instead of by string, about twice as fast (84 ms to 36 ms for 300 nodes and 500 edges in the orthogonal style); routes are unchanged
- The grid layout indexes the cards it has placed, so a 500-node layout takes about 1 s instead of 10; positions are unchanged
- External file changes reload edges once per burst instead of once per file
- The search box is centred in the window
- The full-window reader uses the whole window, and its link cards are built from the rendered links and scroll with the text

### Removed
- Frames. Their stored membership drifted from what the canvas showed when a frame was resized. Each frame's title becomes a tag on its members, and the MCP frame tools are replaced by tagging

### Fixed
- Physics mode no longer freezes the app: per-frame store writes and edge routing are gone from its frame loop (see Added)
- A bubble held during physics mode stays hovered until it is released. The pointer ran ahead of the simulated circle, so hover flickered, which switched the dimming of every other edge, toggled the tooltip and, above the edge hover threshold, showed and hid the edges themselves
- A node without edges stays visible in bubble mode when zoomed out: circles are drawn at least 4 px in radius on screen and pressable at 9 px
- A click outside the plan dialog no longer closes it and strands the pending plan
- Reader links stay inline, so linked notes no longer break a sentence

## [1.6.0-rc.9] - 2026-09-17

### Fixed
- A collapsed card chooses the largest type size at which its whole title fits, rather than holding a fixed size and clamping away whatever overflows. At 28px bold a default card held about twenty characters across two lines, so an ordinary title was truncated as a matter of course and the ellipsis was the normal case instead of the exception. The line budget also subtracts the border the card actually draws, which is written from the zoom and is wider than the stylesheet's at every scale where cards are collapsed
- The view zooms out far enough to reach the title-only overview. The floor was the fit scale capped at half scale, which is also the threshold at which cards collapse, so in any workspace whose content already fitted the window zoom-out stopped exactly where the collapsed view begins and that view could not be reached at all
- Every layout arranges the neighbourhood overlay, not only the radial one. The grouping pass set aside any node carrying a frame id whether or not its frame was shown; the overlay draws no frames, so a framed neighbour was dropped from the run and a subgraph of entirely framed nodes was arranged not at all. A node whose frame has since been deleted is laid out again rather than excluded for ever by a dangling id
- The timeline axis is drawn across the width its plot column actually has. A fixed plot width met the panel edge in a narrow window, scrolling with the last tick against the border, and left dead space in a wide one
- A card preview stays inside the cap it was given. The search window ran 200 characters past the cap while the break search never looked beyond the cap itself, so those characters could never supply a break and were returned whenever none was found: 524 characters into a default card sized for 324
- A gateway timeout is retried instead of ending the run. It was missing from the list of transient failures, so the most ordinary way a long agent run fails, a proxy giving up on a slow generation, stopped at the first refusal. A status that carries no body now says what the status means rather than showing an empty object as though it were the provider's own words
- The row of colours in use offers only what the presets do not. It listed every colour in use, so a node coloured from the bar appeared directly above the identical preset, repeating the same choice twice and crowding out the custom colours the row exists for
- A colour written by an agent or by the ontology importer is recognised as the colour it was meant to be. The agent tools kept eight saturated values of their own and the importer wrote a ninth onto every class node it created; none appeared in any canvas palette, so each was layered opaque over the surface and the card became a solid slab that ignored the theme. Grey is recognised for the same reason without being offered for a node

## [1.6.0-rc.8] - 2026-09-15

### Fixed
- Tagged notes are connected within the workspace that is open. The pass walked every node in the database while its guard against making a connection twice could only see the edges the application had loaded, which are one workspace's. A note in any other workspace therefore looked unconnected, so the pass asked for a link that already existed and the database refused it, once per note, on every load. A vault of several workspaces opened onto a wall of failures reporting links it could not create, for links that were all present already. Whether a tag is shared widely enough to earn a node of its own is now counted within the workspace too
- A tool call a model writes into its reply in its own syntax is carried out. Models that cannot emit native calls write them into the message and do not agree on how; one writes `call:name(key:value)` with its own string delimiters, which every pattern missed, so seven node creations and eight edges arrived in the chat as raw markup instead of running. Such a call now takes the same path as any other, with the mode's allow list, the log line and the transcript record that path applies
- A reply carrying tool call markers that cannot be read is never shown as the agent's answer. The model is told once what to send instead, and a second unusable reply ends the run rather than pasting markup into the conversation

## [1.6.0-rc.7] - 2026-09-14

A codebase review ran over the whole project and its findings were worked through in phases. This candidate carries the first four: data safety, vault sync and file locking, the agent and its tools, and MCP workspace scoping. Every fix landed with a test that failed against the unfixed code, and several rules gained a gate so they cannot erode again.

### Fixed
- Canvas edits are saved through the node editor, so a node's frontmatter survives an edit made on the card and the file watcher resumes afterwards
- A node whose database record cannot be read is not deleted, so its file never outlives its row. A create or delete the backend refused no longer changes anything on the canvas, and says so
- Deleting a merged wikilink edge removes the link from both notes in one undo step. It previously rewrote the source only, so the next sync saw the surviving link and recreated the edge
- A storyline node is removed in one transaction, renumbering through negatives, so a reordered storyline cannot collide with its own ordering constraint. Chain edges are rewired only after the backend has removed the node
- Tag nodes are looked up and created in the workspace of the note being tagged, so a tag can no longer link notes across workspaces where no view shows the link
- A vault is walked by one rule everywhere: paths relative to the vault, links never followed, one exclusion list. A folder that merely shares the vault's name is outside it
- An import keeps a node created from a file even when its wikilink sync fails, skips the files it cannot read and names them, and deduplicates its edges by the same rule the store uses
- A node is recorded as wikilink-synced only once its sync has succeeded, and a node is linked to its file using the content that file holds, read once
- Editing a node on the canvas takes its file lock, through the same composable the reader uses, and a session that already holds a lock can take it again
- A wikilink followed on the canvas resolves through the same resolver that renders the link, so the two cannot disagree
- Outbound URLs are checked against the address the request actually connects to, including IPv4-mapped literals and every redirect in a chain
- An agent run acts on the nodes selected when it was asked, on every surface its tools read from. A superseded run stops working rather than only falling silent: it makes no further request and no further change to the note
- A tool call a model writes into its reply text goes through the same path as a native one, so it is checked against the mode's allow-list, logged, and recorded in the transcript
- A failed provider request reports what the provider said. A malformed chunk from a running server is no longer reported as a failure to reach it, and availability is decided by one shared probe for every provider
- A streamed response is read whatever its line endings, and the last event is kept when a server closes without a trailing blank line
- A run resumed after approval is told the plan it is executing, under the mode that may act. It previously replayed a prompt saying it had no tools to change the graph
- A connection scoped to a workspace creates its frames and storylines there, rather than in whichever workspace happens to be open, and lists that workspace's storylines
- The graph structure an MCP client receives is keyed by node id, so two nodes sharing a title no longer collapse into one entry
- Resolving an overlap between frames carries each frame's nodes with it, instead of leaving them outside the frame that owns them
- Stopping the MCP server reports success once it has stopped, so an immediate restart is not refused as already running
- A refused MCP connection is recognised from what the refusal carries rather than its wording, and every later call says the user refused instead of reporting that approval is pending
- Every neighbour a radial ring may move is placed, and spread evenly. In the neighbourhood view, which draws no frames, a neighbour belonging to a frame is laid out with the rest instead of staying at its canvas position

### Changed
- A card no longer repeats a node's tags as chips. A tag is written as a hashtag in the body, which the card renders, and a tag shared by more than one note is drawn as a tag node besides. The chip row now shows only the date and status, which are frontmatter and appear nowhere else
- A colour criterion is judged by what it means, asked of the model, rather than by testing its wording for quotation marks, a leading capital or the words "of" and "and"
- The request sent to the agent is what the user wrote. The enhancer that classified it by pattern and appended two lines the system prompt already carried is gone
- A knowledge base built in phases reports what every phase found. Its capped result takes from each phase in turn rather than from one end
- Hierarchical layouts are laid out tightly, sizing cards as they render instead of leaving the wide gaps that spread the graph
- Three MCP tools the request router already accepted are now offered to clients, and the tool declarations are split into one module per group
- Dependencies: vitest and @vitest/mocker to 4.1.11

## [1.6.0-rc.6] - 2026-09-10

### Fixed
- Double-clicking a neighbour in neighbourhood mode moves the focus to it, on its title as well as its body. The header's rename handler stopped the event before the card saw it, so a double-click on a neighbour's title opened the rename input with the title selected instead of navigating, and a collapsed card, which is nothing but its header, swallowed the double-click entirely. Renaming by double-click stays available on the focus node and outside the mode
- Neighbourhood rings are seated clear of the cards they hold. The first ring's radius, the distance between rings and the seating along a ring are derived from the card sizes instead of constants sized for the default 200x120 card, which had put all seventeen neighbours of a hub inside the hub's own card
- The grid, force and hierarchical controls arrange the whole neighbourhood subgraph while the mode is open. They read the selection that entered the mode as "lay out only these" and arranged the focus node alone
- The minimap draws the graph the canvas is drawing. In neighbourhood mode that is the subgraph at its overlay positions; showing the whole workspace marked a graph that was not on the canvas and placed the viewport rectangle among coordinates nothing was drawn at
- An external file change is never written over the node open in the editor. The watcher pushed the file into the store and the database unconditionally, so a stale file replaced newer text while the user was typing. The node keeps its old checksum, and the next save settles the difference
- A save that reaches the database but not the vault file raises a notification naming the node. A node whose file was missing, moved or outside its vault kept taking edits that went nowhere near disk, and a failed write was caught into a log line; fifteen nodes in one workspace reached that state before it was noticed
- The checksum stored against a node is the checksum of the content the node holds, both taken from one read. The handler read the file itself and stored the checksum carried by the watcher event, which describe two moments, so a write landing between them left the node looking reconciled while it was not
- The canvas creates the node editor before the composables that read its state, rather than handing them a reference that was still empty when they were wired

### Changed
- The workspace list is searchable, orders recently opened workspaces first and the rest alphabetically, and shows each workspace's node count. A plain dropdown in creation order stops being usable around a dozen entries; this installation has thirty-seven. Arrows, Enter and Escape reach any workspace from the keyboard
- The first-run tour covers neighbourhood mode, storylines and the agent, the features a canvas does not explain by itself. Every step points at something the seeded default workspace contains, in all five locales
- The screen-edge gestures that open the side panels are live only while the window is in full screen, where the window edge is the screen edge and a push against it can only be deliberate. Windowed, the panels open from their toolbar buttons
- A viewport move redraws only the minimap's viewport rectangle. The node marks were recomputed in the template every frame, 4.47ms per frame at 1,581 nodes; they are now computed once per node set and reused until a node moves, resizes or is selected

## [1.6.0-rc.5] - 2026-09-07

### Fixed
- Entering neighbourhood mode re-routes the edges. Its positions are an overlay, deliberately never written to the store so leaving restores the canvas exactly, but the edge memo keyed geometry on the store's layout version - which an overlay never bumps. The memo reported a hit and returned edges routed against where the nodes had been, drawn as stubs radiating from the focus node. The key now carries a running total over the displayed positions: one pass of arithmetic, no allocation, and it notices a move no version counter saw
- A long workspace name no longer pushes the toolbar off screen. A select takes the intrinsic width of its widest option, so a workspace named "Lorenz workshop - Beyond Models: Sustainable AI Infrastructure as a Scientific Instrument" stretched the selector across the toolbar and drove the search box and icons past the right edge of the window. The name is data, so only a bound prevents it; the control still opens at full width when clicked
- Hiding tag nodes survives a restart. The flag was initialised to true on every launch whatever the setting said, so switching them off held until the next launch and then every tag node reappeared

### Changed
- A card fades in over 120ms as it mounts. Cards are admitted a few per frame during a gesture and normally arrive in the viewport margin, off screen and fully faded before they are seen; the fade earns its place on a fast drag, when staging falls behind and a card would otherwise appear abruptly mid-view. Opacity only, so it composites rather than repaints, and it is dropped under prefers-reduced-motion

## [1.6.0-rc.4] - 2026-09-06

### Changed
- Newly visible cards mount a few per frame while a viewport gesture is live. A grid layout crosses the viewport margin in columns, so mounting is a sawtooth: measured on a dense workspace, the cards mounting per frame are 0 for most frames and then 20 in one, 30 at higher density, 60 to 120 under a fast drag. Mounting is the expensive part, so the burst is what is felt while a healthy median frame time hides it. The margin is what makes staging safe - it exists so a node mounts before it is on screen, so admitting it a frame or two later costs nothing visible. Departures apply immediately, and staging stops when the gesture does
- A tag earns a node of its own once at least two notes share it. One node per distinct tag put 606 tag nodes into a workspace holding 360 real ones, and 542 of them - 89% - were reachable from a single note or none. A tag used once labels that note rather than linking anything, and its card already shows it as a chip. On the same data the threshold yields roughly 60 nodes instead of 606

## [1.6.0-rc.3] - 2026-09-06

### Added
- Settings > Canvas > Show performance readout puts frame timing over the graph while panning or zooming: median, 95th percentile, worst frame, how many frames missed the 16.7ms budget, and the time attributed to each named phase, alongside which renderer is live and how many nodes and edges it is drawing. Measuring the canvas from outside the browser kept clearing the code - culling and node styling at 0.015ms per frame, the edge model at 0.41ms for 1,000 edges - while the canvas stayed laggy, and lag in bubble mode ruled out cards, DOM subtrees, SVG and CSS filters alike. What remains is rendering, which only the running app can be asked about. Frames are sampled only while a gesture is live, and the readout is off by default

## [1.6.0-rc.2] - 2026-09-06

### Changed
- A live pan, pinch or zoom drops the drop-shadow glow on edges and restores it when the gesture settles. The per-frame JavaScript was never the cost: culling and node styling together measure 0.015ms per frame over a steady pan of a 360-node workspace, against a 16.7ms budget. Paint is, and a filter forces its own paint pass over a region larger than the path it decorates - `.edge-highlighted` carries one in every theme, the cyber theme puts one on every visible edge, and selecting a hub highlights its whole fan. It is also why zooming out stayed smooth: above the level-of-detail threshold edges are drawn on a 2D canvas, where no CSS filter applies
- A card's content cap is derived from its width, height and the user's font scale instead of a flat 4000 characters. A 200x120 card shows about 162 characters while the flat cap rendered an average of 896; measured over 400 nodes of a real vault that is 38 DOM elements per card against 7. The card's size is part of the render cache key, so a resized card fills the space it gained

## [1.6.0-rc.1] - 2026-09-05

### Added
- A `#tag` in a node's text always creates its tag node and the edge to it. Creation was gated on a setting named for display, so typing a tag produced no edge unless that setting was on
- Loading a workspace scans every node's body for tags, so content that predates tag extraction, or that another editor wrote into the vault, is tagged like anything else. Measured on a 12,853-node vault: 1,193 nodes held tags the graph did not know about
- Loading a workspace also connects any node whose tags have no edges, whatever wrote them - the body scan, or an agent setting tags over MCP. An existing connection is never duplicated, so a connected workspace costs nothing
- Settings > Canvas > Repair Tag Nodes merges tag nodes that duplicate each other and restores a missing hash prefix, left by an earlier lookup that compared a bare name against a title stored with its hash

### Changed
- Neighbourhood mode arranges its subgraph with the canvas layout algorithms instead of a placement of its own, and the layout controls act on the subgraph while it is open. Depth-1 neighbours were sorted into a family tree - parents in a row above, children below, siblings in two columns - which put every neighbour of a hub in one row: 13,650px across for forty neighbours, against a bounded ring. Nothing is persisted and no undo step is pushed, so leaving the mode restores the canvas exactly as it was
- Deleting a `#tag` from the text withdraws it: the tag leaves the node, its edge is deleted, and the tag node goes once the last note using it lets go. Only a tag the previous body carried and the new one does not is taken away, so a tag added by hand from a card's chips survives an edit
- The tag setting is a view preference. It no longer decides whether tag nodes exist, and switching it off no longer deletes every tag node - a control that reads as "show" must not destroy data

### Fixed
- A context menu opens where it fits rather than where the pointer was. Right-clicking a node near the bottom of the canvas ran the menu past the window with most of its items unreachable; it now flips to the other side of the pointer, clamps when neither side has room, and pins to the top-left when larger than the window
- Selecting a node highlights the borders of its neighbours, not only their edges. The collapsed-card dimming wrote a border colour inline, which outranks any stylesheet whatever its specificity, and light-theme card rules outweighed the highlight in the cascade

## [1.5.0] - 2026-09-05

A canvas pass: the viewport survives large graphs without an out-of-memory kill, and a graph too dense to read as cards is drawn as circles instead.

### Added
- Below a zoom threshold node cards become circles drawn on a 2D canvas, with their edges on the same canvas. The threshold has a hysteresis band, so a canvas held near it does not flip between forms
- The preview panel is available in bubble mode, where a card never appears
- Zoom and pan respond to two touch or pen contacts, and a touchpad pinch zooms the canvas rather than scaling the whole page
- A node carries a date, and its anchored comments appear in the fullscreen view
- The timelines sheet opens from the toolbar
- An edge label sits on its curve, an edge shows its own colour, and search matches the rendered text
- Every locale carries every key, and the components that had no translations were translated

### Changed
- The zoom-out floor is derived from the content rather than a constant, and the zoom range is defined once so fit-to-content can reach its own limit
- The renderer holds steady while a zoom or pan gesture is live
- The edge list is returned unchanged when nothing that routes an edge has changed
- The dot grid renders on its own layer, so a pan no longer repaints the viewport
- Edge form is chosen by zoom as well as by graph size; highlighted edges are painted in a second group instead of re-sorting the list, and a non-highlighted edge is dimmed once per edge
- Node hover is ignored while the canvas is panning
- Pan offset writes are coalesced to one per animation frame
- Force-layout spacing scales with the card size it separates, and each radial ring is sized from its own radius
- Ports are ordered so fewer edges cross, and a detour runs perpendicular to the segment so edges stop crossing nodes
- A frame press becomes a drag only after 3px of travel, and a frame resize is stored once instead of on every pointer move
- Undo is recorded in the store, so no writer can omit it; setting a date, fitting a frame, a bulk rewrite, a colour choice and a resize are each one undo step

### Fixed
- The zoom tiers that keep the canvas out of an out-of-memory kill are gated by tests, and the webview zoom guard applies on every route into a page zoom
- Selecting a node highlights its neighbours again. The highlight sets a border colour and a glow; the collapsed-card dimming wrote a border colour inline, which outranks any stylesheet, and light-theme card rules outweighed it in the cascade. Only the border was lost, so the glow still showed and the frames did not
- A wikilink is read through one parser and a frontmatter block is found one way, so the timeline sees what other views see
- A node is deleted only once its file is in the trash
- Wikilink edges survive a backend failure, and an edge type change is stored
- Frontmatter survives on CRLF files, and one block is written per exported document
- A fresh database gets the same edges schema an upgraded one gets
- A storyline drag ends on pointercancel, not only on pointerup
- Caller-supplied paths are checked against the vaults before being acted on, and the PDF parser is patched against malformed input
- The approval dialog opens when a plan is created, not when the model asks
- An agent run ends on the done tool rather than on the words in a reply, a superseded node-agent loop no longer writes the new run's state, and a failure across the MCP boundary says what actually failed

### Removed
- Six components no interface mounts, and every export nothing imports, each gated against reappearing

## [1.4.0] - 2026-08-26

Releases the work of 1.4.0-rc.1 through rc.3. The individual candidate entries below record each change in detail; this entry is the consolidated view for anyone upgrading from 1.3.0.

### Added
- Documents leave the canvas as documents. A storyline or a canvas selection exports to PDF or Typst source, with title, author, paper size, and an optional list of the connections between exported nodes. A storyline exports in its own order, because the sequence is the argument
- Highlights in a dropped PDF become nodes, each holding its passage, coloured to match, and linked to the document it came from
- A dropped paper can become a graph rather than a single node: sections connected along the document outline, bibliography entries as citation nodes verified against Semantic Scholar, and an optional model pass extracting claims. Verification reports "not checked" when the service is unreachable, rather than marking a reference missing
- A wikilink expands into a callout where it sits while reading at full width, and any node can be opened alone in the reader
- An existing vault can be brought to Open Knowledge Format. The survey reports what would change and writes nothing until confirmed; the backfill prepends frontmatter and never touches the body
- Both agent surfaces state the storage format, naming OKF v0.2 and leaving frontmatter to Nodus
- The log level is selectable in Settings > General > Advanced and persists across restarts
- The agent's log names each tool as it is called, with its arguments

### Changed
- Panning and zooming are driven by a single container transform rather than per-node styles: 24ms per frame became 1.52ms
- A node card renders the leading part of its content and marks where the text continues. An imported paper measured 82ms to render against 6.7ms for the capped preview; the fullscreen view and the reader still render the whole document
- Content is rendered for the nodes the viewport shows rather than every node in the workspace
- Deleting a group of nodes went from 16.2ms to 3.1ms
- A layout animation stores only where the nodes land, instead of one write per node per frame
- The agent can reach the tools it was told about, and tools with no surface are declared as such
- The backend owns the export save dialog, so the path written is one the user chose

### Fixed
- The plan the agent asks approval for is the plan it built. Processing the create_plan marker created the plan a second time from a payload carrying no steps, and since approval is refused for a plan with no steps, no approval dialog opened: the agent reported it was waiting on a plan the user was never shown, then retried and wrote the plan into the chat as prose
- An edit is written to the node it was typed into. Both editors previously resolved a pending autosave against whichever node was open when the timer fired, losing the last keystrokes with nothing reported
- Deleting a merged connection deletes it, rather than leaving a wikilink for the watcher to read back
- Frontmatter is read the same way whatever the line endings
- A tag matches its node with or without a leading `#`, so tagging no longer creates a duplicate
- Copying reads the live selection, and pasting prefers copied Nodus nodes over reading their text as a citation
- Cached mermaid diagrams render instead of blanking
- A selected node in bubble mode can be dragged again
- The plan approval dialog counts what a step actually affects
- Every way an agent run can end is reported in the chat
- Tooltips are placed from measurement, so none is clipped at a screen edge
- MCP single-entity lookups are scoped to the open workspace, as the list operations already were

### Removed
- The PixiJS and WebGL dependencies, which were declared and documented but never used. Rendering is DOM cards, SVG edges, and a 2D canvas above the LOD threshold, and the documentation now says so

### Enforcement
- Gates added for rendering and culling budgets, pan and zoom smoothness, platform portability, version consistency, tool reachability, architecture honesty, and the 1000-line file limit
- A gate rejects a registered command that binds none of its inputs while reporting success

## [1.4.0-rc.3] - 2026-08-25

This release candidate is the remediation of a full codebase review: 388 files reviewed, 241 findings confirmed by an adversarial verification pass, recorded in `docs/REVIEW.md`. All ten high-severity findings are fixed, each with a gate that fails on the unfixed code.

### Added
- The log level is selectable in Settings > General > Advanced, and the choice persists across restarts. Twenty-five `logger.debug()` call sites existed while the threshold could never fall below `info`, so none of them could ever emit
- The agent's log names each tool as it is called, with its arguments, and reports a failed call rather than only its count

### Changed
- The agent can reach the tools it was told about. Twenty-seven of seventy-one registered tools were exposed to no surface; the frames, storyline and selection tools are now both whitelisted and backed by a store that answers them. Tools with no surface are declared as such rather than left to look available
- A layout animation stores only where the nodes land. It previously issued one database write and one IPC call per node per frame: about 18,000 writes for a 600ms animation of 500 nodes, of which 500 mattered

### Fixed
- An edit typed into one node is written to that node. Following a wikilink in the fullscreen view within the 500ms autosave window resolved the pending write against the newly opened node, found nothing to write, and lost the previous node's last keystrokes with nothing reported. The same defect in the canvas editor is fixed alongside it
- Deleting a merged connection deletes it. The wikilink was removed from the source file only, so the file watcher read the target's surviving link and recreated the edge
- MCP single-entity lookups are scoped to the open workspace, as the list operations already were
- A tag matches its node whether or not either carries a `#`, so tagging an existing tag no longer creates a second node beside it
- Frontmatter is read the same way whatever the line endings, so a CRLF file's metadata is no longer parsed as body text
- Copying reads the live selection instead of the one present when the canvas was constructed, and pasting prefers copied Nodus nodes over interpreting their text as a citation
- A cached mermaid diagram renders. The cache returned SVG that sanitization then stripped, blanking every diagram after its first render
- A collapsed node's title is budgeted against the type size as rendered rather than as declared
- `update_node` was registered as a command, ignored its input, and reported success. It is removed, and a gate rejects any command that binds none of its parameters
- The root typecheck passes again, so CI is green on main

### Enforcement
- The 1000-line file limit is gated as a ratchet: the seven files already over it may shrink but never grow, and no other file may cross it
- A gate rejects a registered command that binds none of its inputs while reporting success

## [1.4.0-rc.2] - 2026-08-24

### Added
- An existing vault can be brought to Open Knowledge Format. Settings > Workspaces surveys which files would gain OKF frontmatter and writes nothing until confirmed; the backfill prepends a frontmatter block and never touches the body, so wikilinks, tags and prose survive unchanged, and a file that already has frontmatter is skipped rather than merged into
- Both agent surfaces state the storage format. The in-app agent's prompts and the MCP server's instructions and tool documentation name OKF v0.2 and tell the model to write the body only, since Nodus writes the frontmatter itself

### Changed
- A node card renders the first part of its content and marks where the text continues. A node holding an imported paper measured 82ms to render - five dropped frames on one click - against 6.7ms for the capped preview. The fullscreen view and the reader still render the whole document
- Node content is rendered for the nodes the viewport shows rather than every node in the workspace, which cost 157ms for 300 nodes in one synchronous pass. Cache eviction follows whether a node still exists, not whether it is on screen, so scrolling does not re-render
- The backend owns the export save dialog, so the path written is one the user chose rather than one the interface named
- A collapsed node title is clamped to the number of lines its own card can hold, instead of a fixed count that cut long titles mid-line on tall cards

### Fixed
- A selected node in bubble mode can be dragged again. The circle canvas covers the viewport and omits selected nodes from its hit test, and the card rendered underneath it, so a press on a selected node reached neither
- The plan approval dialog states an unnamed scope instead of counting steps as nodes. A step described as updating 317 nodes was summarised as editing one, which is the opposite of what an approval dialog is for
- Every way an agent run can end now says so in the chat. A run that finished in tool calls, paused for approval, was stopped, or hit its iteration limit previously left the panel showing a tool-call count and silence
- Exporting no longer clobbers a neighbouring file: the temporary name is appended to the file name rather than replacing its extension
- The macOS release builds again. Declaring the Apple signing variables while their secrets are unset made the bundler attempt a certificate import with an empty value and fail

## [1.4.0-rc.1] - 2026-08-24

### Added
- Documents leave the canvas as documents. A storyline or a canvas selection exports to PDF or Typst source, with title, author, paper size, and an optional list of the connections between exported nodes. A storyline exports in storyline order, because the sequence is the argument; a loose selection exports top to bottom, left to right. The generator and the PDF compiler already existed and no interface reached them
- Highlights in a dropped PDF become nodes. A picker lists every highlight with its page, colour, and comment, and each chosen one becomes a node holding the passage, coloured to match, linked to the document it came from. Re-dropping the same file offers only what is new. A highlight whose text the file does not store is listed as unavailable rather than imported empty
- A dropped paper can become a graph rather than one node: sections as nodes connected along the document outline and grouped in a frame, bibliography entries as citation nodes, each reference verified against Semantic Scholar, and an optional model pass that extracts claims as nodes linked to their section. Verification has three states, so an unreachable service reports "not checked" instead of marking a reference missing
- Notes anchor where they belong. A wikilink in a node's text expands into a callout at that point while reading at full width, and creating a comment writes such a link into the text it comments on. Any node can be opened alone in the reader from the canvas
- Sections can be edited where they are read. Double-clicking a section's text edits its markdown in place, behind the same file lock the canvas uses
- The contents sidebar lists the headings inside each node, indented by level, and clicking one scrolls to it
- Nodus reports when a newer version exists, in a strip that can be dismissed. Installing stays the user's choice, and being offline is silence rather than an error
- A first-run coach teaches the edge gestures by having the user perform each one, since nothing on screen suggested they existed. Settings > General replays it

### Changed
- Pan and zoom cost one container transform instead of a restyle of every visible card. A frame took 24 ms at 500 nodes against a 16.67 ms budget; it takes 1.52 ms
- Each screen edge listens only at a handle in its middle, drawn on screen. A window that does not fill the display crosses its borders constantly, and a fully live edge opened panels during ordinary mouse travel
- Model responses stream. A long generation arriving as one buffered body is indistinguishable from a stalled connection, and gateways cut it
- Tooltips are placed by measuring the trigger and the label against the viewport. The previous default-plus-override-per-container scheme clipped labels in every container nobody had written a rule for
- The rendering documentation describes the renderer that exists: DOM cards, SVG edges, and a 2D canvas above the level-of-detail threshold. The specified PixiJS renderer was never built, and both `pixi.js` and `katex` are removed as unused

### Fixed
- Files dropped on the canvas land at the cursor on macOS, where drop positions arrive in logical rather than physical pixels
- Dropped PDFs outside a workspace vault can be read, which is nearly all of them. The path guard now accepts what the operating system reports the user dropped
- PDF text that extracts cleanly survives an unreachable model; cleanup runs in sections, and a lost section costs only that section
- An annotation's author is never used as its highlighted text, which gave every highlight in a file the same content
- A selection layout moves every selected node, including nodes in frames, and frames follow their contents instead of ejecting them
- Deleting a group of nodes no longer scans every edge in the workspace once per node
- The status bar, which holds the agent log button, clears the agent panel instead of sitting behind it, and the left-anchored overlays slide with the panel rather than jumping
- A failed request reports its cause - a timeout, a refused connection, a DNS failure - instead of reading as an unreachable endpoint
- The provider status light tests the completions endpoint the application uses, not the model listing, and shows why a check failed
- The reader slides as one painted panel, keeps its content while switching storylines, and scrolls only its own pane

## [1.3.0] - 2026-08-22

### Added
- The canvas agent is a chat, not a fire-and-forget prompt. A full-height panel on the canvas's left edge holds the conversation: every prompt and every answer in full, each answer listing the tools it used behind a collapsible line. Previously a text-only reply was truncated to 80 characters into a log panel that opened only on errors, so an answer that changed nothing on the canvas left no trace at all. The panel folds away and back through one toggle in the canvas's top-left corner or a left-edge push, and its folded state persists
- The agent states what it will actually see before a prompt is sent: with nodes selected it names them, otherwise it gives the node count of the whole graph. The list shown and the list handed to the model come from one source, so the claim cannot drift from the payload
- The in-app agent can set node dates and tags. `create_node` and `update_node` accept `date`, `date_end` and `tags`, with dates written as frontmatter by the same helper the MCP surface uses; setting a date leaves the note body intact. Asking the agent to date nodes previously could not work, because only MCP clients could write those fields
- MCP `create_edge` accepts a colour, which the Rust backend has always stored but the TypeScript plumbing dropped
- The agent panel and the timelines sheet are resizable and remember their size, as the storyline overview already did. The timelines sheet keeps fitting its lane count until the user drags it, after which their height wins
- The storyline reader's contents sidebar and width now persist across folding the layer away and coming back

### Changed
- Every panel that can be resized uses one composable, so drag direction, clamping and persistence cannot drift between them; the reader's separate implementation is gone
- Documentation is built and deployed with Zensical, the toolchain its config describes; the unused mkdocs config is removed and every page carries a generation notice

### Fixed
- Panning and zooming no longer recompute every visible edge on every frame. Culling returned a fresh array and set each frame even when the same nodes were on screen, invalidating all downstream work; it now keeps its identity until a node genuinely enters or leaves the viewport
- Edge gestures fire reliably: a fast flick reached the desktop before any pointer sample landed inside the 12px edge band, so the storyline reveal and timelines sheet often ignored it. Leaving the window now counts as a push on the edge it left through
- MCP `update_edge` applies the label it advertised. It accepted the parameter, reported success, and changed nothing
- Tooltips no longer open off screen: controls anchored to a window edge state a direction, so the toolbar, edge filters, timelines sheet, storyline layers and the agent panel's input row all keep their labels on screen. The edge filter tooltips were also hardcoded English and are now translated
- The published documentation site works again: its images were left out of the build after the toolchain change, its reference pages were unreachable from the navigation, and its links were generated for the wrong base path
- Emoji removed from the documentation. They were encoded as HTML entities, so they survived every scan for emoji characters while rendering as icons on the published page
- Dependencies nothing imports are gone (yjs, three TipTap packages, the Tauri fs JS binding, and the Rust `dirs` crate), and the documentation no longer claims an editor and a database the project does not use

## [1.2.0] - 2026-08-19

### Added
- Edge labels have their own zoom threshold (Settings > Appearance, default 50%): below it labels are hidden, since counter-scaled labels otherwise stay full-size while nodes collapse and dominate the zoomed-out view. Setting it to 0 keeps labels always visible
- Starter content now demos every feature: a "Demo Project" frame with three dated notes (including a date range) threaded by a violet "Project Story" storyline, hashtags that become tag chips, a dated DOI citation outside the storyline (showing the timeline's unassigned lane and the broken-axis gap), an "Entity Types" frame with character, location, term, and item nodes cross-linked by wikilinks, and a comment node annotating the research example - localized in all five languages. Resetting the default workspace clears its previous frames and storylines before reseeding

### Changed
- The timelines sheet closes with an upward motion instead of a left-edge push: a push into the top edge band or the pointer leaving the window through the top region folds it in, mirroring how it opened from the bottom. The left edge remains reserved for stepping back through the storyline layers
- The minimap sits tucked into the canvas's top-right corner instead of floating 16px away from it
- Tagged builds publish their GitHub release immediately instead of leaving a draft that only reaches users when someone presses publish

### Fixed
- Repeated layout runs no longer displace nodes out of their frames or stack frames on top of each other: layouts treat each frame and its member nodes as one rigid unit (member targets come from offsets captured at run start, clamped into the frame, so a run repairs prior escapes), frame-frame overlaps are resolved after every global layout, a new run settles the previous in-flight animation instead of freezing it mid-flight, and stale post-layout expansion timers are cancelled. Enforced by invariant tests covering single and interrupting runs
- CI's Rust job no longer fails every pull request: a new clippy lint (result_large_err) fired on the websocket origin-check callback whose error type is imposed by tungstenite's API
- Canvas overlays (minimap, zoom controls) no longer lag behind the pointer and rubber-band when the storyline panel's separator is dragged: their offset transition is suppressed for the duration of the drag, while edge-step opens and closes keep the shared easing
- Releases reach users again: the release pipeline had been failing since June - the version-consistency gate compared a stripped tag against the full manifest version so every rc tag failed its own check, and the MSI bundler rejects pre-release versions outright (Windows now ships the NSIS installer)

## [1.1.0] - 2026-07-31

### Added
- Canvas and timelines are cross-linked: hovering a node highlights its timeline mark and vice versa, and clicking a timeline mark selects the node (opening the preview at low zoom, like a canvas click) and zooms to it. Tags are also editable in the preview panel, which works at any zoom level
- Tags are editable on the card: a selected node's chips gain remove buttons and a "+ #" chip adds tags; tag nodes and tagged edges are a toggleable canvas layer, and all edge-filter toggles moved from the toolbar to a cluster on the canvas beside the content they filter
- MCP node tools understand metadata: create_node and update_node accept `date`, `date_end` (written as frontmatter, empty string clears), and `tags`; node reads expose the date fields directly so agents can build timelines without parsing YAML
- Storylines can be reordered by dragging their rows in the overview, with the same pointer-drag mechanism as node reordering (extracted into one shared composable); the order persists and the timelines lanes follow it. The overview also shortens above an open timelines sheet instead of overlapping it
- Node dates are editable in place: click the date chip (or "+ Set date" on a selected node) to set `date` and `date_end` without touching YAML; the timelines sheet also sizes itself to its lanes instead of always taking 45% of the window
- MCP connections can scope themselves to a specific workspace (`list_workspaces` / `set_workspace`), independent of the one open in the app, so several agents can work different workspaces in parallel; scoped changes stay off the user's undo stack
- MCP connection trust persists: approving a client issues a token (only its hash is stored) that the bridge saves and presents on reconnect, so app restarts no longer re-prompt; unauthenticated clients still get the approval dialog. Settings > Integrations shows the trusted-client count with a forget-all revoke
- Timelines view: a bottom sheet showing all storylines as horizontal lanes in their colors, opened with a bottom-edge push or the overview's timelines button; the graph stays visible above and the storyline overview can remain open beside it. Nodes with `date_end:` render as spanning bars, a from/to range fixes the axis window (persisted), axis labels adapt from years down to minutes, and hovering a bead or bar shows the node's rendered preview. Only dated nodes are placed, and large empty gaps between event clusters are abbreviated with axis breaks. Lanes have a fixed identity column beside a scrollable plot; storylines without a color get a stable hue from a colorblind-validated palette with separate dark-mode steps. Nodes with a `date:` frontmatter field (including BC dates like `date: 20 BC`) are placed on a shared time axis, undated nodes are interpolated between dated neighbours, nodes shared between storylines are joined by dashed connectors, and graph edges between timeline nodes are drawn as arcs; clicking a lane opens its reader
- Node cards show their tags as chips, and YAML frontmatter (OKF metadata) is hidden from rendered content instead of appearing as raw text
- Frontmatter is fully structured metadata now: every editor (inline, fullscreen, preview panel) shows only the note body and preserves the metadata header across edits, while the card surfaces OKF fields as chips — date/date range and lifecycle status alongside tags
- Open Knowledge Format (OKF v0.2) support: export any workspace as an OKF bundle (frontmatter documents grouped by node type, root index.md, wikilinks rewritten as Markdown links) from the workspace editor; files Nodus creates in a vault carry OKF frontmatter, and content write-backs preserve existing frontmatter blocks

### Changed
- The full wikilink sync on startup and workspace switch is incremental: nodes whose content hash is unchanged since their last sync are skipped without touching the filesystem or the edge table. Links to nodes that do not exist yet are recorded and become edges the moment a matching node is created or renamed, instead of waiting for a full re-scan
- Storylines are navigated in steps along the screen edges: right-edge pushes go deeper (overview, half-screen reader with the graph visible, full-screen reader) and left-edge pushes step back down to the graph. The overview keeps its expanded sections across these steps and the reader's contents sidebar sits on the right. All storyline layers slide over the canvas with transform animations on a shared easing curve, so the graph no longer reflows during transitions. Returning to the canvas also closes an unpinned overview; the toolbar book button pins it. The separator between panel and canvas is a visible drag handle and the chosen width persists across sessions
- Storyline panel is now an accordion: every storyline is a collapsible section, several can be open at once, and titles wrap to two lines instead of truncating; dropping a node onto a section adds it to that storyline
- Settings modal reorganized into six tabs: Zotero merged into Citations, and About/License moved into a collapsible section under General alongside Advanced

### Fixed
- The timelines sheet opens smoothly: it stays mounted with its height settled, so sliding up is a pure transform instead of a mount-render-resize stutter
- The reader genuinely stops above an open timelines sheet: an explicit height on its overlay was overriding the bottom offset, so the two overlapped
- The timelines sheet no longer opens from a glancing pass: the pointer must dwell at the bottom edge briefly (100ms) before it slides up
- Timelines now cover every dated node: nodes outside all storylines appear in a gray Unassigned lane; marks use the node's own color (solidified) with the storyline color as fallback; bead hovers drive the same hover tooltip as the canvas instead of a separate preview; and the sheet stays open alongside the overview and reader (the reader shortens to sit above it)
- Mermaid diagram labels render again: DOMPurify 3.4.12 empties foreignObject content (mXSS hardening), which blanked mermaid's HTML labels, so mermaid now renders native SVG text labels instead
- Storyline layers stay open while the pointer is inside them: auto-close on mouse-leave is gone (left-edge push or the book button steps back), and stepping deeper while a layer is open requires pressing against the very window edge so panel interaction near the border no longer skips ahead
- Canvas overlays (minimap, zoom controls, hover preview) shift left in sync with the storyline layers instead of being covered by or floating above them
- Clicking a storyline row opens the reader directly; expanding the item list moved to the row's chevron. Previously the reader was only reachable via a button that appeared on hover
- The right-edge hover reveal works regardless of canvas overlays: edge detection moved from an invisible hot-zone element to a capture-phase pointer listener
- The storyline panel closes again after clicking inside it; a focus guard meant for text inputs was keeping it open after any click
- Nodes created with content (e.g. via MCP create_node or the LLM agent) now get wikilink edges for their `[[links]]` immediately; previously edges only appeared after a later content edit (#45)
- Hashtags in initial node content are now extracted into tags on creation, matching the behavior of content edits
- Node content updates no longer rewrite vault files while folder sync is off. Write-back now requires a sync-enabled workspace whose vault contains the file; otherwise only the database changes (#43)
- Wikilink sync no longer creates a parallel edge when the node pair is already connected by a manual edge, in either direction (#43)
- Edges of trashed notes are excluded from edge queries, graph summaries, structure, and orphan detection, and the database orphan cleanup now removes them; ghost "Unknown" entries no longer appear in analytics (#44)
- Content updates resolve wikilinks through the backend resolver, so `[[folder/note]]` and `[[note#section]]` links create edges from every code path instead of being silently dropped and having their existing edges deleted (#45)
## [1.0.0] - 2026-07-20

First stable release. Consolidates the 0.7.0-rc.1 review remediation (backend
hardening, database integrity, LLM agent pipeline, edge port ordering) with the
port-cache fix below; edge routing is crossing-free across all styles.

### Fixed
- Edge ports are now assigned purely from the current layout on every render.
  A port-order cache populated on node click was never invalidated, so once a
  node was touched its edges' port order was pinned to that moment's layout and
  drifted back into crossings as the graph changed. Removing the cache makes the
  angle-based fan ordering the single source of truth.

### Removed
- Unused crossing-reduction subsystem (barycentric/greedy port reordering) that
  was reachable only through the removed port cache; the angle-based fan
  ordering supersedes it.

## [0.7.0-rc.1] - 2026-07-19

### Fixed
- Edge port ordering now sorts by angle, so hub edges fan correctly when
  neighbours are in a row (not only a column); left and right sides wind
  consistently and no longer cross before attaching
- Orthogonal edge routing no longer inverts fan nesting: the left/right hub
  fans that crossed before attaching are now clean (curved and direct routing
  are fully crossing-free; some orthogonal/diagonal fan cases remain)
- Edges follow the node live during drag/zoom while keeping their routed style
- Edge labels stay legible when zoomed out (counter-scaled, capped at 12px)
- MCP approval prompts no longer storm: rejected connections are no longer
  force-closed into a client reconnect loop
- Database integrity: migration that never ran now applies; edge de-duplication
  keeps distinct link types; positional storyline insert no longer violates the
  unique constraint; ontology import is transactional
- Backend security: workspace-vault containment on file moves, SSRF guards on
  HTTP/fetch, MCP WebSocket origin check, fail-fast database initialisation
- LLM agent pipeline: unreachable smart tools, premature completion, dropped
  Anthropic tool messages, and LaTeX-corrupting content cleaning
- Zotero import pagination, markdown code escaping, HiDPI drop position, and
  other library/UI correctness fixes

### Changed
- Unified edge port ordering into a single shared function across assignment,
  optimisation, and crossing reduction
- Deferred node/frame position writes to drag end; memoised viewport culling

### Removed
- Dead code: unused canvas composables and agent/Zotero helpers

## [0.5.0] - 2026-05-14

### Added
- Zoom mode setting: choose between "Scroll to Zoom" and "Pinch to Zoom"
- Pinch zoom momentum for smooth glide after releasing gesture
- Selection-aware AI tools (update, append, rename, color, delete selected nodes)
- Frame-to-frame collision detection and resolution
- Auto-organize nodes when resizing frames (pulls overlapping nodes inside)

### Changed
- Unified AI interface: removed NodeLLMBar, CanvasLLMBar handles all operations
- Selected nodes become both context AND targets for AI operations
- CanvasLLMBar shows selection badge and dynamic placeholder
- Frames hidden in neighborhood view mode

### Removed
- NodeLLMBar component (functionality merged into CanvasLLMBar)
- Organize frames button (now automatic on resize)

## [0.5.0-rc.1] - 2026-05-12

### Added
- Frame collision detection and layout improvements
- Toast notifications positioning above controls bar

### Fixed
- Flaky performance test threshold for CI

## [0.4.20-rc.1] - 2026-04-10

### Added
- Performance monitor for canvas operations
- Entity system: EntityPanel, EntityNodeCard, EntityCreatePopover, EntityBadge components
- Entity picker modal for quick entity linking
- Entity sidebar and summary section in StorylineReader/StorylinePanel
- Link to Entity submenu in context menu
- Entity store helpers for nodes and edges
- Citation fetch countdown with rate limit handling
- Display settings tab with font scale and threshold controls
- Reactive display settings store for live updates
- More starter content examples with colored nodes and directed edges

### Changed
- Consolidate settings into 4 tabs: General, Appearance, Canvas, Integrations
- Strip markdown formatting in magnifier for cleaner preview
- Apply font-scale CSS variable across all text elements
- Enhanced stripMarkdown to handle wikilinks, HTML, and math delimiters

### Fixed
- Neighborhood mode drag lag by removing transform transition
- Content preview for untitled nodes when zoomed out
- Blank nodes when zoomed out without title
- Neighbor-highlighted nodes position by removing scale transform
- Blurry text with native resolution node rendering and improved font smoothing
- Entity performance via memoized linked entities map
- Citation fetch rate limits with cacheOnly mode
- Font-scale initialization on app load
- Magnifier body text rendering with flex layout
- Dynamic MAGNIFIER_THRESHOLD via storage getter
- Context limit errors with prompt truncation

### Security
- Bump lodash from 4.17.23 to 4.18.1
- Bump vite from 6.4.1 to 6.4.2

## [0.4.19] - 2026-03-30

See git history for earlier changes.
