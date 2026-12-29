# Nodus - Product Design Document

Version: 0.4.25
Date: 2026-04-11
Status: Active Development

---

## Executive Summary

Nodus is a local-first knowledge workspace where research nodes, Typst math, and Obsidian vaults live on a single, sovereign canvas.

**The Problem We Solve:**
Users are experiencing "Visual Burnout" and "Subscription Fatigue." They manage fragmented windows — a Notion page embedding a Miro board, a Zotero library separate from their notes, screenshots of diagrams that can't be edited. The doc and the whiteboard are never the same thing.

**Our Solution:**
A "Living Documentation" workspace where everything is a node on one canvas. No embeds. No dead images. No context switching.

**Core Differentiators:**
- **Single Canvas:** The doc and the whiteboard are the same thing
- **Modern Science:** Native Typst (sub-second rendering, not 90-second LaTeX)
- **Eco-Bridge:** Seamless Obsidian vault compatibility
- **EU Sovereignty:** Local-first + zero-knowledge EU sync

**Target markets:** Academic researchers and EU enterprises
**Revenue model:** Open core — free local app, paid EU-hosted sync

---

## Market Context (2026)

### The State of "Second Brain" Tools

Users are frustrated with the current landscape:

| Tool | User Criticism |
|------|----------------|
| **Notion** | "Frame Manager" — canvas is just embeds, data doesn't talk to each other |
| **Miro** | No offline, not knowledge-focused, separate from notes |
| **Heptabase** | $12-18/mo with no free tier, proprietary database lock-in |
| **Obsidian** | Graph is view-only, mobile app is "clunky," Canvas is separate from Notes |
| **Logseq** | Database version delays, performance degrades as vault grows |
| **LaTeX** | 90-second compile times, 1984-era syntax |

### What Users Are Actively Searching For

1. **"Living Documentation"**
   A single space where a paragraph can connect via visual arrow to a task or PDF highlight. The doc and whiteboard as ONE thing.

2. **"Sovereignty as a Budget Item"**
   EU AI Act (2026) enforcement means institutions cannot use US-hosted clouds for sensitive research. "GDPR-Native" is a procurement requirement.

3. **"LaTeX-to-Typst Migration"**
   Instant-preview math that looks professional enough for a thesis but feels as fast as Markdown.

4. **"Agent-Ready Data"**
   Users want to point Ollama at their notes. They criticize proprietary formats that trap data away from local AI.

### The Gap We Fill

| User Complaint | Nodus Solution |
|----------------|---------------------|
| "I'm paying $15/mo for proprietary cloud" | Free local app + open formats (Markdown/JSON) |
| "LaTeX takes forever to compile" | Typst integration (sub-second rendering) |
| "My university won't let me use Notion" | EU-hosted sync + local-first privacy |
| "My Obsidian Canvas is messy/slow" | Graph-first UI with native auto-layout |
| "I paste diagrams as dead images" | Editable, linkable nodes on canvas |
| "My tools don't talk to each other" | Single canvas, everything is a node |

---

## Positioning

### The Name: Nodus

**Nodus** (Latin: "node" / "knot") — the fundamental unit of connection.

### Manifesto

> *"In a world of scattered tabs and cloud-locked docs, Nodus is your anchor. It's the local-first node-based editor that treats every link as a discovery. With native Typst support and a deep bridge to your Obsidian vault, Nodus is the professional choice for those who think in systems. Your data, your device, your network."*

### What NOT To Say

> "We are a graph app"
> "We are a note-taking app"
> "We are an Obsidian alternative"

### What TO Say

> **"Stop managing windows."**
>
> Nodus is the only workspace where your research nodes, your Typst math, and your Obsidian vault live on a single, sovereign canvas.

### The "Aha!" Moment

The moment a user realizes:
- Their Zotero citation appears as a node they can drag next to their argument
- Their PDF highlight becomes a linked card on the canvas
- Their LaTeX equation renders instantly in Typst
- Their Obsidian vault imports with beautiful auto-layout

**This is not another tool to manage. This is where thinking happens.**

---

## Product Vision

### Core Concept

A "Living Documentation" workspace where:
1. Every piece of information is a **node**
2. Nodes live on an **infinite canvas**
3. Connections are **visual arrows**, not hidden backlinks
4. The **canvas IS the editor** — no separate views

### The "Single Surface" Principle

| Traditional Tools | Nodus |
|-------------------|------------|
| Note in one app, diagram in another | Everything on one canvas |
| Screenshot a diagram → "dead image" | Diagram is editable nodes |
| Embed a board inside a doc | No embeds — canvas IS the doc |
| Switch between graph view and editor | Graph view IS the editor |
| Canvas file separate from notes | Canvas and notes are unified |

### Guiding Principles

1. **Single Canvas:** Doc and whiteboard are the same thing
2. **Markdown-First:** Standard GFM for data longevity, no vendor lock-in
3. **Typst-Powered:** Modern, fast math and professional PDF export
4. **Obsidian-Compatible:** Use existing vaults without breaking them
5. **Local-First:** Data lives on user's device by default
6. **Agent-Ready:** Structured data that local AI (Ollama) can consume
7. **EU-Sovereign:** Zero-knowledge sync on EU infrastructure

---

## Target Users

### Primary: Academic Researchers

**Profile:**
- PhD students, postdocs, research faculty
- Literature review, concept mapping, thesis writing
- Privacy-conscious (unpublished research)

**Current Pain:**
- LaTeX is slow; Zotero sync is clunky
- University restricts US cloud tools
- Obsidian Canvas feels like afterthought

**Our Solution:**
- Typst speed + native Zotero-to-Canvas
- EU-hosted sync meets institutional requirements
- Graph-first UI where the graph IS the note

**Willingness to pay:** EUR 8-15/month individual, EUR 200-500/year institutional

### Secondary: EU Enterprises

**Profile:**
- Knowledge workers, consultants, strategists
- Compliance-sensitive industries (legal, finance, healthcare)
- GDPR-conscious organizations

**Current Pain:**
- US cloud risks (Schrems II, EU Data Act)
- Tools scan data for AI training
- No self-hosted options for sensitive work

**Our Solution:**
- Local-first + EU E2E sync (Hetzner/OVH)
- Zero-knowledge encryption (not a data processor)
- Self-hosted enterprise option

**Willingness to pay:** EUR 15-25/user/month, EUR 5K-20K/year enterprise

### Tertiary: Visual Thinkers / Privacy Enthusiasts

**Profile:**
- "Second brain" power users
- ADHD/non-linear thinkers
- Privacy-first individuals

**Current Pain:**
- Cloud apps scan data for AI training
- Graph views are read-only afterthoughts
- Subscription fatigue

**Our Solution:**
- Local LLM (Ollama) + local-first storage
- Graph-first UI
- Free tier with no artificial limits

---

## Architecture

### Local-First with Optional Sync

```
+------------------+     +-------------------+     +------------------+
|   Desktop App    |     |   EU Sync Server  |     |   Other Devices  |
|   (Tauri)        |<--->|   Zero-Knowledge  |<--->|   (Desktop/Web)  |
|   SQLite local   |     |   E2E encrypted   |     |                  |
+------------------+     +-------------------+     +------------------+
        |
        v
+------------------+
|   Local LLM      |
|   (Ollama)       |
+------------------+
```

### Why Local-First?

1. **Privacy:** Data never leaves device unless user opts in
2. **Performance:** No network latency for core operations
3. **Offline:** Full functionality without internet
4. **Compliance:** Not a "data processor" — simplifies GDPR
5. **Agent-Ready:** Local AI can access all data without cloud roundtrip

### Sync between computers over SSH

**Required behavior:** A user who runs Nodus on several computers they can reach with `ssh` brings the databases of two of them to the same graph, in both directions, without a server and without credentials beyond their SSH login. Nothing written on either computer is lost: a value overwritten by the other computer's newer value stays readable where node history keeps it. The procedure is in features.md > Sync between computers.

**Transport.** The other computer is named by an SSH host as the user's `ssh` client resolves it, `y2` or `user@host`, entered in Settings > Integrations > Sync. Nodus runs the system `ssh` binary as `ssh -o BatchMode=yes -o ConnectTimeout=15 -- <host> <command> --sync-agent`, so host aliases, keys, agents and jump hosts in `~/.ssh/config` apply, a login that would ask for a password fails with a message instead of waiting, and a computer that does not answer within 15 seconds fails the sync. What `ssh` reports on failure, such as a refused key or a command not found, is shown with the error. `--` keeps a host value that begins with `-` from being read as an option. `<command>` is `nodus` unless the peer setting names another path, such as `/Applications/Nodus.app/Contents/MacOS/nodus` on a Mac without Nodus on its `PATH`. `--sync-agent` starts the installed Nodus binary without a window: it opens that computer's own database, exchanges length-prefixed JSON messages over standard input and output, and exits when the connection closes. SQLite's locking lets it run while Nodus is open there. The peer host can be set only in Settings; no MCP tool and no agent tool reads or changes it, so a tool call cannot direct Nodus to log in to another computer.

**Change log.** Every change to a synced row is recorded in a `sync_log` table by SQLite triggers, so the editor, the agent, the MCP server, undo and the vault watcher are all covered without calling anything, and a new writer cannot forget. The log holds clocks, not values: the current value is in the row. Inserting a row records one entry for the whole row; updating a column records an entry for that column; deleting a row records a tombstone, also when the deletion comes from a foreign key cascade. A column's clock is the later of its own entry and the row's. When the log is created, every existing row receives a row entry, so the first sync carries everything. A sync sends, for each row changed since the last one, its entries and its current values. Each entry also carries a local sequence number, and each computer stores, per peer, the highest sequence number of that peer it has applied, so a sync sends only what changed since the last one. Applying a change that alters the local state gives the affected entries new local sequence numbers, so changes received from a third computer are passed on; applying one that alters nothing does not. A computer does not send a peer a row whose every entry that peer wrote, since the peer holds those entries or later ones; without this rule the next sync after a first one returned every row the other computer had sent. Values travel as stored: an integer as an integer, text as text, and a real number with every digit, so a card's position on the receiving computer equals the sender's to the last bit rather than to the 15 digits SQLite's `json_object` prints.

**Clock and conflicts.** The clock is a hybrid logical clock packed into one integer: wall time in milliseconds shifted left 16 bits, plus a counter. A local change takes the larger of the wall time and the last clock plus one; receiving a change raises the local clock to at least the received one. An incoming value replaces the local one when its clock is higher, and the device id decides between equal clocks, so both computers choose the same value. Comparison is per column, not per row: moving a card on one computer and editing its text on the other keeps both changes. When an incoming value replaces a note's text or title that differs from it, the replaced version goes into node history with the source "sync", where it can be read and restored as any other version (Data Model > Node history). A deletion is a change like any other: a row is deleted when its tombstone is later than every entry of the row, so an edit made after a deletion brings the row back.

**What is synced.** Workspaces, nodes, edges, storylines and the order of their nodes. Wikilink and `tagged` edges are synced like drawn ones, so a computer that receives a note has its links without rebuilding them, and the wikilink pass there finds them present and adds nothing. Not synced, because each computer owns them: a workspace's folder link (`vault_path`, `sync_enabled`), a node's file path, checksum, `wikilink_synced_hash` and `frame_id`, node history, the Typst cache, pending wikilinks and ontology relations, trusted MCP clients and themes. Frames and canvas views are not synced: frames are removed and canvas views are never written. A sync writes the database only, not the files of a folder linked to a workspace: a node received from the other computer has no file there, and a received change to a node that has a file there is not written to the file. The folder link and the sync are two separate ways to keep a workspace in step; a workspace kept in a folder that a file sync tool already carries between the computers needs only one of them.

**Collisions.** Two rows created separately on two computers can claim the same unique key: an edge with the same source, target and link type, or the same node twice in one storyline. The row with the smaller id is kept and the other is deleted with a tombstone. Every computer applies the same rule, so they converge on the same row instead of each deleting the other's. A collision is judged on the key a row holds after the merge: the received value of each key column whose change is later, the local value of the others. Of the rows received for a table, those the receiving computer already has are applied before new ones, so a row that moves off a key frees it before a new row claims it. Judged on the received values alone, an edge edited on both computers was deleted on both although it collided with nothing, or the sync stopped on a unique-constraint error at every attempt. When two nodes of one storyline claim the same position, the node whose row has the smaller id keeps it and the other moves to the end. Two tag nodes for the same tag in one workspace are not a key collision; Settings > Canvas > Repair Tag Nodes merges them, keeping the one with the smaller id, so the repair has the same result on every computer.

**References to deleted rows.** A row can arrive whose parent the receiving computer has deleted, such as an edge to a node deleted there, or a node in a workspace deleted there. After applying, Nodus does what the foreign key does on deletion: a row whose key cascades (an edge, a storyline entry) is deleted with a tombstone, and a key that is set to null (a node's workspace) is set to null and recorded as a change. A node added to a workspace that the other computer deleted therefore survives in the default workspace.

**Failure.** Each side applies what it receives in one transaction, with foreign key checks deferred to the commit. A first sync of 15,000 nodes and 32,000 edges into an empty database took 5 to 9 seconds in a measurement on a copy of a real database (`cargo test --release measure_first_sync -- --ignored`, with `NODUS_SYNC_MEASURE_DB` naming a copy), most of it in that transaction; the app and the agent both wait up to 30 seconds for another writer, so an edit made on the receiving computer meanwhile is delayed, not lost. A failed apply leaves that database as it was, and the sequence number for that peer moves only after the commit, so the next sync sends the same changes again. Both computers must sync the same tables and columns: each side sends a fingerprint of them first, and a mismatch stops the sync with a message naming the version to install. Two databases with the same device id, one a copy of the other's file, are refused, since neither could tell its changes from the other's.

**When it runs.** When the user presses Sync now in Settings > Integrations > Sync, and once when Nodus starts if a peer is set, after the graph has loaded and without delaying it. A sync that received changes reloads the graph. The settings show the time of the last sync, the number of rows sent and received, the other computer's Nodus version, and the last error.

**Security.** The agent can read and write only the database that the SSH user can already read and write, so it gives a login nothing it did not have. It opens no port and needs no key of its own. Data travels inside the SSH connection.

### Hosted sync (planned, not built)

- **CRDT-based** for conflict-free merging (planned; no CRDT library is wired up yet)
- **Zero-knowledge E2E encryption** — server cannot read content
- **EU-hosted infrastructure** (Hetzner, OVH, Scaleway)
- **Self-hosted option** for enterprises

---

## The Bridge: Obsidian Compatibility

### Why This Matters

Obsidian users are the primary migration target. They already:
- Have large vaults (100s-1000s of notes)
- Value local-first architecture
- Are frustrated with Canvas being separate from notes

### Strategy: "The Bridge" (Not Migration)

Users don't abandon Obsidian — they enhance it with Nodus.

**File Watcher:** Monitors local folder (Obsidian Vault)
**Database Mapping:** SQLite holds each note's text and canvas metadata; a note's file is a synced copy (see Storage of node text)
**Bi-directional:** Edits sync both ways

### Mapping

| Obsidian Element | Nodus Implementation |
|------------------|---------------------------|
| `.md` file | A `node` entry in SQLite |
| Folder path | A `tag` (keeps canvas flat) |
| `[[Wikilink]]` | A row in `links` table |
| YAML frontmatter | Parsed into `tags`/`type` |
| `.canvas` file | Convert to our coordinates |
| `attachments/` | Link via local file paths |

### Initial Import: Auto-Layout

**The "Empty Canvas" Problem:** If 1,000 notes land at (0,0), users quit in 5 minutes.

**Solution:** Force-Directed Layout algorithm on import
- Clusters related notes based on wikilinks
- Respects folder structure as grouping hint
- User can choose: "Explode" (spread out) or "Cluster" (tight groups)

### Conflict Resolution

- **Text:** Last Write Wins
- **Canvas position:** Nodus exclusive (Obsidian doesn't care about x,y)

### Timelines: Design Decisions

| Decision | Rationale |
|----------|-----------|
| Only dated nodes are placed | Positions are facts, not guesses; no interpolation, no sequence fallback. Undated nodes simply do not appear |
| Dates live in frontmatter (`date:`, `date_end:`) | Dates are part of the note's text, not a separate column; Obsidian/OKF compatible; the in-app date editor (node card chip, preview panel) writes the same fields |
| Broken axis | Large empty stretches between event clusters are abbreviated with a marked break; gap detection compares against both span share and median spacing so even spreads never fragment |
| Per-segment label detail | Each axis segment labels itself at its own scale — years, months, days, or clock times — so a one-hour narrative and a millennium can share one axis |
| Plot fills its container | The axis is laid out to the measured width of the plot column, not a fixed one. A fixed 980px plot was wrong at every width except by coincidence: in a narrow window it overflowed into a horizontal scroll with the last tick pressed against the border, and in a wide one it left dead space to the right. The fixed width remains the fallback for when no measurement is available, so the axis never collapses |
| Bottom sheet, sized to content | Timelines slide up from below (spatial model: storylines right, time below, graph above), opened from the toolbar, only as tall as the lanes need, capped at 45% |
| Coexists with overview and reader | The sheet stays open alongside the storyline overview and under a shortened reader; left-edge pushes still step back through reader and overview but never close the sheet |
| Closes with an upward push | The sheet opened by moving down, so it closes by moving up: a push into the top edge band closes it, and so does the pointer leaving the window through the top region - an upward motion usually exits into the title bar before any pointermove lands in the narrow band. The same applies to every edge: a window leave counts as a push on the edge it left through, with horizontal exits taking precedence over vertical ones, because a fast flick reaches the desktop before any sample lands inside a 12px band. Mirrors the spatial model (time below, graph above); the left edge is reserved for stepping back through the storyline layers |
| Unassigned lane | Dated nodes outside every storyline get a neutral gray lane so the timeline shows every dated node in the workspace |
| Marks colored by node, lanes by storyline | Color follows the entity; node colors are solidified from their canvas background tints. Uncolored storylines get a stable hue from a colorblind-validated palette |
| One hover tool | Beads drive the canvas's own hover tooltip through the shared external-hover events; no second preview implementation |

### Wikilink Sync Strategy

Wikilink edges are maintained incrementally. Each node stores the content hash it was last wikilink-synced at (`wikilink_synced_hash`); the full sync pass on startup and workspace switch skips every node whose hash is unchanged, touching neither the filesystem nor the edge table for them. Links whose target does not exist yet are recorded in `pending_wikilinks` (source node, normalized target key) and resolved the moment a node with a matching title or path is created or renamed — so a dangling `[[link]]` becomes an edge without waiting for a full re-scan. The file watcher remains the primary mechanism for reacting to file edits; the full pass is a safety net that is now cheap when nothing changed.

### Open Knowledge Format (OKF)

Nodus interoperates with Google Cloud's Open Knowledge Format (OKF v0.2), the Markdown-plus-frontmatter spec for agent-readable knowledge bundles:

- **Bundle export:** A workspace exports to an OKF bundle — concept documents with `type`/`title`/`tags`/`generated` frontmatter grouped by node type, a root `index.md` with `okf_version: "0.2"`, and wikilinks rewritten as bundle-relative Markdown links. The source workspace and vault are untouched.
- **New files:** Note files that Nodus itself creates carry OKF frontmatter, so vaults grown inside Nodus converge toward OKF conformance without rewriting pre-existing user files.
- **Both agent surfaces state the format.** The in-app agent's prompt and the MCP server's tool documentation name OKF, because a model that does not know the target format writes content that has to be corrected afterwards. Naming it once, in the same words on both surfaces, is what keeps the two from drifting.
- **Backfill:** existing vault files that lack frontmatter can be brought to OKF in place. The operation adds a frontmatter block and never touches the body, so wikilinks and prose survive unchanged - the Obsidian bridge is a pillar, and OKF is a specification of Markdown with frontmatter, not a replacement for it. A file that already has a frontmatter block is left alone rather than merged into, because merging risks losing fields the user set by hand.

---

## Rendering: Markdown + Typst

### The "LaTeX-to-Typst" Migration

Users are desperate to escape LaTeX's 90-second compile times.

| Aspect | LaTeX (1984) | Typst (2023) |
|--------|--------------|--------------|
| Compile | 30-90 seconds | Sub-second |
| Syntax | `\begin{equation}` | `$ x^2 $` |
| Debug | Cryptic errors | Clear messages |
| Setup | 2GB TeX Live | Few MB WASM |

### Implementation

**Markdown** for prose (GFM standard)
**Typst** for math and export (WASM in-app)

```markdown
# Research Note

The integral is: $ integral_a^b f(x) dif x $

```typst
#table(
  columns: (1fr, 1fr),
  [Variable], [Value],
  [Alpha], [0.5],
)
```
```

### Streaming responses

**Required behavior:** A response that arrives as one buffered body is indistinguishable from a stalled connection while the model is still generating, and gateways cut it. Streaming keeps bytes flowing.

- Generation requests ask the provider to stream, and the backend forwards each chunk to the interface as it arrives rather than accumulating the whole body.
- Chat requests with tools, which is every request an agent run makes, stream as well. Only generation streamed at first, so the agent's requests still arrived as one body: an agent that had searched the notes and read the one it needed then asked for the answer, and the gateway in front of the model gave up on that buffered answer with a 504 while the two shorter requests before it had gone through. A streamed tool call arrives as fragments, one per delta, each carrying the index of the call it belongs to; the fragments are joined by index into whole calls, so a call whose name arrives in one delta and whose arguments arrive over the next twenty is one call.
- A provider or endpoint that does not stream still works: the response is read whole, as before.
- There is no streaming switch in the settings. One existed, and saved a value that no provider read, so it promised control over something it did not touch.
- A stream that ends mid-message is an error, not a short answer. Silently returning a truncated generation would corrupt the text it was cleaning. This holds for chat requests too: an OpenAI-compatible chat reply cut short was returned as complete, so the agent acted on partial text or on a tool call with half its arguments, and the retry never saw an error. For Ollama, a stream is complete only once its done line arrives, an error line in the stream fails the request with that error, and a last line without a trailing newline is still read. It read only the text of each line, so a generation that failed or was cut was returned as a successful answer.
- A tool call in the history is sent to Ollama with its arguments as an object. The agent keeps them as a JSON string, as OpenAI sends them, and Ollama's chat API refused the second request of a tool loop because of it.

### Localisation

The application ships five locales. Every user-facing string comes from a locale file, and every locale carries every key.

Two failures were possible and both happened. A key added only to `en.json` falls back to English silently, so 29 strings - the whole MCP settings panel among them - appeared in English to anyone using another locale with nothing to indicate a translation was missing. And a component with no `useI18n` at all cannot be translated whatever the locale files contain: the canvas context menu, the reader footer, the entity sidebar and four more were written entirely in literal English.

A gate holds the first: every locale has every key English has, no locale carries a key English lacks, and no translation is an empty string. Product names and language names in a picker stay untranslated, because that is what they are called in every locale.

### Removing dead code

Nothing is exported that nobody imports. Two shapes count as dead: a value referenced from nowhere at all, and a value exported while only its own file uses it. Both make a reader believe an interface exists, and both are how a fix comes to be applied to something nothing reaches.

Types are exempt. An exported type describes a module's shape and is worth declaring whether or not another file names it.

A function that only a test names is not dead: testing a unit directly through its export is how it should be tested, and forcing the test through a wrapper to satisfy this rule would be worse. The gate checks references from any file, tests included.

### One rule, one place

A rule is written once. Where the same rule existed in several places, the defect was always the same: a fix landed in some copies and not others.

- The frontmatter check existed three times, and one copy did not recognise CRLF.
- The availability probe existed four times, and three asked the wrong endpoint.
- The trash move existed three times, and the copies disagreed on what a failure means.
- The hidden-entry filter existed twice, and one did not exempt the vault root.
- The storyline duplicate guard existed three times, and all three ignored the storyline.

A review reads files one at a time, so it finds instances and not the class: seeing that two functions should be one requires holding both at once. Two gates do that instead. No two functions may share a body, and no exported name may carry more than one implementation - an exported name is a contract, while a local handler may share an ordinary name like `run` or `animate` without meaning anything.

### Lookups that cannot be made

An outside service that could not be reached has not answered. Every lookup keeps the two apart:

- A negative answer is a value. `null` from a paper lookup means the service says no such paper exists; an empty list means it says there are no references; an empty set of library identifiers means the library was read and holds none.
- An inability to ask throws. The caller then decides what to do, instead of receiving a value that reads as a successful negative.

Two consequences this prevents. Duplicate checking against a library that could not be read reported "no duplicates" and created them. A citation lookup during an outage recorded a paper as citing nothing, which is a claim about the paper rather than about the network.

A partial result is treated the same way: a paged lookup whose later page fails throws rather than returning the pages gathered so far, because a partial list cannot be told from a complete one.

### A batch that ends before the request times out

**Required behavior:** A batch request answers within the server's request timeout, and what it reports is what happened. A batch of 19 node bodies outran the server's 30 second timeout: the client was told the request timed out while the app went on writing, so the result was unknown until the client diffed a fresh listing.

- `batch_update_nodes` works through its items in order and stops starting new ones once a time budget below the server's timeout is used up. The item in progress is finished, never abandoned.
- The result lists the ids not attempted under `not_attempted`, beside the counts of updated and failed items and the per-item errors, so the client knows exactly which items to resend. `success` is true only when every item was attempted and none failed.
- The budget is bound to the server's timeout by a gate, so lengthening one without the other fails a test. Nothing writes after the response has been sent.

### Reporting MCP server failures

Starting the MCP server can fail for an ordinary reason: the port is already in use. The settings panel says so, and the stored "enabled" flag records what the user asked for and got, so a failed start is not retried on the next launch.

Three things had to be true before any of that could happen, and none were:

- The panel's `error` was a computed returning `null`, so the error row could never render.
- `toggleServer` awaited the start with no catch, so a failure surfaced only as an unhandled rejection.
- The error row sat inside the "server is running" block, which is never true when a start fails.

### Stopping the server

Stopping reports success when the server has stopped, not when it has been asked to stop.

The command sent on the shutdown channel and returned, while the flags that say whether a server runs, and on which port, were cleared later by the task that observes that message. A status read straight afterwards still reported the old port as running. A start issued straight afterwards, which is what a toggle off and on does, was refused as "already running" by a server that was already shutting down, and the settings panel then believed a server was up that had just gone.

### Provider status

**Required behavior:** The status light beside a provider must report whether the application can get an answer from it, because that is the only thing the user consults it for. Probing a different endpoint from the one the work uses - a model listing rather than a completion - reports a route that can succeed while every real request fails on authorisation, gateway routing or timeout, and a green light next to a failing provider is worse than no light at all.

- Availability is tested with a minimal request of the same kind the application makes: the completions endpoint, one token.
- A provider that answers is online. A provider that refuses, times out, or cannot be reached is offline, whatever its model listing does.
- The reason a check failed is kept and shown, since "cannot be reached" and "refused the key" call for different fixes from the user.

Every provider answers the question the same way, through one shared probe:

- The endpoint is the one used for work, with the **configured** model. A model listing answers whenever the server is up, including when the configured model was never pulled or the account cannot reach it. Probing a hardcoded model tests something the user never chose.
- Any failing status means unavailable. Reading "any status other than 401" as online showed green beside a model that answered nothing.
- The reason is recorded on the provider and declared on the interface, because "could not be reached", "refused the key" and "no such model" call for different fixes. Reaching into one implementation's field with a cast left the other three reporting nothing.

### Sending a test message

**Required behavior:** The status light says whether the provider accepts a one-token request. It cannot say whether the provider can finish a written answer, which is what every agent run needs, and a provider that passes the probe but cuts every answer is found only by running the agent and reading its failure. The AI settings offer a test message: a real prompt, sent the way the agent sends its work, with the reply and its timing shown in place.

- The panel holds an editable prompt with a default that asks for one short sentence, and a button that sends it. One request is in flight at a time; the button is disabled while it runs.
- The request goes through the queue to the configured provider, streamed, with the same retries as agent work. What the test measures is what the agent gets.
- The panel shows the reply as it streams in, then the time to the first byte, the total time, and the length of the reply in characters. Time to first byte separates a model that is slow to start from one that is slow to write, which call for different fixes.
- A failure shows the message the agent would have shown, including the attempt count and elapsed time, so a provider that cannot finish a sentence is diagnosed here rather than in a run.
- Progress is reported by every streaming provider. Only Ollama reported it; the OpenAI-compatible provider streamed but told the caller nothing until the end, so a test could not have timed its first byte.

### PDF text cleanup

**Required behavior:** Cleaning up extracted PDF text is a long generation - the model rewrites everything it is sent - and a request whose response takes minutes is cut by the idle timeout of any gateway between the application and the model. The failure looks like an unreachable endpoint while the endpoint is answering other requests in milliseconds.

- Responses are streamed. Tokens arriving continuously keep the connection active, so a generation of any length cannot be mistaken for an idle connection and cut. This is the fix; section size only limits how much is lost when something else fails.
- Text is cleaned in sections small enough that a lost section costs little, rather than in the largest sections the context window allows.
- A section the model does not return is imported as extracted; the sections around it keep their cleanup. Cleanup improves the text, so losing it must never cost the text itself.
- The node says how many sections were imported as extracted, and why, so the result is not silently worse than it looks.

### Reading files the user dropped

**Required behavior:** Commands that read a file refuse paths outside a workspace vault, so that a path invented by an agent or arriving over the MCP connection cannot read arbitrary disk. A file the user drags onto the window is the opposite case: they chose it themselves, and the files worth dropping - a paper in Downloads, a PDF in Zotero's storage - are almost never inside a vault.

- A path the user dropped on the window is readable for the rest of the session, whether or not it lies in a vault.
- The grant comes from the operating system's drop event as the backend receives it, never from a path handed over by the interface. A caller that can name a path could otherwise grant itself access to it, which is the check this guard exists to make.
- Everything else is unchanged: a path that was neither dropped nor inside a vault is still refused.

### File paths across platforms

**Required behavior:** Windows separates path components with a backslash, macOS and Linux with a forward slash. Code that splits on `/` alone turns a dropped `C:\\Users\\dana\\paper.pdf` into a node titled with its whole path. One helper extracts the file name, and it accepts both separators. A gate test fails on any source that splits a path on `/` alone, and on any multi-select or modifier check that accepts `metaKey` without `ctrlKey`: the Command key does not exist on Windows or Linux, so a Command-only check is a feature those users cannot reach.

### Drop position

**Required behavior:** A file dropped on the canvas lands where the cursor released it. The drop event's position arrives in physical pixels on Windows and Linux but in logical pixels on macOS, while the canvas works in logical pixels throughout. Dividing by the display scale factor on macOS therefore halves the coordinates and places the node up and left of the cursor on any HiDPI display. The conversion is platform-aware and covered by unit tests per platform.

### The window behind another window

**Required behavior:** Coming back to Nodus after time in another app feels the same as never having left: the first scroll, hover or click answers at once.

**Why it did not:** On macOS, WebKit counts a window that another window covers as an invisible one. For an invisible page it stops animation frames, throttles timers to once a second or slower and, because the window is not the active one either, drops the activity that keeps its web process out of App Nap. The process is then run at low priority with its timers coalesced, and the canvas it holds is stale. The first interaction after coming back paid for all of it at once: a second or two of lag, then everything normal, which read as the app "falling asleep". Linux WebKit has no occlusion detection and does not show it.

**What is done:** The web view is told not to treat occlusion as invisibility, so a covered window stays live; the web process is told not to suppress itself on account of page visibility, which also covers a minimised window and one on another Space; and the app's own process opts out of App Nap in its `Info.plist`. Both WebKit switches are WebKit's own preferences, set once at startup on the macOS build only. The cost is that Nodus, with nothing animating while it is covered, is allowed to keep the little it does.

### PDF as a graph

**Required behavior:** A paper is already a structure - sections, an argument, a bibliography - and flattening it into one node discards exactly what a graph tool is for. Dropping a PDF offers a choice of how it lands:

| Mode | What is built | Needs |
|------|---------------|-------|
| Single node | The whole document in one node, as before | Nothing |
| Section graph | One node per top-level section - headings deeper than two levels fold into their parent's node, so a paper becomes its chapters, not every sub-subsection - edges following the document tree, each tagged with the paper's title | Nothing - structural, deterministic |
| + References | Entries in the references section become citation nodes with `cites` edges from the paper | Nothing to parse; a lookup service to verify |
| + Semantic graph | An LLM pass per section extracts claims and findings as nodes with typed edges (`supports`, `contradicts`, `related`) | The configured language model |

- The section graph and references never depend on the LLM: they must work offline and when the model is down.
- No text of the document is lost on the way to the section graph. Text before the first heading, such as an abstract under an unmarked title, opens the first section's node. A section deeper than two levels with no section above it to fold into becomes a node itself. Both were dropped: a document whose headings all start at `###` produced no section node.
- **Verification states are three, not two.** A parsed reference checked against the lookup service is `verified` (found), `not_found` (the service answered and has no match), or `not_checked` (the service could not be reached). An outage must never mark a reference as missing: someone else's downtime must not invalidate the user's bibliography. The state is stored in the citation node's frontmatter and shown on the node.
- References with a DOI are checked by DOI; those without are matched by title. A title match below the service's own confidence is `not_found`, not a guess.
- **Zotero is opt-in per import.** When the Zotero integration is configured, the import dialog offers to add the extracted references to Zotero; nothing is written without that choice. Verified references carry their resolved DOI into Zotero.
- The semantic graph is a choice in the same dialog, never a default: it spends model time and its quality depends on the model. Sections whose extraction fails are skipped with a notice, and the structural graph is never held up by it.

### PDF highlights as nodes

**Required behavior:** A researcher's reading already happened somewhere else. The highlights in a PDF are the parts they judged worth keeping, so re-typing them onto the canvas is work they have already done once.

- Dropping a PDF that carries highlights offers them for import instead of importing them silently. Which passages are worth a node is the reader's judgement, not the application's.
- Each imported highlight becomes a node holding the highlighted passage and the reader's own comment if there is one, linked to the node created for the source document. The link is what makes the passage traceable back to what it came from.
- Highlight colour is carried onto the node, because readers who colour-code assign meaning to the colours.
- Import is additive: a highlight that has already been imported is not imported twice.
- A highlight is recognised by a key of file name, page and the first 120 characters of its passage, trimmed after the cut, stored in the node's frontmatter as `source_highlight`, a double-quoted YAML string. Trimmed before the cut, a passage cut at a space gave a key the stored, trimmed one never matched, and the highlight was imported again on every drop. Unquoted, a passage holding `: ` or ` #` gave frontmatter YAML readers such as Obsidian read wrongly. Keys stored unquoted by earlier versions are still recognised.

**Known limitation:** a highlight can only be imported when the PDF stores the highlighted text with the annotation, which annotators such as Zotero and Acrobat do and some, notably macOS Preview, do not. Recovering the text for the rest means locating it geometrically in the page content stream, which is not implemented. Highlights whose text cannot be recovered are reported as such rather than imported as empty nodes.

### Printing the canvas

**Required behavior:** "Print to PDF" prints the canvas as the canvas draws it. From the canvas controls it prints every card the canvas draws (a collapsed tag's notes stay folded away), whatever is selected, and not merely the cards on screen; from a card's context menu it prints the cards that menu acts on. An earlier version drew its own picture with Typst: content as plain text in a serif face and every edge a straight line, so the page did not show what the user saw.

- The cards are the canvas's own card component, at their stored position and size, with the content the card shows: the same rendered Markdown, math, diagrams, colours and typeface, clipped where the card clips it.
- The page shows the level of detail the canvas shows at its current zoom, so what is seen is what is printed: zoomed in, full cards with their content; zoomed out past the semantic zoom threshold, title-only cards with the title fitted to the card. Which edge labels show is the canvas's at that zoom. Between cards, lines are drawn at their widths at 100 % zoom, 2 px card borders and 1.5 px edges with their arrowheads: the canvas widens them as it zooms out, so they stay that thick on screen, and the page, drawn at full size, showed them several times too thick. In bubble mode the page is bubbles too: each card a circle with the canvas's radius, fill and outline, each edge a straight line between centres, drawn as vector shapes. The circles' sizes and their lines are the canvas's at that zoom, since the canvas sizes them for the screen (a circle never under 4 screen px), and drawn at another scale the picture would no longer be the one seen. The page always holds all printed cards, whatever part of the canvas is on screen. The level of detail is taken from the canvas at the moment Print or Export is chosen: a change of zoom while the page is laid out, captured or saved does not change it.
- The edges are routed by the canvas's own routing, in card mode, over the printed cards, and drawn by the canvas's edge layer in the canvas's edge style, with the same colours, arrowheads and labels. An edge with an end that is not printed is left out, since it would point at nothing.
- The highlighting the canvas shows when Print or Export is chosen is printed with it, taken at that moment like the level of detail: the selected and hovered cards outlined, their neighbours marked, the edges at them lit and the other edges dimmed, and in bubble mode the canvas's rings around those circles. Bubbles are highlighted by the same rules on the canvas and on the page (`bubbleLook` and `bubbleEdgeLook` in `bubbleRadius.ts`). No grid, panel, popup or other overlay is printed. The colours are those of the active theme.
- The cards and edges printed are a copy taken when Print or Export is chosen, so the page does not follow later changes to the canvas and costs nothing while it waits. An export releases its copy once it is saved. A print keeps its copy until the next Print or Export, because on macOS the print sheet returns at once and lays the page out afterwards. The layer read the live store and was never released, so after the first print it kept every printed card in the DOM and re-routed their edges on every change for the rest of the session.
- The printed cards do not fade in, and are not given compositing layers of their own. The canvas fades a card in from transparent when it appears, and the printed cards appear the moment the page is printed, out of sight, where WebKit may hold an animation still.
- The page's box is set by the stylesheet alone: the paper when printing, the window when exporting. Its size was once written on the element from the drawing's size, which outranked both, so the drawing was never scaled: printing on paper cut it off after the first sheet.
- One page, sized to the bounding box of the printed cards plus a 40 px margin, with one canvas unit as one CSS pixel. A fixed paper size would shrink a large graph until nothing could be read.
- Where the print dialog prints on its own paper size instead (macOS ignores a page size set by the page), the whole drawing is scaled down to fit that paper, keeping its proportions and staying vector. The page is one SVG drawing with the cards and edges inside it, which the paper scales; laid out at the paper's size directly, everything beyond the first sheet was cut off.
- The page is handed to the system's print dialog (the webview's print), where "Save as PDF" produces a vector PDF: text stays sharp and can be searched and copied.
- The printed page is a layer of its own, kept off screen and laid out at full size, so diagrams measure their text as they do on the canvas. When printing, everything else in the window is hidden.
- The action is in the context menu of a card, for the cards the menu acts on, and in the canvas controls, for all cards. The controls once printed the selection when there was one; a card is often selected only to read it, and the page then held that one card.

### Exporting the canvas as PNG or PDF

**Required behavior:** "Export as PNG" and "Export as PDF" save the drawing that "Print to PDF" prints (same cards, edges and rules as above) straight to a file, with no print dialog and no paper. A PNG is for slides, chats and documents that take a picture; the PDF is the drawing as vector.

- The web view captures the drawing itself, with WebKit's snapshot for the PNG and its PDF capture for the PDF, so the file holds what the web view paints, the cards' HTML included. Drawing the page into a browser canvas cannot work: WebKit marks a canvas that has drawn an SVG with HTML inside it as tainted and refuses to export it.
- The web view captures only what is inside the window. For the capture, the drawing is shown over the whole window on the canvas background, scaled to fit it, centred, with its proportions kept. It stays there while the save dialog is open, as the picture being saved, and is removed when the dialog closes.
- On screen the drawing is scaled by a CSS transform, not by the SVG viewBox that fits it to paper: in the window, WebKit did not apply the viewBox scale to the cards and edges inside the SVG, and both exports showed a magnified part of the graph.
- The PNG has two pixels per canvas unit, so text is as sharp as on a high-density screen at 100 % zoom. A drawing whose longer side would exceed 8192 pixels is reduced to 8192, which keeps the image within what WebKit and image viewers handle. WebKit paints the snapshot at that resolution; it does not enlarge the window's pixels.
- The PDF holds one page with the drawing's proportions, its size that of the drawing as fitted in the window. Being vector, it scales without loss, and its text can be searched and copied.
- The backend opens the save dialog and writes the file, as for document export: the path is never named by the interface.
- macOS only. Windows (WebView2) and Linux (WebKitGTK) have capture interfaces of their own that are not connected yet; there the two items are not shown. Print to PDF works everywhere.
- The actions are where Print to PDF is: in the context menu of a card and in the canvas controls.

### Document export

**Required behavior:** Everything in Nodus moves thinking onto the canvas; export is the only path that takes finished work back off it. Without it a completed argument has to be retyped somewhere else to become a document, which is where the tool stops being useful and the user goes back to a word processor.

Two formats, one code path: the Typst source is generated first and PDF is that source compiled by the Typst compiler in the backend, the one that renders math, with the fonts it bundles. The compiler that runs in the web view is not used for PDF: it could not be loaded there, and it fetches its fonts from a content delivery network that the application's content security policy does not allow and an offline machine cannot reach, so every PDF export failed. A test that replaced the compiler with a stub reported it as working; the backend compiler is tested on real source.

| Format | Purpose |
|--------|---------|
| PDF | A finished document to send or submit |
| Typst source | A starting point to keep editing outside Nodus |

Scope is whatever the user is looking at when they ask:

- **A storyline** exports in storyline order. The sequence is the argument the user built; reordering it by canvas geometry would destroy the one thing that makes a storyline a document.
- **A selection** exports in reading order - top to bottom, left to right - because a loose set of nodes has no order of its own.

Note text becomes Typst markup, and Typst markup is code: `#` starts an expression, `<` a label and `@` a reference. The text is therefore converted, not copied. The frontmatter block at the start of a note is metadata and is left out. In the text, `#`, `<` and `@` are escaped, so a `#tag`, an e-mail address or an angle-bracketed word prints as written. Code spans, code blocks and `$` math pass through unchanged, and the Markdown structure (headings, emphasis, links, quotes, lists, rules) is translated to its Typst form. Copied as it was, a note with a tag failed the compile on an unknown variable, its frontmatter was printed as text between two rules, and a note's text could call Typst functions, such as reading a file, in the backend compiler.

The export dialog collects title, author, paper size and whether to append the connections between exported nodes. The backend then opens the save dialog and writes the file, so the chosen path never round-trips through the interface: a path the interface names is not a path the user chose, and only the second may be written to. This mirrors how dropped files are granted for reading - from the operating system's own event rather than a caller-supplied string. Compilation failures are reported in the dialog; a PDF that failed to compile must never be written as an empty or partial file.

### "Modernize My Math" Import

On Obsidian import:
- Detect LaTeX math (`$\frac{a}{b}$`)
- Offer to convert to Typst syntax
- Immediate visual improvement

---

## UX: The Canvas

### The "Living Documentation" Experience

Everything is a node. Nodes can be:
- Text (Markdown)
- Math (Typst)
- Citation (from Zotero)
- PDF highlight
- Image
- Task
- Person

All nodes:
- Exist on the same canvas
- Can be connected with visual arrows
- Can be grouped by tags
- Are editable in place

### Editing Philosophy: "Inline-First, Modal-Second"

Users want the node on the canvas to be the "source of truth." They dislike clicking a node and having a sidebar that feels like a different app.

**Principle:** The ability to double-click a node and start typing immediately *inside* that box, with the box expanding to fit text.

**The Hybrid Sweet Spot:**
- **Inline editing** for content (the default)
- **Modal/sidebar** only for metadata (tags, properties, file path) or long-form writing (>500 words)

### Node Interaction States

| State | User Action | System Response |
|-------|-------------|-----------------|
| **Idle** | Click node | Highlight node, show contextual toolbar (color, link, edit) |
| **Quick Edit** | Double-click | Enable inline `textarea` within the canvas node |
| **Long Edit** | `Cmd/Ctrl + Enter` | Open note in modal/pane for distraction-free writing |
| **Connect** | Drag from edge | Draw connection line to target node |
| **Move** | Drag node | Update canvas_x, canvas_y in real-time |

### Live preview editing

**Required behavior:** A note is edited where it is read. The fullscreen editor opened in a rendered reading mode and switched to a split view to edit, with the Markdown source on the left and its rendering on the right, so every change meant switching modes and reading the text in two places (#58).

The editor is a live preview: the text being edited stays the Markdown itself, and the editor draws it rendered in place.

- Headings, emphasis, inline code, links, wikilinks, tags, lists, task lists, block quotes and horizontal rules are shown rendered. Their syntax characters (`#`, `**`, `[[ ]]` and so on) are hidden except on the lines holding the cursor or a selection, which show their source so it can be edited exactly.
- Typst math, Mermaid diagrams, tables and images are shown as blocks rendered as the preview renders them. Moving the cursor into such a block, by clicking it or with the arrow keys, shows its source; leaving it renders it again.
- A task list's checkbox toggles with a click, which edits `[ ]` to `[x]` and back.
- Cmd/Ctrl-click follows a link: a wikilink opens its node in the editor, a URL opens in the browser. A plain click places the cursor, so the text of a link can be edited.
- **Linking while typing (required behavior):** typing `[[` opens a list of nodes, and the typing stays in the note. The list is filtered by what follows the `[[`. Up and Down move the highlight, and Enter or Tab writes the highlighted node's link, `[[title]]`. When no node has exactly the typed title, the list ends with **Create "title"**; it is highlighted when nothing else matches, so `[[new note` followed by Enter creates the note and writes `[[new note]]`. A created note is placed beside the note being edited, in its workspace, and the link connects them as any wikilink does. Typing `]]` yourself, or Escape, closes the list and leaves the text as typed. This holds in every editor - the fullscreen editor, a card, the reader and the preview panel - in live preview and in source mode alike. The picker used to take the keyboard into a search box of its own: what was typed next never reached the note, and with creation switched off a title no node had could not be linked from it.
- The frontmatter is not shown; it is edited through the editor's fields (title, dates), as now.
- The text is never converted. What is saved is exactly what was typed, so a file changes only where the user changed it. An editor that edits a document model and writes Markdown back from it normalizes list markers, emphasis characters, escaping and tables, which an Obsidian user would see as edits nobody made.
- Undo, the save debounce, file locking, node history and the reconciliation with an outside change to the file behave as in the source editor: both edit the same text through the same store path.
- Source mode remains. A toggle in the editor switches between live preview and Markdown source, and Settings sets which one opens; live preview is the default.

The editor is built on CodeMirror 6, which keeps the document as text and draws decorations over it, the approach Obsidian's live preview takes.

Rollout, one beta each:

1. The fullscreen editor: one live preview pane replaces the reading mode and the split view. Source mode is the split view as it is now.
2. The card on the canvas: a double-click edits the card in live preview, in place. The card follows the Settings choice and has no toggle of its own, since a card has no room for one. Its keys stay as they were: Escape and Cmd/Ctrl+Enter save and close, Cmd/Ctrl+F searches the card's text and selects each match in the editor, and the wheel scrolls a card's text before it pans the canvas. Moving focus out of the card saves it; focus moving within the editor does not.
3. The storyline reader and the preview panel, with the same editor component. Both follow the Settings choice and keep their keys and controls: the reader saves on Cmd/Ctrl+Enter or on clicking away and cancels on Escape; the preview panel keeps its Save and Cancel buttons and the `[[` node picker. The reader edits the whole note but, as everywhere, the frontmatter is kept out of the editor and put back unchanged.

### Semantic Zooming

**Problem:** 500+ nodes become "dust" when zoomed out.

**Solution:**
- Zoom out: Nodes aggregate into clusters, show only titles
- Zoom in: Content reveals, full editing mode

**Edge label sizing (required behavior):** Edge labels are rendered in canvas
coordinates inside the zoom-scaled layer, so a fixed canvas font shrinks as the
user zooms out and grows as they zoom in. To keep labels legible, the rendered
font is counter-scaled by `1/zoom` so labels hold a roughly constant on-screen
size. The divisor is clamped to a 0.2–3× zoom window so labels neither balloon
when zoomed far out nor collapse when zoomed far in; the base size still comes
from the user's `edgeLabelSize` canvas setting.

**Edge label zoom threshold (required behavior):** Analogous to the semantic
zoom threshold for node content, edge labels have their own zoom threshold.
When the viewport zoom is below the threshold, edge labels are not rendered;
at or above it, they render normally. Because labels are counter-scaled, they
would otherwise stay full-size while nodes collapse, dominating the zoomed-out
view. The threshold is a display setting (`edgeLabelZoomThreshold`, range 0–1,
default 0.5) configurable via a slider in Settings > Appearance next to the
semantic zoom threshold; setting it to 0 keeps labels visible at every zoom
level.

**Hover tooltip visibility (required behavior):** The tooltip appears exactly when the hovered card does not show its content: below the semantic zoom threshold, where cards collapse to titles, or in dense mode. It reads the same collapse state as the cards, so the two cannot disagree. A fixed limit of 50% zoom had been used instead, so a threshold set to 100% collapsed cards at 80% zoom while hovering them showed nothing. With the threshold at 0, cards never collapse and the tooltip appears only in dense mode.

**Hover tooltip content (required behavior):** Hovering a node while zoomed out, or a bead on a timeline, opens a tooltip with the node's title, its edge counts and the start of the note. The note is shown as rendered Markdown, and its vertical spacing comes only from the block margins the tooltip defines for paragraphs, headings and lists. Line breaks in the rendered HTML are not content: the renderer emits one between every pair of block elements, and a container that preserves whitespace turns each into an empty line, which enlarged every gap and reduced how much of the note fits in the tooltip's fixed height. Whitespace is preserved only in the plain-text fallback shown when no rendered content exists, where line breaks are the only structure the text has. The tooltip is styled in its component alone; a gate test fails if another stylesheet declares rules for the tooltip's own elements or if the rendered-content container preserves whitespace.

**Pan and zoom cost (required behavior):** Panning and zooming change the viewport on every frame, and the culling result feeds everything downstream - the rendered node list and all edge styling. The culled result therefore keeps its identity while the same nodes are on screen: a frame that moves the viewport a few pixels returns the previous array and set, so no dependent recomputes. A new result is produced only when a node actually enters or leaves the viewport, or when the node set itself is replaced (new objects must never be served from the cache). Enforced by tests that pan without changing visibility and assert referential stability, on both the linear-scan and spatial-index paths.

**Panel sizing (required behavior):** Every panel the user can resize uses one composable, so the drag behaviour, clamping and persistence cannot drift between them: the storyline overview (width), the agent panel (width) and the timelines sheet (height). Each grows in the direction that points away from its edge - a right-hand panel widens as its separator is dragged left, a bottom sheet grows taller as it is dragged up - within a clamped range, and the chosen size is stored per panel and restored on the next launch. The timelines sheet keeps sizing itself to its lane count until the user drags it, after which their height wins. While a separator is being dragged the panel's own slide transition is suspended, for the same reason the canvas overlays suspend theirs: a transition lags behind the pointer.

**Tooltip placement (required behavior):** A tooltip is placed by measuring, never by a rule written per container. The previous approach - a default direction plus an override for each edge-anchored container - required whoever added a control to predict whether its label would fit, and every container that nobody thought about clipped its tooltips at the window edge. That is a defect the mechanism produces, not one its users forget to prevent.

- One tooltip element for the whole application, positioned from the trigger's measured rectangle and its own measured size.
- The preferred side is below the trigger; when the tooltip would leave the viewport it flips to the opposite side, and if neither side fits it is clamped to stay fully inside. Placement therefore cannot depend on which container the trigger happens to sit in.
- An element may request a preferred side, but the request is honoured only when the result stays on screen. A preference that would clip is overruled.
- Tooltip text always comes from the locale files - a literal string cannot be translated.
- Gate tests hold both rules: the placement function must return a rectangle inside the viewport for a trigger at any position including every corner, and no stylesheet may position a tooltip through a `[data-tooltip]` pseudo-element again.

### Canvas Features

- Infinite pan/zoom
- Manual node positioning (drag to place)
- Double-click canvas → create node
- Double-click node → inline edit
- Drag between nodes → create connection
- Node auto-resizes to fit content
- **Multi-directional resize:** All edges and corners (8 handles)
- Minimap navigation (tucked into the canvas's top-right corner)
- **Undo/Redo system:** Full support including node deletion with edge restoration
- **Cmd/Ctrl+Click:** Zoom-to-fit on specific node (auto-scales based on node size)
- **External links:** Open in default system browser
- **Context menu:** Right-click for node actions (fit, storyline, send to workspace, delete)
- **Copy/Paste nodes:** Cmd+C/Cmd+V to copy and paste nodes (preserves layout)
- **File drop import:** Drag files directly onto canvas (see File Drop Import below)

**Canvas overlays and the storyline panel (required behavior):** Overlays anchored to the canvas's right edge (minimap, zoom controls) are offset by `--canvas-right-inset`, the width of whatever storyline layer covers the canvas, so they stay beside it instead of underneath it. That offset animates on the shared step easing when a layer opens or closes by an edge step, but the animation must be suppressed while the user drags the panel's separator: a transition makes every overlay lag behind the pointer and rubber-band after the drag stops. The panel exposes its drag state, App publishes it as `--inset-duration` (`0s` while resizing), and every overlay that reads `--canvas-right-inset` must time its transition with that variable - enforced by a gate test that scans the stylesheets.

### File Drop Import

Drag and drop files directly onto the canvas to import them. Supported formats:

| Format | Extension | Import Behavior |
|--------|-----------|-----------------|
| **PDF** | `.pdf` | Extract text, clean up with AI, create note node(s) |
| **Markdown** | `.md` | Create note node with content |
| **BibTeX** | `.bib` | Parse citations, create citation nodes |
| **CSL-JSON** | `.json` | Parse citations, create citation nodes (Zotero export) |
| **Ontology** | `.ttl`, `.rdf`, `.owl`, `.jsonld` | Import RDF graph as nodes and edges |

**PDF Import:**
- Extracts text from PDF using Rust backend
- Splits long documents into multiple connected nodes
- AI cleanup: fixes OCR errors, rejoins broken paragraphs, formats as markdown
- Shows progress indicator during processing

**Ontology Import:**
- When ontology files are dropped, a modal appears with options:
  - Create nodes for classes
  - Create nodes for individuals/instances
- Nodes are auto-laid out after import
- RDF properties become edges between nodes

**Ontologies split across files:** An ontology is often published as several files that refer to each other's classes (OBOE: `oboe-core`, `oboe-characteristics`, `oboe-standards`). Importing them one at a time must give the same graph as importing them together.

- A relation's ends are looked up in the import and among the nodes already in the workspace, matched by the URI each class or individual note records. A `subClassOf` from a class in this file to a class imported earlier becomes an edge.
- A relation whose end is not in the workspace yet is kept as pending for that workspace, and becomes an edge when a later import brings that end in. Import order does not matter.
- A class or individual already in the workspace is not created again; re-importing a file adds only what is missing, and an edge that already exists is not duplicated. Re-importing is therefore how a workspace imported before this behaviour gets its missing edges.
- The importer skipped every relation whose end was outside the file being imported. Importing OBOE's three files separately left 266 `subClassOf` relations without an edge and 217 of the workspace's 299 nodes without any edge (measured 260930).

### Zotero Integration

Two methods for bringing citations in from Zotero:

**Method 1: File Drop (Export/Import)**
1. In Zotero: Right-click collection → Export Collection → CSL-JSON (Better BibTeX recommended)
2. Drop the `.json` file onto the Nodus canvas
3. If collection metadata detected, ImportOptionsModal appears and offers to tag the citations with the collection name
4. Citation nodes created in a grid

The dialog also offered "Import attached PDFs" and a grid or force-directed layout. The import read neither choice, so both were removed; attachments are not imported and the layout is always a grid.

**Method 2: Zotero Web API (Settings)**
1. Settings → Zotero → enter the Zotero user ID and an API key, then test the connection
2. Import one collection, or all items, into the open workspace as citation nodes
3. Selected citation nodes can be added to the library as new items ("Add to Zotero"); an item whose DOI is already there is skipped
4. The library browser (Settings > Citations > Library) searches the library, imports chosen items, and manages collections, tags, item fields and the trash

**Zotero connection state (required behavior):** Zotero counts as connected while a user id and an API key are both stored, and that state follows them as they change: entering both in Settings shows the Collections and Library sections at once, and clearing either hides them, as does every other place that offers a Zotero action. The state was derived from localStorage and a plain map of keys, which Vue does not track, so it was computed once when the panel opened and kept; the sections appeared only after Settings was closed and opened again. The stored keys and the user id are reactive for that reason.

Lists from the Web API are read page by page, 100 entries a request: the API returns 25 when no limit is given. Collections were read in one request, so a library with more than 25 collections showed only the first 25 in the settings, the library browser and the `zotero_list_collections` tool.

Every exchange is a single action: nothing is synchronised, so a change on one side does not reach the other. An existing Zotero item is changed only by an explicit edit, tag, collection or trash action, never as a side effect of importing or adding. Only the personal library is reached. The steps are in `features.md` > Zotero Integration.

**Zotero takes citation nodes (required behavior):** "Add to Zotero" accepts citation nodes and citation stubs, and nothing else: a note that mentions a DOI is a note, not a reference. The menu offers the action when the selection holds at least one such node and adds those; the tool names every other node it was given as not a citation node and adds the rest. The rule sits in the one function behind the menu action and both tools.

Until this rule the action took any node carrying a DOI, because the papers that "Fetch Citations" and "Fetch References" bring in from Semantic Scholar were created without a type and stored as notes. In the database the rule was measured on, 2080 nodes were such notes against 202 nodes of type citation, so restricting the action first would have refused nine in ten of the nodes it existed for. Fetched papers are therefore created as citation nodes, and a migration converts the existing ones: a note whose frontmatter carries `semantic_scholar_id`, a field only the Semantic Scholar import writes, becomes a citation node. Nothing else about the node changes, and none of the 2080 had a file, so no file is touched. The migration finds nothing to do on a later start.

**Adding to Zotero from an agent (required behavior):** The `add_to_zotero` tool takes node ids and adds each named node to the library as a new top-level item. It is the context-menu action under another name: both call one function, so their rules cannot differ. A node whose DOI is already in the library is skipped and counted as a duplicate, a node without content is skipped, nothing is added when the library cannot be read, and no existing item is changed or deleted. An id that names no node is reported in the result and affects nothing else. The tool returns the counts of added, duplicate and skipped nodes with any errors, and the app shows the toast the menu action shows, so an addition made by an agent is visible to the user. It needs an API key with write access. The tool exists on both agent surfaces: the MCP server, where a connection scoped to a workspace names nodes of that workspace, and the in-app agent in execute mode.

**Item type and link (required behavior):** A node added to Zotero becomes an item of the type named by its frontmatter `type` when that is a Zotero item type (`journalArticle`, `dataset`, `computerProgram`, `preprint`, `book`, and the rest of the Zotero schema); any other value, or none, gives `journalArticle`. A dataset therefore arrives as a dataset, not an article. The item is built from Zotero's template for that type (`GET /items/new?itemType=...`), so only fields the type has are sent: the authors take the type's primary creator role (a program's authors become `programmer`), the journal is sent only to a type with `publicationTitle`, and a DOI for a type without a `DOI` field is written to `extra` as `DOI: ...`, the form Zotero reads there. Zotero refuses an item with a field its type lacks, so sending the article fields to every type would fail for most of them. After the item is created, its key is written to the node's frontmatter as `zotero_key`, so the node is linked to the item exactly as an imported node is; the rest of the node is unchanged. A node that already carries a `zotero_key` naming an item in the library is counted as a duplicate, like a matching DOI. Until this rule every node became a `journalArticle` and the node kept no record of the item made from it.

**Importing is idempotent (required behavior):** Importing a collection, the whole library or chosen items creates a citation node only for an item whose key is on no node of the target workspace (`zotero_key`). An item already present is counted as already present and its node is left unchanged. The rule sits in the one import function behind the Settings buttons, the library browser and the `import_zotero_items` tool. Until this rule importing the same items twice created every node twice.

**Zotero library tools (required behavior):** The agent can read and manage the library, not only add to it. The tools exist on both agent surfaces, MCP server and in-app agent, and each calls the same function as the matching library browser action, so their rules cannot differ.

| Tool | Effect | Needs write access |
|------|--------|--------------------|
| `zotero_list_collections()` | Every collection: key, name, parent key | No |
| `zotero_search_items(query?, collection_key?, tag?, item_type?, trashed?, limit?, start?)` | Top-level items matching all given filters. `query` matches title, creators and year. Each result carries key, type, title, creators, date, DOI, URL, collections, tags, version, and `node_id`: the workspace node linked by `zotero_key`, or null. `limit` defaults to 25, at most 100; `start` pages | No |
| `zotero_get_item(key)` | All fields of one item, its tags, collections, version, and its child notes | No |
| `import_zotero_items(keys? \| collection_key?, x?, y?)` | Citation nodes for the named items, or for a collection, in the connection's workspace; items already present are skipped (see above) | No |
| `zotero_create_item(item_type, fields)` | A new top-level item of a Zotero item type, built from that type's template; `fields` uses Zotero field names (`title`, `creators`, `date`, `DOI`, `url`, `publisher`, `repository`, ...), and a field the type lacks is refused by Zotero and reported. Refused as a duplicate, naming the existing item, when its DOI is already in the library. Returns the new key | Yes |
| `add_to_zotero(node_ids)` | Items made from citation nodes (see above) | Yes |
| `zotero_update_item(key, fields, version?)` | Sets the given fields of an item; fields not named are unchanged. `version` is the item version the change is based on, as `zotero_get_item` returned it; without it the item is read first and its current version used | Yes |
| `zotero_add_tags(item_keys, tags)` / `zotero_remove_tags(item_keys, tags)` | Adds or removes tags, keeping the item's other tags | Yes |
| `zotero_create_collection(name, parent_key?)` | A new collection | Yes |
| `zotero_rename_collection(key, name?, parent_key?)` | Renames or moves a collection | Yes |
| `zotero_delete_collection(key)` | Deletes a collection and its subcollections; the items in it stay in the library | Yes |
| `zotero_add_to_collection(item_keys, collection_key)` / `zotero_remove_from_collection(item_keys, collection_key)` | Files items in a collection or takes them out; the items stay in the library | Yes |
| `zotero_add_note(item_key, text)` | A child note under an item; the text is stored as HTML paragraphs, one per blank-line-separated block | Yes |
| `zotero_trash_items(item_keys)` / `zotero_restore_items(item_keys)` | Moves items to the Zotero trash, or back out of it | Yes |

- **Reads follow Lookups that cannot be made.** A library that cannot be reached is an error naming the cause, never an empty result: an empty list means the library answered and holds no match.
- **A write never overwrites a concurrent change.** Every change to an existing item or collection is sent with the version it was read at (`If-Unmodified-Since-Version`). When Zotero reports that the item changed since (HTTP 412), the write is refused for that item and reported as a conflict; the client reads it again and retries. Every item tool reports per item key what was changed, what needed no change (a tag the item already has), what conflicted and what failed: `{changed, unchanged, conflicts, failed}`. A collection tool reports a conflict as an MCP error with the code -32002 (conflict), so a client can tell it from a failure without reading the message. Tags, collections and the trash flag are changed by reading the item and sending only the changed field with the version just read, so the window for a conflict is one request long.
- **Nothing is deleted permanently.** Items go to the trash, from which Zotero and `zotero_restore_items` recover them. Emptying the trash, deleting an item outright, and deleting attachments are not offered. Deleting a collection removes the grouping only.
- **Changes to the library do not reach nodes.** Editing an item does not rewrite the node linked to it, and editing a node does not change the item; both are single actions, as above.
- **Writes are visible to the user.** Every write, by an agent or from the library browser, shows a toast naming the action and the number of items it changed, as `add_to_zotero` does. All writes go through one module that the application creates with its toast function, so no write path can skip it.
- **In the in-app agent**, the read tools are offered in plan and execute mode, the write tools in execute mode only, because they change the user's library.
- **Not supported:** group libraries, attachments and file upload, saved searches, and full-text content. These need either a second library configuration or binary transfer, and are outside this feature.

**Library browser (required behavior):** Settings > Citations has a Library section that offers every tool above as a UI action, so no capability is reachable only by an agent. The list of items is filtered by a search box (title, creators, year), the selected collection, a tag and an item type, and can show the trash instead of the library. Each row shows title, creators, year and type, and marks items already linked to a node of the open workspace. Selecting rows enables: Import, Add to collection, Remove from collection, Add tag, Remove tag, Move to trash (Restore while the trash is shown). Opening one item shows its fields for editing, its child notes, and a field to add a note. "New item" opens a form with item type, title, creators, date, DOI and URL, and creates the item as `zotero_create_item` does. Collections are listed under their parents, indented, wherever one is chosen; a collection section offers New, Rename, Move and Delete. An opened item's creators are edited one per line (`Last, First`, or a single name such as an institution), each keeping the role its position had. Notes are shown as text, never rendered as HTML from the library. Each action reports its result in a toast, including conflicts and failures.

**Supported Formats:**
- CSL-JSON (Zotero native, Better BibTeX extended)
- BibTeX (.bib)

**Better BibTeX Extensions:**
- `citation-key` field for custom citation keys
- `collections` array for collection names
- `attachments` array for linked PDFs

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Delete` / `Backspace` | Delete selected nodes/edges |
| `L` | Force layout (D3-force) |
| `N` | Toggle neighborhood mode |
| `P` | Toggle physics mode |
| `F` | Fit to content |
| `Shift+R` | Reset all node sizes to default |
| `Shift+E` | Export graph as YAML (debug) |
| `Cmd/Ctrl+A` | Select all nodes |
| `Cmd/Ctrl+C` | Copy selected nodes as JSON |
| `Cmd/Ctrl+V` | Paste nodes from clipboard |
| `Ctrl+Shift+R` | Refresh workspace from files |

### Toolbar

**Required behavior:** No workspace name, however long, may push the toolbar's controls off screen.

- A `<select>` takes the intrinsic width of its widest option. A workspace named "Lorenz workshop - Beyond Models: Sustainable AI Infrastructure as a Scientific Instrument" stretched the selector across the toolbar and pushed the search box and the icons past the right edge of the window.
- The name is data, so no care in the markup prevents it: the control carries a maximum width. It still opens at full width when clicked, so long names stay readable where it matters.
- A menu opened from the toolbar lies above every panel on the canvas. The toolbar formed one layer at stacking level 100, so the workspace menu could rise no higher, and the node preview panel (level 2000) covered it where they overlapped. While a toolbar menu is open the toolbar is raised above the canvas panels and below the dialogs; it is not raised otherwise, because the full-window layers of the canvas, such as the context menu's click-catcher and the link picker, must keep covering it.
- The search box is centred in the window. The toolbar is a three-column grid whose two side columns share the remaining width equally; centred in the space between the left and right groups, as before, it sat off-centre by half the difference of their widths. Where the left group is wider than its share, its column grows and the search box moves right rather than overlapping it.

### Context Menu

Right-click on a node to access:

| Action | Description |
|--------|-------------|
| **Fit to Content** | Auto-resize node to fit its content |
| **Add to Storyline** | Add node(s) to existing or new storyline |
| **Send to Workspace** | Move node(s) to a different workspace |
| **Delete** | Remove node(s) from canvas |

Multi-selection: All context menu actions work on multiple selected nodes.

**Bubble mode:** A right-click on a bubble opens the same menu as a right-click on a card, and a right-click on empty canvas closes it. The bubble canvas reports which node was pressed, since a bubble is a painted circle and not an element; the viewport around it answers only the right-clicks the bubble canvas has not answered. Treating every right-click that did not land on a card element as a click elsewhere closed the menu in the same event that had opened it, so in bubble mode it never appeared.

**Placement:** The menu opens at the pointer and is kept inside the window. When it does not fit below or to the right of the pointer it opens above or to the left instead, so a right-click on a node near the bottom or right edge shows the whole menu rather than running off screen. A menu taller than the window is pinned to the top edge, because the first item must be reachable.

### Physics Mode

**Required behavior:** Physics mode lets the graph arrange itself while the user watches and pulls on it. A layout command computes positions once; physics mode keeps a force simulation running on the canvas, so dragging a node drags its connections along and the rest makes room.

- The mode is off by default and toggled from the canvas controls or with `P`. It is not remembered across sessions: where a node sits is the user's decision, and a simulation that starts on its own would move nodes nobody asked to move.
- It runs in bubble mode only. Cards are DOM elements with routed edges, and moving hundreds of them every frame re-runs card layout and the edge pipeline each time; bubbles are circles and straight lines on one 2D canvas. Leaving bubble mode switches the mode off and stores the positions.
- The simulation covers the nodes on screen when the mode is switched on, at most 2000 of them; above that the toggle is disabled and says so. Nodes off screen that are connected to them stay fixed and act as anchors, so the visible part keeps its place in the whole graph. An edge to an anchor is a tether: it keeps the length it has when the simulation is built, and at least the length of an edge between simulated nodes, so the anchor holds its neighbour where it is and pulls it back when it is dragged away. Given the common edge length instead, an anchor reeled its neighbour in from any distance: on a graph of 309 nodes with three anchors 80 000 units away, one run moved the simulated nodes a median of 3100 units toward them and left the nodes in between strung across the canvas. Switching the mode off and on again takes the nodes on screen at that moment.
- Forces: edges pull connected nodes together, nodes within 1200 units repel each other, and nodes do not overlap. There is no centring force and repulsion does not reach further, so distant nodes do not nudge each other.
- The graph does not drift: forces between simulated nodes rearrange them and never carry them off as a whole. The edge force moves the two ends of an edge by unequal shares, the end with fewer edges further, and the collision force does the same by size, so neither cancels out over the graph. The remainder pushed the whole graph a few hundred units in one direction on every reheat - switching the mode on, a grab, a node or edge added by an MCP client - which accumulates over a session and carries the graph away from the nodes that were off screen. The net push is removed on each step: from the edge force for every connected group that contains no anchor and no held node, and from repulsion and collision over all nodes, since a push between two nodes is equal and opposite whichever of them is fixed. The edges of a group held by an anchor or a held node keep their net pull, since that is the fixed node pulling on it.
- A dragged node follows the pointer and stays pinned while held; the simulation reheats and the others respond. Releasing the node lets it move again. The held node stays the hovered node until the pointer is released. A simulated node is painted a frame or two after the pointer moves, so the pointer runs ahead of the circle; with hover read from the pointer, hover ended and began again several times a second, and each change switched the dimming of every other edge, showed and hid the tooltip and, above the edge hover threshold, showed and hid the edges themselves. The release ends the hold wherever it lands: pressing a bubble selects it, which opens the preview panel, and the panel keeps pointer releases to itself, so a release over it never reached the canvas and the node stayed hovered, its edges thick and highlighted, until another node was pressed and released elsewhere.
- The simulation runs in a Web Worker, so a slow step never blocks input. Each step returns the node centres as one flat array (`Float64Array`, x and y per node), and the bubble canvas paints circles and straight edges from that array directly: no store write, no reactive update and no edge routing happens while the nodes move. One step is requested per painted frame, so the simulation never runs ahead of the display.
- Positions are written to the store once, for the nodes that moved, when the simulation comes to rest or the mode is switched off; edges are routed again at that moment. Switching the mode on records one undo step, so one Undo restores every position from before the session.
- With snap-to-grid on, stored positions are snapped; the simulation itself runs unsnapped.
- Anything else that moves nodes while the mode is on - a layout command, Undo, a change from another window - ends the mode without storing the simulation's positions. The simulation holds its own copy of every position and the bubble canvas paints that copy, so a layout run during the mode changed the store but nothing on screen moved, and switching the mode off then stored the simulation's copy over the layout.
- A change to the graph while the mode is on - a node or an edge added or removed, by an MCP client, the agent or the user - is taken into the simulation. The positions reached so far are stored, the simulation is rebuilt from the nodes on screen and their edges as they now are, and it reheats, so a new node settles among its neighbours and a new edge pulls its ends together. No further undo step is recorded: one Undo still restores the positions from before the session. Creating or deleting a node also counts as a position write, which used to end the mode like a layout does, discarding what the simulation had reached; a change of the graph now takes precedence over that rule. A change that leaves more than 2000 nodes on screen ends the mode and stores the positions.
- The mode is unavailable in neighbourhood mode, whose positions are an overlay that is never stored.

### Neighborhood Mode

Focus view that isolates a node and its connected neighbors:

- **Depth control:** Configurable 1-5 hops (edges away from focus node)
- **BFS traversal:** Finds all nodes within specified depth
- **Layout:** The subgraph is arranged by the same layout algorithms the canvas uses, not by a placement of its own. Entering the mode arranges it radially around the focus node, which suits a focus view and keeps a hub with many neighbours on screen: the radius grows with the neighbour count rather than a row growing with it.
- **Changing the layout:** While the mode is active, the grid, force, hierarchical and radial controls apply to the visible subgraph rather than the whole canvas. The subgraph is the whole scope of such a run: the selection that put the canvas into the mode does not narrow it. Only a radial run reads the focus node, as its centre - handed to the others, which read a selection as "lay out only these", it made them arrange the focus node alone and leave the subgraph as it was.
- **The layout is remembered:** the layout last chosen in the mode is used whenever the mode arranges a subgraph: on entering it, on moving the focus, and on changing the depth. It is stored per workspace (`canvasStorage.getNeighborhoodLayout`) and starts as radial. The layout run reports its type through the overlay (`LayoutOverlay.onLayout`), and the mode runs a remembered non-radial layout through an injected `arrange` function, so neither composable imports the other.
- **The subgraph stays in view:** after every arrangement in the mode the view is centred on the bounding box of the subgraph at the current zoom, so changing the layout never moves the graph out of sight. Before, only the radial run re-centred, on the focus node; grid, force and hierarchical runs wrote new positions and left the view where it was.
- **Positions are not stored:** Every arrangement computed in this mode is an ephemeral overlay. Stored coordinates are untouched, so leaving the mode restores the canvas exactly as it was. This holds for a subgraph of any size: a run over more than 500 nodes, which the canvas places at once rather than animating, hands its result to the overlay like any other. A layout run writes only through the sinks its caller supplies, so the overlay receives every result.
- **The minimap follows:** it shows the subgraph on screen at its overlay positions, not the workspace behind it.
- **Visual highlighting:** Focus node and neighbors highlighted, rest dimmed
- **Reading a node:** Selecting a single node opens its preview panel wherever the card does not show the content - cards collapsed to their titles, or bubbles - exactly as outside the mode. The mode had been excluded from that rule, so in a zoomed-out neighbourhood a click selected a node and showed nothing of it. Double-click keeps its meaning of moving the focus.
- **Moving the focus:** Double-clicking any neighbour card, on its title or its body, collapsed or expanded, makes that node the focus and re-arranges the subgraph around it. The title's double-click-to-rename is suspended for neighbours while the mode is open, because the header's rename handler used to stop the event before the card saw it: a double-click on a neighbour's title opened the rename input, with the title selected, instead of navigating. Renaming by double-click stays available on the focus node and outside the mode.

### Edge Routing (PCB-Style)

The orthogonal and diagonal styles are routed the way a board autorouter routes traces: on a lane grid, by search, all edges together.

| Parameter | Value | Purpose |
|-----------|-------|---------|
| `MAZE_CELL` | 12px | Lane pitch of the routing grid; ports sit on lane centres |
| `NODE_MARGIN` | 6px | Keep-out around a card; a lane closer than this is blocked |
| `PORT_SPACING` | 25px | Spacing between connection ports on same side |
| `MAZE_MAX_EDGES` | 400 | Above this the per-edge routers below take over |

**Routing algorithm (`routeAllEdges`):**
1. Analyze edges and determine exit/entry sides based on relative positions
2. Assign ports on each node side, sorted to minimize crossings, and snap each port onto a lane centre (`getPortPoint` with the lane pitch; the canvas passes the same pitch, so hit areas and labels start where the line does). The pitch is the grid's own cell size, 12 px up to a 4000 px canvas and coarser beyond (`portLanePitch`, `mazeCellSize`). Ports were placed on the 12 px pitch whatever the grid, so on a wide canvas half of them fell between two lanes and the step to the first lane was drawn as a slanted jog: on the routing baseline graphs, 49 of 58 and 135 of 249 orthogonal routes had one
3. Build the lane grid over the canvas: cells under a card are blocked, cells in its keep-out margin cost 6 extra per step (so a card pushed against a neighbour still gets its traces out, hugging the border), and the ring beyond carries a small penalty
4. Route every edge, shortest first, by weighted A* over (cell, direction) states. A step costs 1, a 90° bend 3, a 45° bend 1.5, the lane right next to a card 1.5, crossing another trace 8 and running on top of one 14. A crossing costs more than two bends, so a trace takes a detour of a few lanes rather than cut across another; at 1.5, half a bend, traces crossed wherever that saved a step, and lines from one card crossed on their way to the next row. Measured with crossings of the routed paths counted: on a 26-card workspace, 32 crossings among 23 edges became 21, and 198 among 64 edges became 153; on generated graphs of 32 cards and 50 edges, 256 to 355 became 193 to 235. The cost: routing takes 5 to 15 % longer, the total length of the routes is unchanged, and on generated graphs of 250 and 400 edges 6 to 15 more edges go to the per-edge routers, which run out of pass budget sooner. The search leaves the source along the lane in front of its port and must finish on the lane in front of the target port, heading into the card; arriving from the side costs 6 and is only taken when a neighbouring card leaves no room. A straight run or a single bend over free lanes is taken without searching
5. Before searching, an edge takes a straight run, a single bend, or - when both ends face the same way - out, across and in again, if one of those lies on free, unused lanes; the run across takes the free lane nearest the middle of the eight around it. The search weights its distance estimate by 2, which needs far fewer expansions but makes it dive toward the target early: an edge between two rows of a hierarchical layout dropped to the target's height, climbed back to get room to enter the card straight on, and dropped again, although nothing stood in the way. The out-across-in run is the route it should have taken. Searching every edge without the weighting was measured instead: it used up the pass budget sooner and sent more edges to the per-edge routers (124 instead of 101 of 250 on a 150-card graph). The added run costs 10 to 20 % of routing time on generated graphs of 60 to 400 edges (43 instead of 36 ms for 60 edges, 122 instead of 109 ms for 400), mostly because the routes it takes change the searches after them; no more edges go to the per-edge routers
6. Each routed edge marks the lanes it uses, so the next one steers clear of them
7. Diagonal: the same search with 45° moves (no turn sharper than 90°, no cutting a blocked corner)

**Why search rather than rules:** the previous router placed a fixed 80 px standoff and built two- or three-segment paths from it, detouring around whole cards when one was in the way. In a grid layout with 40 px gutters the standoff point landed inside the neighbouring card, so every route from it crossed that card, and the detours went round the outside of the graph. Measured on 40 cards and 90 edges in the grid layout (`maze-router.test.ts`): 62 of 90 orthogonal edges ran through a card they were not attached to and 557 segment pairs overlapped; the maze router runs no edge through a card and overlaps only where a gutter is narrower than its traffic (118 pairs at 40 px gutters, which hold two lanes; 4 pairs at 80 px).

**Cost and bounds (required behavior):** a search is capped at 40 000 expansions and a routing pass at 600 000, and a port walled in by an overlapping card is detected before searching; edges the maze router gives up on, and all edges above `MAZE_MAX_EDGES`, are routed by the per-edge routers. Canvases wider than 4 000 px route on a 24 px pitch, above 12 000 px on 48 px. The 40-card graph routes in about 60 ms; a drag does not pay that, see below.

**Edge styles:**
- `straight`: Direct line between nodes
- `orthogonal`: 90-degree turns only on the lane grid (default)
- `diagonal`: 45- and 90-degree turns on the lane grid
- `curved`: Smooth Bezier curve
- `hyperbolic`: S-curve that exits/enters nodes orthogonally

**Diagonal routes whose standoffs cross (required behavior):** Above the lane grid's edge limit, the diagonal style is routed per edge from 80 px standoffs. Where the target's port lies behind the source's standoff, the standoffs would overshoot each other, and the route is built from the sides of the two ports: it leaves the source and enters the target at right angles to those sides, so moving the end clear of the arrow head keeps the last run straight. Ports on parallel sides that face each other are joined straight - 45 degrees - straight where the gap leaves room for the 45 degree run and at least 10 px straight at each end, and otherwise straight - across - straight. Ports on parallel sides that face away get a 40 px stub each, joined by a run between them, or around them where the stubs are less than 40 px apart across, since a run between them would lie on top of the stubs. A horizontal and a vertical side get a stub each and one corner. The shape was chosen by whether the edge was wider than tall, so a route left a bottom port sideways and entered a top port sideways, and its last run tilted once the end was moved for the arrow: 3 of the 500 diagonal routes on the generated 300-card graph (#306).

**Live routing during drag and zoom (required behavior):**

While a node is being dragged or the canvas is being zoomed, edges must
re-route on every animation frame so they follow the moving node and keep
their configured style. This is intentional, not a performance oversight:
freezing the routing (reusing the pre-drag cached paths) leaves edges
stationary until the drag ends, and substituting cheap straight/orthogonal
fallback paths makes the edge style visibly "pop" during the drag. Both were
tried and rejected as regressions.

Implementation note: `useEdgeRouting` recomputes `routeAllEdges` when the
routing key changes **or** while `isDragging`/`isZooming` is true, and commits
the routing key only when not deferring, so the final positions are routed once
more when the interaction ends. Do not "optimize" this by skipping the
per-frame recompute during drag/zoom without preserving both the live-follow
and the styled appearance. If per-frame routing ever becomes a measured
bottleneck on very large graphs, gate any simplification behind a node-count
threshold rather than applying it to all graphs.

**Routing while a card is dragged (required behavior):** on the lane grid, a
frame routes only the edges attached to the moving cards (the dragged card,
or the selection it belongs to). The other edges keep last frame's paths,
and their lanes are reserved before the moving edges are searched, so the
moving edges avoid them. The untouched edges did not change, and a full pass
over 90 edges costs tens of milliseconds a frame does not have. When the drag
ends, the routing key changes and every edge is routed once more.

**Routing while a layout moves the nodes (required behavior):** A layout animation moves every node on every frame, which a drag does not. Routing every edge in its style on each of those frames cost 117 ms per frame at 300 nodes in the orthogonal style (36 ms after the routing work under Routing cost), so a layout reached its end in one or two frames and looked like a jump. While a layout animation is moving nodes, edges are drawn as direct lines between the cards; when the motion ends they are routed once in their style. A drag keeps live styled routing as described above. Physics mode does not route while it runs at all (Physics Mode).

### Routing cost

**Required behavior:** Routing runs on every frame of a drag, a zoom and a layout animation, so its cost decides whether those move smoothly.

- The lane tracker and the spatial index key their cells by number, not by building a string per cell. Each segment walks every 12 px cell it crosses, often several times while a free lane is sought, and every long edge queries the index over hundreds of 200 px cells; creating a string per cell cost more than the routing itself.
- Obstacle checks along an edge take their candidates from the spatial index instead of scanning every node.
- None of this changes a route: a test fingerprints the routes of generated graphs in every edge style and requires them unchanged.
- Measured with 300 nodes and 500 edges, orthogonal style: 84 ms per full route before, 36 ms after (260930). Timing is not gated by a test, because it varies with machine load; it is still over the 16 ms of a frame at that size, so a layout animation on a few hundred visible nodes still drops frames.

The per-edge routers ask which cards a segment runs into: the cards overlapping its bounding box that it passes within the 40 px obstacle margin of. For a horizontal or vertical run these are the cards it crosses; the margin matters only for diagonal runs. The spatial index offers candidates by the box overlap, and the linear scan, used when no index is installed, applies the same test, so both find the same cards. The scan used to skip the overlap test and also counted cards a run only passed near, so routes computed without the index, as many tests do, differed from the canvas's. Applying the margin to both was measured and not adopted: the per-edge orthogonal router then reads the gaps of a dense layout as blocked, refuses the simple paths and takes detours, and the routes on the generated 150- and 300-card graphs crossed 17 % and 25 % more cards. The rule is gated by `obstacle-index-agreement.test.ts`.

### Grid layout cost

**Required behavior:** The grid layout (up to 500 nodes; above that a simpler fast grid is used) packs cards tightly and keeps connected cards close. Its search considers, for each card, positions next to every placed card and in the gaps between pairs of them.

- Each candidate position was tested for overlap against every placed card, and every candidate was built before most were thrown away. The cost grew with roughly the fourth power of the node count: 1.3 s at 300 nodes, 9.5 s at 500, about 100 s at 800 (measured 260930), and the canvas waited that long before anything moved.
- Overlap is now tested against the cards in the same grid cells only, candidates are tested as they are generated, and distances to connected cards are summed over those cards only: 0.27 s at 300 nodes, 1.1 s at 500.
- No card moves as a result: a test fingerprints the layout of generated graphs and requires it unchanged. The remaining cost is the search over pairs of placed cards, which decides where gaps are filled.

### Grid layout gutters

**Required behavior:** The grid, horizontal and vertical layouts leave 96 px between cards: seven 12 px routing lanes plus the 6 px keep-out on each side (see Edge Routing (PCB-Style)). Edges between neighbouring cards then run on separate lanes instead of on top of each other.

- The gap was 24 px, which holds exactly one lane. On the 40-card, 90-edge test workspace the maze router kept every edge out of the cards but still laid about 300 segment pairs on top of each other, and many traces had to go round the outside of the graph because the gutters were full.
- The gutter is the layout's choice, not the router's: the router can only use the room it is given. Measured on the 40-card, 90-edge unit-test graph (three hubs with nine edges each): 60 px leaves 21 segment pairs sharing a lane, 84 px 2, 96 px 1, 108 px 0; crossings stay near a thousand whatever the gap, because they come from the edge count. Seven lanes is where the sharing stops mattering while the grid still reads as one block.
- The hierarchical layout keeps its own spacing (24 px within a rank, 60 px between ranks), because its edges run between ranks.

### Themes

YAML-based theme system with SQLite storage. Four built-in themes, plus LLM-generated custom themes.

| Theme | Background | Use Case |
|-------|------------|----------|
| `light` | Light gray | Default daytime |
| `dark` | Dark zinc | Evening work |
| `pitch-black` | True black | OLED displays |
| `cyber` | Neon accents | Aesthetic preference |

**Custom Themes:** Users can ask the graph agent to create themes:
- "Create a crazy bananas theme" generates YAML with custom colors
- Themes stored in `themes` table with workspace association
- Theme YAML defines CSS variables, effects, and metadata

**Theme Schema (YAML):**
```yaml
name: "custom-theme"
display_name: "Custom Theme"
is_dark: false
variables:
  bg_canvas: "#f4f4f5"
  bg_surface: "#ffffff"
  text_main: "#18181b"
  primary_color: "#3b82f6"
```

---

## Data Model

### Design Decisions

1. **TEXT IDs (UUIDs):** Required for CRDT sync compatibility. Auto-increment integers would conflict across devices.
2. **Checksum column:** SHA-256 hash of file content to detect external changes from Obsidian.
3. **Typst cache:** Pre-rendered SVG for 60fps canvas performance.

### Core Schema

```sql
-- 1. Nodes: The fundamental unit of the graph
CREATE TABLE nodes (
    id TEXT PRIMARY KEY,             -- UUIDv4 generated by Rust
    title TEXT NOT NULL,

    -- Content & Source
    file_path TEXT UNIQUE,           -- Path to local .md file (NULL if not mapped)
    markdown_content TEXT,           -- Raw markdown for inline editing
    node_type TEXT DEFAULT 'note',   -- note, task, citation, pdf, etc.

    -- Spatial Metadata (Nodus exclusive)
    canvas_x REAL DEFAULT 0.0,
    canvas_y REAL DEFAULT 0.0,
    width REAL DEFAULT 300.0,
    height REAL DEFAULT 200.0,
    z_index INTEGER DEFAULT 0,
    frame_id TEXT,                   -- Always NULL: frames are removed (see Frames removed)

    -- Styling & State
    color_theme TEXT,                -- 'default', 'blue', 'red', etc.
    is_collapsed BOOLEAN DEFAULT 0,
    tags TEXT,                       -- JSON array
    workspace_id TEXT,

    -- Sync & Version Control
    checksum TEXT,                   -- Hash of content to detect external changes
    created_at INTEGER,              -- Unix timestamp
    updated_at INTEGER,
    deleted_at INTEGER,              -- Soft delete

    FOREIGN KEY(frame_id) REFERENCES frames(id),
    FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
);

-- 1b. Node history: the states that writes replaced (see Node history)
CREATE TABLE node_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    markdown_content TEXT,
    source TEXT NOT NULL,            -- 'app' or 'file': the write that replaced this state
    saved_at INTEGER NOT NULL
);

-- 2. Edges: Visual connections between nodes
CREATE TABLE edges (
    id TEXT PRIMARY KEY,
    source_node_id TEXT NOT NULL,
    target_node_id TEXT NOT NULL,
    label TEXT,                      -- Optional edge label (e.g., "cites", "blocks")
    link_type TEXT DEFAULT 'related',
    weight REAL DEFAULT 1.0,         -- For layout algorithms
    created_at INTEGER,

    FOREIGN KEY(source_node_id) REFERENCES nodes(id) ON DELETE CASCADE,
    FOREIGN KEY(target_node_id) REFERENCES nodes(id) ON DELETE CASCADE,
    UNIQUE(source_node_id, target_node_id)
);

-- 3. Frames: removed. The table stays, empty, as the target of
--    nodes.frame_id's foreign key (see Frames removed)

-- 4. Typst Cache: Stores rendered SVG for performance
-- Prevents re-compiling math every time canvas moves
CREATE TABLE typst_cache (
    node_id TEXT PRIMARY KEY,
    raw_typst_code TEXT,             -- The math formula or Typst block
    rendered_svg TEXT,               -- The SVG string to render
    compiled_at INTEGER,             -- When last compiled

    FOREIGN KEY(node_id) REFERENCES nodes(id) ON DELETE CASCADE
);

-- 5. Canvas Views: Saved view states
CREATE TABLE canvas_views (
    id TEXT PRIMARY KEY,
    workspace_id TEXT,
    name TEXT,
    zoom REAL DEFAULT 1.0,
    pan_x REAL DEFAULT 0.0,
    pan_y REAL DEFAULT 0.0,
    filter TEXT,                     -- JSON: visible types/tags
    updated_at INTEGER,

    FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
);

-- 6. Workspaces
CREATE TABLE workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT,
    vault_path TEXT,                 -- Obsidian vault path
    created_at INTEGER
);

-- Indexes for performance
CREATE INDEX idx_nodes_filepath ON nodes(file_path);
CREATE INDEX idx_nodes_workspace ON nodes(workspace_id);
CREATE INDEX idx_nodes_type ON nodes(node_type);
CREATE INDEX idx_edges_source ON edges(source_node_id);
CREATE INDEX idx_edges_target ON edges(target_node_id);
CREATE INDEX idx_frames_workspace ON frames(workspace_id);
```

### File Watcher Logic (Obsidian Bridge)

The Rust backend uses the `notify` crate to watch the Obsidian vault:

| Scenario | Detection | Action |
|----------|-----------|--------|
| File unchanged | Checksum matches | No action |
| File edited externally | Checksum differs | Update `markdown_content` and `updated_at` |
| File edited in Nodus | After save | Update file on disk AND checksum (prevent loop) |
| New file added | No matching `file_path` | Create new node, run through parser |
| File deleted | `file_path` exists, file gone | Soft delete node |
| Node renamed in Nodus | After the title save | Rename the file to the new title's file name; the watcher's checksum entry is moved to the new path first, so the removal and creation it then sees are not events |

A deleted file soft-deletes its node when the workspace syncs its vault. With sync off the node stays and loses its file: the cleared path is stored before the canvas shows it, and a refusal is reported with the path kept. It was cleared in memory only, so after a restart the node pointed at the deleted file again.

Only events that change a file are acted on: its creation, a change to it, its removal. Opening, reading and closing a file are events too: on Linux, notify reports them from version 7 on. The watcher reads every changed file to take its checksum, so treating a read as a change made each read raise the next, and the watcher read the same files forever and never got round to stopping. macOS reports no reads, so it showed only on Linux, where two watcher tests hung until the job was cancelled.

A file moved outside Nodus keeps its node: the watcher records the new path. If recording it fails, the user is told, rather than the node pointing at a path that no longer exists.

A folder moved or copied into the vault raises one event, for the folder, not one per note in it. The watcher walks a folder it is told was created or renamed and reports each note in it it does not yet track as new; a folder that is gone, moved out or deleted, has every note tracked under it reported as deleted. A folder moved within the vault is both, so its notes keep their nodes and take the new paths, as a moved file does. Only a creation or a rename walks a folder, so an ordinary change to a note never re-reads the vault. Before this the notes of a moved folder were not reported: their nodes kept paths that no longer existed, and notes moved in had no node.

A node renamed in Nodus takes its file with it. The file name follows the rule used for files Nodus creates, so the same title yields the same name on both paths. The content is not rewritten and the checksum travels with the file. The rename is skipped, and the node keeps its path, when sync is off for the file, when the new title maps to the current name, or when another file already holds the target name; the frontend learns the outcome from the title command's answer, which carries the new path or nothing. Renaming the file naively would have been read back as a deleted note and a new one: the move detection matches on file name, which a rename changes by definition.

Edges are reloaded once per burst of external changes, not once per file: the reload follows the last change of a burst by 300 ms. A reload replaces the edge set, so the canvas re-routes and redraws every edge; when an agent or a sync tool rewrote 150 notes at once, reloading after each file ran that 150 times, and each running Nodus instance kept several cores busy for minutes. Stopping the watcher cancels a reload still waiting.

### Reading a file and its checksum together

**Required behavior:** The checksum stored against a node is the checksum of the content that node holds. Both come from one read.

- The handler read the file itself and stored the checksum carried by the watcher event. Those describe two different moments: a write landing between the event and the read stores a checksum for content the node does not hold, and the node then looks reconciled while it is not - the next event for that file matches the stored checksum and does nothing, so the difference never resolves.
- One backend call returns the content and the checksum of the same bytes. The checksum is taken over the raw bytes, as the watcher takes it, so the two remain comparable for a file that is not valid UTF-8.
- Applying content newer than the event announced is correct, not a race lost: it is the state of the file, stored with its own checksum, and the event for that newer write then finds nothing to do.

### A save that does not reach the vault

**Required behavior:** When a node is backed by a file in a vault that syncs, a save that did not reach that file is reported to the user. Silence is reserved for saves that were never meant to touch a file.

- The backend writes the file only when the node has one, it exists, and a workspace with sync enabled covers it; otherwise it updates the database alone and returns no checksum. The frontend read that as an ordinary save, so a node whose file was missing, moved, or outside its vault kept taking edits that went nowhere near disk.
- A write that throws was caught into a log line and nothing else. The node kept the new text in memory, so the edit looked saved.
- Either case now raises a notification naming the node. The database still holds the edit - nothing is lost at the moment it happens - but the vault copy is behind, and the next external change to that file would replace the newer text with the older.
- Fifteen nodes in one workspace reached this state before it was noticed: text written to the database on one day, files untouched for five months.

Whether the open workspace syncs its vault is read from the app's workspace list, so that list changes with the setting. The workspace editor and an import write the vault folder and the sync switch through the workspace store, which updates its list. They wrote to the backend only, and the list kept the value read at startup: after sync was turned off, every save of a note with a file warned "Saved to Nodus only"; after it was turned on, a failed file write went unreported.

### Reconciling a file with the node open in the editor

**Required behavior:** An external change to a file is never written over an editor that is open on that node. The editor's copy is what the user is looking at and typing into; replacing it under them destroys text no undo step covers.

- While a node is being edited, a `Modified` event for its file leaves the node alone and says so once. The node keeps the checksum it had, so the difference is not forgotten: the next write settles it, and that write is normally the user's own save, which carries the editor's text to the file.
- The guard is the editor's own state, handed to the watcher as a dependency. The watcher cannot reach into the canvas to ask, and the editor cannot know a file changed.
- Without it, the handler read the file and pushed it into both the store and the database unconditionally. A stale file - one the database had already moved past - therefore replaced newer text with older, which is exactly how a save appears to come back old.

### Saving from the canvas editor

**Required behavior:** Saving a node from the canvas keeps its frontmatter and ends the edit. The editor shows the body only, so the save is what puts the metadata back.

- The editor splits the frontmatter off when it opens and joins it back onto the body when it saves. The body alone is never written to the store, the database or the file.
- Every way of leaving the editor goes through one save path: clicking away, **Escape**, and **Cmd/Ctrl+Enter**.
- Leaving the editor clears the editing guard. The guard stops the watcher from writing a file over an open editor, so a guard left set after the editor closes makes the watcher ignore that node's file for the rest of the session.

Two save functions existed, and the canvas was wired to the one that did neither. Every canvas save dropped the frontmatter from the node and its database copy, and left the guard on the last edited node.

### Node history

**Required behavior:** Every earlier version of a card's title and content can be read and brought back.

- A version is the state a write replaced. The backend keeps it in `node_history` inside the same functions that overwrite a node's content or title, so the editor, the agent, the MCP server, undo and the vault watcher all leave versions without doing anything for it, and a new writer cannot forget. A write that changes nothing keeps nothing.
- Autosave writes every second while typing; a version per write would bury the ones worth returning to. Writes from the same source within ten minutes of the last kept version extend it, so a stretch of work leaves one version per ten minutes. A change from another source - the file on disk against Nodus itself - is kept at once, so an edit the watcher overwrites is never lost. A hundred versions per card are kept; older ones go.
- Each version names the write that replaced it: an edit in Nodus, a change on disk, or a restore.
- Restoring is an ordinary write of the version's content and title through the store: one undo step, wikilinks and tags synced, the vault file written. The write names itself a restore, its own source, so the state it replaces is kept even a minute after the edit that made it, when an ordinary write would be folded into the last version; a restore can therefore itself be undone or restored from.
- The history lives in the fullscreen editor beside the text, in place of the preview in source mode, where a version can be read before it is restored. Keystrokes still on the autosave timer are written first, so they are not written over the restored text afterwards.

### Typst Rendering Workflow

1. User types `$E=mc^2$` in a node
2. Node content updated in SQLite
3. Rust detects math block, calls Typst WASM compiler
4. Resulting SVG stored in `typst_cache`
5. Canvas reads from cache for 60fps rendering

### Node Types

| Type | Purpose | Source |
|------|---------|--------|
| `note` | Information, ideas | User created |
| `task` | Actionable items | User created |
| `citation` | Academic reference | Zotero import |
| `pdf` | Document | File import |
| `highlight` | PDF annotation | PDF viewer |
| `person` | Contact | User created |
| `topic` | Concept cluster | User/auto |

### Link Types

| Type | Meaning | Visual |
|------|---------|--------|
| `related` | General association | Gray arrow |
| `cites` | Academic citation | Blue arrow |
| `blocks` | Dependency | Red arrow |
| `supports` | Evidence | Green arrow |
| `contradicts` | Opposition | Orange arrow |

---

## Feature Roadmap

### Phase 1: Canvas + Obsidian Bridge

**Goal:** "Living Documentation" foundation

- [x] Infinite canvas with pan/zoom
- [x] Semantic zooming (aggregate on zoom-out)
- [x] Node CRUD on canvas
- [x] Visual connections (drag to link)
- [x] Inline editing
- [x] Frames for grouping (removed 260930, replaced by tags)
- [x] Obsidian vault import
- [x] Auto-layout algorithm (D3-force)
- [x] Bi-directional vault sync
- [x] Wikilink → link parsing
- [x] Minimap
- [x] Keyboard shortcuts
- [x] Undo/redo system with deletion support
- [x] Multi-directional node resize
- [x] PCB-style edge routing
- [x] Neighborhood mode with depth control
- [x] Theme system (4 themes)

### Phase 2: Modern Researcher

**Goal:** Zotero-to-Canvas as the "Aha!" moment

- [x] Zotero integration (core pillar)
- [x] Citation node type
- [x] Drag citation → create linked node (BibTeX/CSL-JSON drop)
- [x] Zotero collection → Frame mapping (collection → tag since 260930)
- [x] Direct Zotero library access (Settings > Citations)
- [x] PDF import with highlights
- [x] PDF highlight → canvas node
- [x] Typst math rendering (WASM)
- [x] Live-rendered equations
- [ ] "Modernize My Math" import
- [x] Export to Typst
- [x] Export to PDF (journal-quality)
- [ ] LaTeX export (legacy support)

### Phase 3: EU Sync + Collaboration

**Goal:** Team usage, institutional sales

- [ ] EU-hosted sync (Hetzner)
- [ ] Zero-knowledge E2E encryption
- [ ] CRDT conflict resolution
- [ ] Shared workspaces
- [ ] Real-time cursors
- [ ] Comments on nodes
- [ ] Version history
- [ ] Offline-first with sync queue

### Phase 4: Enterprise

**Goal:** EUR 5K+ contracts

- [ ] SSO (SAML, OIDC)
- [ ] Audit logs
- [ ] Admin dashboard
- [ ] Role-based permissions
- [ ] Self-hosted (Docker)
- [ ] REST API
- [ ] Webhooks
- [ ] SLA options

---

## AI Compatibility

### "Agent-Ready" Data

Users want to point Ollama at their notes. We make this easy:
- SQLite database (queryable)
- Markdown content (readable)
- JSON export (portable)
- Built-in agent with tool calling

### Local LLM Agent (Ollama)

The canvas includes a built-in agent that can build and modify knowledge graphs via natural language.

**Chat transcript (required behavior):** The agent is a chat window occupying the full height of the canvas's left edge, not a band across the header: a transcript needs vertical room, and a header strip can give it none. The left edge is deliberate - the right one belongs to the storyline overview, reader, and timelines. Within the panel the conversation takes the free space at the top and scrolls, while the context line and the input row are pinned at the bottom, in that order, since the input belongs at the foot of the conversation it feeds. Every canvas overlay anchored to the left edge - node preview, edge filters, hover tooltip, citation progress, the status bar and the agent log - is offset by the panel's width through `--canvas-chat-inset`, mirroring how `--canvas-right-inset` clears the storyline layers. The gate deriving this scans the canvas stylesheets rather than naming the overlays: a list has to be added to, and the overlay nobody adds is the one that ends up under the panel, as the status bar did - taking the agent log button with it. Anything genuinely exempt is named in the gate with its reason; right-anchored overlays such as the minimap and zoom controls are unaffected and must not carry that inset.

The panel folds away like the storyline panel, on the shared step easing, and the folded state persists across sessions. It starts folded: the canvas is what the application opens for, and a panel covering its left edge before anyone asked for it takes that space by default. A stored choice always wins, so a user who leaves it open finds it open.

**Only a deliberate control records that choice.** The corner toggle and Settings persist the fold state; an edge push reveals or dismisses the panel for the session and writes nothing. An edge push is a gesture that fires from ordinary pointer travel, and recording it as a preference meant one accidental brush against the left edge changed every future startup. Values written by that path are cleared once on upgrade, since they record an accident rather than an intent. Its single toggle sits in the canvas's top-left corner, outside the panel: a control that travels with the panel disappears exactly when it is needed. Nothing opens over it: while the panel is folded, the overlays that open in that corner above the canvas - the card preview and the hover tooltip - start to the right of the toggle (`--agent-toggle-clearance`). The preview opened over it, and the panel could not be unfolded until the preview was closed. The toggle reads as active while the panel is open and as inactive while it is folded, matching every other toggle in the application; the reverse tells the user the panel is open when it is not. A left-edge push also reveals it, mirroring the right-edge push that reveals the storyline overview - but only once no storyline layer is left to step back through, so the left edge dismisses the reader and overview first. While folded the panel contributes no inset and the left-anchored overlays reclaim the space - on the same easing and duration as the panel itself, timed by `--chat-inset-duration` (`0s` while the panel's separator is being dragged, mirroring `--inset-duration` on the right). A panel that slides while everything beside it teleports reads as a glitch, not an animation. A second left-edge push while the panel is open folds it away again: the push that revealed it is also the push that dismisses it, as with the storyline layers on the right. The panel's bottom follows `--canvas-bottom-inset`, so it ends above an open timelines sheet rather than disappearing behind it. The transcript shows the exchange in order: each prompt the user sent, and each answer the agent gave in full. Whenever the bar is visible the transcript area is visible too: before the first exchange it holds a placeholder naming itself as where answers appear, because an area that materializes only once output exists leaves the same question - where does the output go - unanswered. An answer that arrives as plain text is displayed as written - never truncated - because otherwise a reply that performs no canvas action leaves no visible trace at all. The mirror case binds equally: **every way a run can end leaves a line in the transcript**. A run that finishes in tool calls, pauses for plan approval, stops on the user's command, hits its iteration limit, or fails, says so where the conversation is. Otherwise the panel shows a tool-call count and then silence, and the user cannot tell a finished task from a hung one - which is exactly what a question answered entirely by canvas actions looked like.

Under each assistant turn, the actions taken during it collapse into a single line (`4 tool calls`) that expands to the list of tools and their outcomes. This is a summary of what the agent *did*, distinct from the activity log panel, which remains a diagnostic surface for errors and opens itself only when a run genuinely fails.

The transcript persists for the session, scrolls to the newest turn as it arrives, and is cleared by the same control that clears the agent's conversation memory, so what the user sees and what the model remembers are cleared together.

**Context indicator (required behavior):** The bar states what the agent will actually see before the prompt is sent. With nodes selected, the context is that selection and the bar names them (the first few titles, the remainder as `+N more`, the full list on hover); with nothing selected the context is the whole filtered graph and only its node count is given, since naming hundreds of nodes informs nobody. Untitled nodes are named as such rather than rendered blank. The displayed list and the list handed to the agent are derived from one computed source, so the claim cannot drift from the payload.

**Architecture:**
- Direct Ollama API integration (`/api/chat` with tools)
- Tool calling with native support + fallback JSON parsing
- Stateless requests (no history bleeding between requests)
- System prompt includes current canvas state (existing nodes). Its size is bounded however large the graph: above 30 nodes it names the first 20, above 50 edges the first 30, and of the nodes without edges the first 20, each list with its total. The list of nodes without edges was not capped, so a vault of unlinked notes overran the model's context.
- **Queue manager:** Sequential request processing to prevent race conditions

**Graph Agent Tools:** every tool the in-app agent can call. Which ones are offered depends on the mode: plan reads and proposes a plan for approval, execute may mutate after approval. A gate test fails when this list and the registry disagree.

*Nodes and edges*

| Tool | Description |
|------|-------------|
| `create_node(title, content, x, y, date, date_end, tags)` | Create a new node on the canvas with a title and markdown content |
| `create_edge(from_title, to_title, label, color)` | Create an edge connecting two nodes by their titles |
| `create_edges_batch(edges)` | Create multiple edges at once. More efficient than create_edge for mind maps and graphs |
| `create_nodes_batch(nodes)` | Create or update multiple nodes. Handles any size array by processing in chunks |
| `update_node(title, new_content, date, date_end, tags)` | Update ONE node: content, date or tags. For multiple nodes use batch_update |
| `update_edge(from_title, to_title, label, color)` | Update an edge label or color by specifying the connected node titles |
| `update_title(title)` | Change the note title |
| `update_content(content)` | Update the note content with new text. THIS SAVES YOUR WORK |
| `append_content(text)` | Append text to the end of the note |
| `move_node(title, x, y)` | Move a single node to a new position |
| `batch_update(updates)` | Update multiple nodes. LLM decides values. Use for titles, content, OR positions |
| `delete_node(title)` | Delete a single node by its title |
| `delete_edges(filter)` | Delete edges. Use to remove connections without deleting nodes |
| `delete_matching(filter)` | Delete multiple nodes matching a filter |
| `generate_sequence(count, title_pattern, content_pattern, layout, connect)` | Generate N nodes with a pattern. Use for large batches (100+). Pattern uses {n} for number |
| `format_math()` | Reformat the math in the note to Typst syntax using the model. Use this when the note contains LaTeX (like \frac{a}{b} or \alpha) or other non-Typst math that should render correctly |
| `node_done(summary)` | Signal that the node editing task is complete. You MUST call update_content first |

**Agent tools that delete in bulk (required behavior):** `delete_matching` and `delete_edges` delete only what their filter names. Everything is deleted only for the filter `all`, written out; a missing, empty or blank filter deletes nothing and returns an error that asks for one. The tool registry turns arguments it cannot parse into none, and a filter that fell back to `all` turned such a call into deleting every node or edge in the workspace. The filters `even` and `odd` read the first number in a title and leave out a node whose title has none; read as 0, which is even, such a node was deleted with the even-numbered ones.

*Zotero* (rules: Zotero Integration > Zotero library tools)

| Tool | Description |
|------|-------------|
| `add_to_zotero(node_ids)` | Add nodes to the user's Zotero library as new items; a DOI already in the library is not added again |
| `zotero_list_collections()` | List the collections of the library |
| `zotero_search_items(query, collection_key, tag, item_type, trashed, limit, start)` | Search the library; each result names the node linked to it |
| `zotero_get_item(key)` | Read one item with all its fields and child notes |
| `import_zotero_items(keys, collection_key, x, y)` | Create citation nodes for named items or a collection, skipping items already present |
| `zotero_create_item(item_type, fields)` | Create a new item in the library, refused when its DOI is already there |
| `zotero_update_item(key, fields, version)` | Set fields of an item; refused as a conflict when it changed since `version` |
| `zotero_add_tags(item_keys, tags)` | Add tags to items, keeping their other tags |
| `zotero_remove_tags(item_keys, tags)` | Remove tags from items |
| `zotero_add_to_collection(item_keys, collection_key)` | File items in a collection |
| `zotero_remove_from_collection(item_keys, collection_key)` | Take items out of a collection; they stay in the library |
| `zotero_create_collection(name, parent_key)` | Create a collection |
| `zotero_rename_collection(key, name, parent_key)` | Rename or move a collection |
| `zotero_delete_collection(key)` | Delete a collection and its subcollections; the items stay in the library |
| `zotero_add_note(item_key, text)` | Add a child note to an item |
| `zotero_trash_items(item_keys)` | Move items to the Zotero trash |
| `zotero_restore_items(item_keys)` | Restore items from the Zotero trash |

*Tag groups and storylines*

| Tool | Description |
|------|-------------|
| `tag_nodes(tag, node_titles)` | Add one tag to each named node, keeping its other tags; the name is converted to a valid tag |
| `create_storyline(title, description?, node_titles?)` | Create a storyline and thread the named nodes into it, in order |
| `add_node_to_storyline(storyline_title, node_titles)` | Append existing nodes to an existing storyline |
| `list_storylines()` | List the storylines in this workspace |

*Reading the graph*

| Tool | Description |
|------|-------------|
| `read_graph(mode, include_content, max_content_length)` | Read the current graph state. Auto-adapts to available context. Modes: "auto" (default), "titles", "summary", "full" |
| `get_connected_components()` | How many separate groups the graph falls into, and which nodes are in each. Without it, a claim that the graph is connected can only be a guess |
| `query_nodes(filter)` | Search node titles and content. Returns each hit with a preview of its content; the search term also matches the other number of a plural ("FIPs" finds "FIP") |
| `read_node(title)` | Read one node's full content by title. For a question about one note, this follows a search in place of reading the whole graph |
| `for_each_node(filter, action, template)` | Process nodes: set/append content with templates, or use LLM to generate/transform content |
| `check_completeness(topic, findings)` | Assess if research on a topic is complete. Returns coverage score and suggests follow-up queries if gaps exist |

*Selection*

| Tool | Description |
|------|-------------|
| `update_selected_content(content)` | Replace the content of the selected node(s). Use when user says "update this", "change this to", etc |
| `append_to_selected(text)` | Append text to the end of the selected node(s). Use when user says "add to this", "append", etc |
| `rename_selected(title)` | Rename the selected node. Only works with single selection |
| `color_selected(color)` | Set the color of all selected nodes. Use when user says "color these", "make these red", etc |
| `delete_selected()` | Delete all selected nodes. Use when user says "delete these", "remove selected", etc |
| `connect_selected_to(target_title, label)` | Connect the selected node(s) to another node by title. Creates edges from all selected to target |
| `summarize_selected(instruction)` | Create a summary of all selected nodes. Generates a new node with the summary |
| `expand_selected(instruction)` | Expand the selected node with more detail. Use when user says "expand this", "add more detail", etc |

*Layout and colour*

| Tool | Description |
|------|-------------|
| `auto_layout(layout, sort)` | Arrange nodes in a layout |
| `smart_move(instruction)` | Move nodes based on semantic criteria. LLM reasons about each node. Use for "move cars left, animals right". A node the model does not classify stays where it is; a run stopped during classification moves nothing |
| `smart_layout(instruction?)` | Arrange the selected or all visible nodes as a top-down tree from node kind and connections. See features.md > Smart Layout |
| `smart_connect(groups)` | Connect nodes within semantic groups. E.g., "connect animals together, connect cars together, but not across". A node the model does not classify gets no edge; unclassified nodes were chained together as one group, so a stop or an empty `groups` linked the whole graph in a line. A run stopped during classification creates nothing |
| `smart_color(instruction)` | Color nodes into multiple categories based on what they represent. LLM semantically classifies each node |
| `color_matching(pattern, color)` | Color nodes by SEMANTIC criterion (what nodes represent). Use for categories like "person", "organization", "question". NOT for text patterns - use color_regex instead |
| `color_regex(regex, color, field)` | Color nodes by regex pattern on title. Use for "starts with x" (^x), "ends with .md" (\.md$), "contains foo" (foo). Fast batch operation, no LLM needed |
| `reset_edge_colors()` | Reset all edge colors to default. Removes custom colors from all edges |

*Themes*

| Tool | Description |
|------|-------------|
| `create_theme(name, description)` | Create a new custom theme. LLM generates YAML based on description |
| `update_theme(name, changes)` | Update an existing custom theme based on changes description |
| `apply_theme(name)` | Switch to a named theme |
| `list_themes()` | List available themes |

*Research*

| Tool | Description |
|------|-------------|
| `research(query, sources)` | Research a topic across web and local nodes. Returns results with source attribution |
| `deep_research(topic, depth, aspects)` | Perform deep, iterative research with cross-validation. Use for comprehensive research that needs multiple rounds of queries, Wikipedia article fetching, and source validation. Returns findings with confidence levels |
| `research_topic(topic, target_count, batch_size)` | Research a topic and create many nodes. Makes multiple LLM calls to avoid truncation |
| `web_search(query)` | Search the web for information. Use this to research topics before creating nodes |
| `fetch_url(url)` | Fetch and read the content of a web page. Use this after web_search to read full articles |
| `fetch_wikipedia(title)` | Fetch full Wikipedia article content for a topic. Use to get detailed information on a specific subject |
| `wikipedia_search(query, limit)` | Search Wikipedia for articles matching a query. Returns list of matching articles with snippets. Use this to discover relevant Wikipedia articles before fetching full content |
| `validate_claim(claim)` | Cross-validate a specific claim or fact across multiple sources. Returns confidence level and supporting sources |
| `build_knowledge_base(topic, scope, target_nodes, phases)` | Build a comprehensive knowledge graph about a topic. Runs multiple research phases with supervisor checks. Use for "create a knowledge base about X" requests |
| `check_progress(topic)` | Ask the supervisor to evaluate current knowledge graph progress. Returns recommendations |
| `expand_aspect(aspect, depth)` | Expand the knowledge graph by researching a specific aspect. Use after check_progress identifies gaps |

*Reasoning, planning and memory*

| Tool | Description |
|------|-------------|
| `think(thought)` | Express your reasoning or thinking process. Use this to plan before acting |
| `plan(tasks)` | Create a task list for a complex operation. Each task will be shown in the log |
| `create_plan(title, steps)` | Create a detailed plan with steps for user approval. Every step MUST declare its "action" so the user can see what will be created vs edited before approving. IMPORTANT: Plans for graphs MUST include separate steps for: 1) Creating nodes, 2) Creating edges with labels, 3) Applying layout |
| `request_approval(plan_id, message)` | Request user approval for the current plan. Agent will pause until user approves, rejects, or modifies |
| `update_task(task_index, status)` | Update the status of a task in the current plan |
| `set_goal(goal, steps)` | Start tracking a new goal. Clears previous session memory |
| `update_progress(progress, completed_action)` | Update progress on current goal (0-100%) |
| `complete_goal(summary)` | Mark current goal as complete and clear session memory |
| `push_task(description, priority, context)` | Add a task to the todo stack for later. Tasks are processed LIFO (last in, first out) |
| `pop_task()` | Get and remove the top task from the stack |
| `peek_stack()` | View the task stack without removing tasks |
| `clear_stack()` | Clear all tasks from the stack |
| `remember(message)` | Store important information for future reference in this conversation |
| `done(summary, force)` | Signal completion. BLOCKED if graph has nodes but no edges - you MUST create edges first with create_edges_batch |

*The app itself*

| Tool | Description |
|------|-------------|
| `app_guide(feature)` | What a Nodus feature does, where it is in the app, and the starter note to try it on or what it needs, in the app's language. MCP clients have it too; there the feature is optional and its absence returns the catalog (Answering questions about the app) |

**Node Agent Tools (per-node AI):**

| Tool | Description |
|------|-------------|
| `web_search(query)` | Search the web (optional) |
| `fetch_url(url)` | Read full web page content, for a URL already seen in this run (see 10. below) |
| `wikipedia_search(query)` | Search Wikipedia |
| `update_content(content)` | Replace note content (auto-converts LaTeX to Typst) |
| `append_content(text)` | Add text to note |
| `update_title(title)` | Change note title |
| `done(summary)` | Signal completion (requires prior update_content) |

**Key Design Decisions:**

1. **Upsert Behavior:** `create_nodes_batch` checks existing titles (case-insensitive). Updates existing nodes, creates new ones. Prevents duplicates.

2. **Iterator Pattern:** `for_each_node` with filter allows batch operations:
   - `for_each_node({ filter: "empty", action: "search", template: "{title} info" })`
   - Processes only nodes matching filter

3. **Query Before Execute:** `query_nodes` returns node list for planning before action.

4. **Thinking Layer:** Web search refines query via LLM before executing search.

5. **No Clear Canvas:** Removed from agent tools to prevent accidental deletion.

6. **Stateless Requests:** Each request starts fresh with current canvas state in system prompt. No conversation history pollution.

7. **LaTeX to Typst Conversion:** Node agent auto-converts LaTeX math (`\[...\]`, `$$...$$`) to Typst format when saving content.

8. **Per-Workspace Memory:** `remember` tool saves information to localStorage, persists across sessions.

9. **Content Enforcement:** Node agent must call `update_content()` before `done()` or request is rejected.

10. **The node agent fetches only URLs it was given (required behavior):** `fetch_url` accepts a URL only when it appeared, exactly, in the note, its connected notes, or a search result returned earlier in the same run. The agent holds the user's notes and reads text from the web in the same conversation, so a page can instruct it, and a URL the model composes can carry the notes in its query string to any host. Refusing URLs nobody supplied closes that channel, while following a link from a search result or the note still works. A page can still steer which of the given URLs the agent opens, which leaks at most a choice among URLs already present, not the text of the notes. Until this rule `fetch_url` took any public URL the model chose. The URL must also name a public host. Its host is checked as written: a loopback, private, link-local, unique-local or shared (`100.64.0.0/10`, used by carrier-grade NAT and by tailnets) address is refused in every notation, an IPv4 address written as IPv4-mapped IPv6 included. The URL parser rewrites `[::ffff:127.0.0.1]` to `[::ffff:7f00:1]`, and a check that looked only for the dotted form let such addresses through. The check resolves no names, so a name that resolves to a private address passes it; the backend's resolver refuses link-local addresses for every request and allows loopback, where a local model server listens.

### Internationalization (i18n)

Nodus supports multiple EU languages:

| Language | Code | Status |
|----------|------|--------|
| English | `en` | Complete |
| German | `de` | Complete |
| French | `fr` | Complete |
| Spanish | `es` | Complete |
| Italian | `it` | Complete |

**Language Selection:**
- First launch: Language selector appears in onboarding flow
- Settings > General: Language dropdown to change anytime
- Persistence: Choice saved to localStorage, persists across sessions
- Browser detection: Auto-detects browser language on first launch

**Implementation:**
- Uses vue-i18n with lazy loading for non-default locales
- Locale files: `src/i18n/locales/{lang}.json`
- All UI strings are translatable; user content remains in original language

### First-run tour

**Required behavior:** The tour covers what distinguishes the product, not only what a user would guess from looking at a canvas.

- Creating a node, connecting two, dropping a file and typing maths are all discoverable by trying. The features that make this more than a whiteboard - focusing on one node's neighbourhood, threading nodes into a storyline that leaves the graph as a document, and asking the agent to work on the graph - are not discoverable at all, and a tour that omits them ends the first session with a canvas of notes and no reason to come back.
- Every step points at something the seeded default workspace already contains, so a step can be followed the moment it is read rather than describing a feature the user has no material for.
- A step exists in all five locales or it does not exist. A tour that falls back to English mid-sequence is worse than a shorter tour.

### Starter Content

After onboarding, and with **Reset to starter content** in the default workspace's Edit Workspace dialog, the empty default workspace is seeded with starter content, localized in all five locales. The starter content demonstrates every feature that works with local material alone.

A starter note titled "What Nodus can do" gives each feature on the Features page one line: what it does and where it is in the app. A feature that works with local material alone links to the starter note to try it on. Features that need outside material or a service, such as a PDF, a Zotero account, a second computer or a language model, are listed in a section of their own, and each line names what it needs. The note is generated from one feature catalog in the code (`src/lib/featureCatalog/`), in all five locales. The assistant's list of features comes from the same catalog, so it can answer "how do I..." and suggest a feature from the same entries.

Tests hold the catalog to the Features page. They fail when a section of the page is in no catalog entry and is not a group heading, when an entry names a section the page does not have, when an entry that needs nothing from outside has no starter note to try it on, and when a locale lacks an entry. A new feature section therefore cannot be left out of the note.

The note's card is 800 by 1,550 pixels, so its first list, the features to try on the starter notes, is shown whole on the canvas in every locale; the second list is read in the preview panel or the editor. One size serves all five locales, so it is set by the longest translation, German. At the width of the other starter cards the first list needed about 1,950 pixels and the card ended well below the rest of the starter content; at 560 by 900 it was cut off after about half the list. A test estimates the height of the first list in each locale from its text, with a model of the card's type size and line length calibrated against the rendered card, and fails when a list no longer fits: a new feature or a longer translation would otherwise cut the list off again without anyone noticing.

| Feature | Demonstrated by |
|---------|-----------------|
| Every feature, with where to find it | "What Nodus can do", generated from the feature catalog |
| Notes, colors, untitled node | Tutorial and research-example notes (4 colored, 1 untitled) |
| All five edge link types, labels, directed/undirected | Edges between the tutorial and research nodes |
| Wikilinks | `[[links]]` in tutorial content become auto-edges |
| Typst math, Mermaid diagrams | Dedicated reference nodes |
| Tag groups | `demo-project` (dated story nodes) and `entity-types` |
| Storylines (panel, reader, timelines lane) | A storyline threading the three dated project notes in order |
| Timelines / dated nodes | `date:`/`date_end:` frontmatter on the project notes (incl. one date range); a dated citation outside the storyline shows the unassigned lane |
| Hashtags / tags | `#hashtags` in the project notes; the shared ones become tag nodes |
| Entity node types | One node each: citation (with DOI), character, location, term, item |

Resetting the default workspace also removes its previous storylines before reseeding, so repeated resets do not accumulate duplicates.

The reset deletes the default workspace's notes as any delete does: a note leaves the canvas once the backend has deleted it, with its edges. If a note cannot be deleted, the reset stops before adding the starter notes and says how many notes remain. Every note was cleared from view whatever the backend answered, so a refused one came back on the next load beside a fresh starter set, and the deleted notes' edges stayed in the edge list.

### Contents sidebar

**Required behavior:** The contents sidebar is a table of contents, not just a node list. Sections imported from a paper carry their subsections inside their markdown, and a contents list that hides them makes a chapter opaque.

- Under each node entry, the markdown headings inside that node's content are listed, indented by heading level.
- Clicking a subheading scrolls the reader to that heading within its section, exactly as clicking a node entry scrolls to the section.
- Headings inside fenced code blocks are not headings and never appear.

### Editing in the reader

**Required behavior:** Reading is where the gaps show, so the reader is where the fix should happen. Leaving the reader to edit a paragraph and coming back loses the place and the flow.

- Double-click a section's text or its title to edit that node's markdown in place. Save with **Cmd/Ctrl+Enter** or by clicking away; cancel with **Escape**.
- A double-click on a link or a control inside the text keeps its own meaning and does not open the editor. For a time only the title took the gesture, to keep double-click word selection in the body; the body went on saying "Double-click to edit" and did nothing, which is the worse of the two. Text in the body is selected by dragging.
- Saving writes through the same store path as canvas editing, so file sync, undo and the anchored-wikilink rendering behave identically. The section re-renders on save.
- Editing acquires the node's file lock first, exactly as the canvas does. If the file is locked by another program, the reader says so and the text stays read-only; it must never silently fork a locked file.
- One section edits at a time. Starting an edit in another section saves the current one first.

### Reader opening and switching

**Required behavior:** The reader's slide animation and its content rendering compete for the same main thread. Rendering every node's markdown in one synchronous pass during the slide starves the animation frames, so the panel judders exactly when the user is watching it most closely.

- The reader stays mounted after its first open and slides with a transform, exactly as the storyline overview, the chat panel and the timelines sheet do. A panel that mounts fresh on every open loads and paints during its own entrance; a mounted panel slides as one already-painted surface, and its scroll position and sidebar state survive closing.
- While the reader is open, the minimap and zoom controls fade out instead of following the right inset to mid-screen. The inset keeps overlays beside a panel the user works alongside; the reader is a panel the user works *in*, and graph navigation chrome floating at the centre of the window during reading is noise, not navigation.
- The first screenful of content renders before the slide begins, in one pass small enough not to delay it. The remaining sections wait until the slide has settled, then fill in batch by batch with an animation frame between batches - below the fold, where filling in is invisible. Content that pops in while the panel is moving reads as flicker, which is the artifact this ordering exists to prevent.
- Switching to another storyline while the reader is open keeps the current content visible until the new storyline's nodes have loaded. The loading state appears only when the reader has nothing to show; replacing readable content with a spinner is a flash, not feedback.

### The section being read

The reader tracks which section is being read with one tracker: the first section that reaches into the band from 20% to 40% of the text pane's height, numbered by its place in the storyline with comments counted. The table of contents highlight, the page indicator, the progress bar, the entity and reference sidebars and the remembered reading position all read that index. A second tracker on the scroll event counted only the text sections, so each comment above the section moved its index back by one, and on every scroll it overwrote the first tracker's value: the highlight pointed at the row before the one being read.

### Rendering node content

**Required behavior:** A node's markdown is rendered when it is on screen, not because it exists. Rendering every node in the workspace in one synchronous pass costs about half a millisecond per node - 157ms measured for 300 nodes - and that time is spent on nodes nobody is looking at, in a burst that blocks the frame.

- The rendering pass covers the nodes the viewport shows, plus any node being edited, and it caches by content so an unchanged node is never rendered twice.
- A node that scrolls into view renders then. Culling already tracks what is visible, so the set is available without new bookkeeping.
- **A card renders a preview, not a document.** A node holding an imported paper can carry tens of kilobytes of markdown; rendering 73KB measured at 82ms, five dropped frames for one click, into a card a few hundred pixels tall. Cards render the leading portion of the content, and the card says the text continues. The full document renders where it is read - the fullscreen view and the storyline reader, which render independently - so nothing is lost, only deferred to the surface that shows it.
- **The preview is sized to the card, not to a constant.** A 200x120 card shows about 162 characters, 27 across and 6 down, while a flat 4000-character cap rendered an average of 896. Measured over 400 nodes of a real vault that is 38 DOM elements per card against 7, and the difference is built, styled and painted for text that cannot be seen. The cap is derived from the card's width, height and the user's font scale, with headroom because markdown syntax does not render and lines break early, a floor so a small card still says something, and the flat cap as its ceiling. The card's size is part of the render cache key, so a card that is resized fills the space it gained.
- **A card renders again whenever what it shows would change:** its text, its size or the font scale. The only trigger was the number of cards plus the total length of their text, so an edit that kept the length - "cat" to "bat", or an agent rewrite of equal length - left the old text on the card, and a resize or a font-scale change did not re-render it.

### Font scale

The font scale multiplies the size of all text on the canvas. It is changed with `Cmd+=` and `Cmd+-` (`Ctrl` on Windows and Linux) in steps of 0.1, reset to 1 with `Cmd+0`, or set with the slider in Settings > Appearance. The range is 0.5 to 2 for every control.

- The display store holds the only copy. The keys, the slider and the reset call its actions, which store the value and set the `--font-scale` CSS variable; the card previews, which fit less of a note at a larger scale, and the printed page read it there. The canvas kept a second copy for the keys, and the reset and the slider wrote storage themselves, so after `Cmd+=` the previews and the printed page used the old scale. The keys also clamped to 0.7-1.5, so `Cmd+=` at a slider value of 2 made the text smaller.
- The value is rounded to a tenth, so repeated steps do not drift.

### Staging what the viewport mounts

**Required behavior:** While a viewport gesture is live, newly visible cards mount a few per frame rather than all at once.

- A grid layout crosses the viewport margin in columns, so mounting is a sawtooth rather than a steady cost. Measured on a dense workspace at the density that puts ~360 cards in view: churn is 0 for most frames and then 20 in a single one; at ~870 visible it is 30, and 60 to 120 under a fast drag. Mounting is the expensive part - swapping some 300 cards between renderers is recorded as costing seconds - so the burst is what is felt while the median frame stays healthy and hides it.
- The margin is what makes staging safe. It exists so a node mounts before it is on screen, so admitting it a frame or two later costs nothing visible: it is still outside the viewport when it arrives.
- Departures apply immediately and in full. Unmounting frees work, and keeping a node the viewport has left would only add to the next frame.
- Staging is confined to the gesture. With the viewport still there is no burst to spread, and a fresh load should paint at once rather than trickle in.
- A card fades in as it mounts, over 120ms. Normally this is never seen: cards mount in the margin, off screen, and are fully faded before they are visible. It earns its place on a fast drag, when staging falls behind and a card would otherwise appear abruptly mid-view. The animation is opacity only, so it composites rather than repaints, and it is dropped entirely under prefers-reduced-motion.

One chain of frames does the admitting. The set of visible cards changes on most frames of a gesture, and each change started a chain of its own without cancelling the one pending, so several chains ran at once, each admitting a frame's budget, and the burst came back. A pending frame is cancelled when the canvas goes away.

### Measuring canvas performance

**Required behavior:** The canvas can be asked how long its frames take, in the running app, on the real graph.

- Probing from outside the browser repeatedly cleared the code of blame while the canvas stayed laggy: culling and node styling measured 0.015ms per frame over a steady pan of a 360-node workspace, and the edge model 0.41ms for 1,000 edges, both against a 16.7ms budget. What such a probe cannot see is rendering - the Vue patch, layout, paint and compositing - which is where the time goes.
- Settings > Canvas > Show performance readout puts frame timing over the graph: median, 95th percentile, worst frame, how many missed the budget, and the time attributed to each named phase. It also states which renderer is live, and how many nodes and edges it is drawing, because the two modes fail differently.
- Frames are sampled only while a viewport gesture is live. That is when a stutter is felt, and a permanent frame loop would itself be work the canvas does not need.
- The readout is off by default. It is a diagnostic, not a feature, and it draws over the graph.

### Painting while the viewport moves

**Required behavior:** A live pan or zoom drops the canvas's decorative paint - the drop-shadow glow on edges - and restores it when the gesture ends.

- The per-frame JavaScript is not the cost. Measured over 120 frames of a steady pan on a real 360-node workspace, culling and node styling together take 0.015ms per frame against a 16.7ms budget: a tenth of one percent. Blaming culling, styling or markdown rendering for pan lag is measuring the wrong thing.
- What costs is paint. `filter: drop-shadow()` on an edge forces its own paint pass over a region larger than the path, and `.edge-highlighted` carries one in every theme while the cyber theme puts one on every visible edge. Selecting a hub highlights its whole fan, so the count scales with the graph, not the viewport.
- This is why zooming out is smooth and zooming in is not: above the LOD threshold edges are drawn on a 2D canvas, where no CSS filter applies. The filtered SVG edges only exist at the zoom levels where cards are shown.
- Suppression is keyed to the gesture, not to panning alone, so a pinch zoom gets it too. Nothing is visually lost: the glow is imperceptible while the view is in motion, and it returns the moment the gesture settles.

### Minimap redraw

**Required behavior:** A viewport move redraws the minimap's viewport rectangle and nothing else. The marks that stand for the nodes are computed once per node set and reused.

- The minimap draws one mark per node in the workspace, not per visible node, so its cost scales with the graph while the canvas above it scales with the viewport. Panning eight cards must not redraw a thousand marks.
- Every mark's geometry was recomputed inside the template, and the position function was called once for each of x, y, width and height - four calls per node per frame. Measured over 60 viewport-only frames: 0.74ms per frame at 168 nodes, 4.47ms at 1581, against a 16.7ms budget that also has to cover the canvas itself. That is a floor, measured without the SVG rasterisation a browser adds.
- The marks are therefore precomputed as a list and rendered by their own component. A viewport move leaves that list untouched by identity, so the marks are not re-rendered at all; a node move, a resize or a change of selection rebuilds it once.
- The minimap draws the nodes the canvas is drawing, at the positions the canvas is drawing them. In neighbourhood mode that is the subgraph on screen at its overlay positions: showing the whole workspace there marked a graph that is not on the canvas, and placed the viewport rectangle among coordinates nothing is drawn at.

### Circle size in bubble mode

**Required behavior:** Every node is visible in bubble mode, however far out the view is zoomed.

- A circle's radius grows with the node's edge count on a log scale, in canvas units, so hubs stand out.
- On screen, no circle is drawn smaller than 4 px in radius, and none can be pressed at less than 9 px. Both floors are applied by one function, so what is drawn and what can be pressed are sized by the same rule.
- A node without edges had the smallest canvas radius, 5 units, and no screen floor: at 10 % zoom it was half a pixel across, so disconnected nodes were effectively invisible while still clickable.

### Selected nodes in bubble mode

**Required behavior:** Above the level-of-detail threshold, nodes are circles on a 2D canvas, except selected ones, which render as real cards so their text is readable. A selected node must stay draggable across that swap.

- The card layer sits above the circle canvas while bubble mode is on. The circle canvas covers the viewport and takes pointer events, and a selected node is deliberately absent from its hit test - so with the card underneath, a press on a selected node reached neither: not the canvas, which no longer knows about the node, and not the card, which was covered. The node became undraggable the moment it was selected.

### Collapsed node titles

**Required behavior:** A title shown at semantic zoom must fit the card it is drawn in. Two ways it did not: a single word longer than the card - a product name, a surname - could not wrap because word breaks were disallowed, so it was clipped at the border; and three wrapped lines at the collapsed type size were taller than the default card, so the text spilled past its own outline.

- A word that cannot fit the card's width breaks rather than being clipped. Breaking mid-word is worse than breaking at a space and better than losing the end of the word.
- The line limit follows the card's height rather than being a fixed number. A count chosen for the default card cuts a long title mid-line on a taller one and wastes space on a shorter one, so the card computes how many lines of the collapsed type size it can hold and clamps to that.
- The computation uses the type size as rendered, which includes the user's font scale, and subtracts the card's border as well as its padding. Assuming the base size and ignoring the border overestimates the budget, and the overestimate shows up as a line cut through the middle - the very artifact the budget exists to prevent.

A truncated title ends at a whole line. The line clamp bounds how many lines render but leaves the box free to be a fraction of a line taller than its content, and the card's own overflow then showed the top of a line that was never meant to be visible - half-height letters along the bottom edge. The header is bounded to exactly its line count times the line height.

Side padding is narrow at this type size. With 24px each side, a default card left about 150px for text - less than one long word at 28px bold - so words broke mid-character.

**The type size follows the card, not the other way round.** A fixed 28px meant a 200px card held about ten characters a line, so two lines showed about twenty of them. Ordinary titles are longer than that - "General-purpose AI model obligations" is thirty-five characters, "Non-consensual intimate imagery generation" is forty-two - so the clamp truncated almost every title on a default card, and the ellipsis was the normal case rather than the exception. Adjusting the padding, the line bound and the box model each corrected a different artifact of that truncation without removing the truncation itself.

The card therefore chooses the largest type size, up to the base size, at which the whole title fits the lines its height allows. Only a title too long for the smallest readable size is truncated, which makes the ellipsis rare and meaningful again. The line budget and the type size are chosen together, because each depends on the other: a smaller size yields more lines and more characters a line.

Whether a title fits is decided the way the browser wraps it: word by word, with each word's width measured at the title's font, weight and letter spacing. Counting characters assumed a title could break anywhere and that every glyph had an average width, so a title of three medium words, such as "DataCite Metadata Schema", was judged to fit two lines at full size and was cut on the third. A word wider than a whole line is broken across lines, as the stylesheet's `overflow-wrap: break-word` does.

The budget subtracts the border the card actually draws. The collapsed card's border is written inline from the zoom, so it is not the 2px the stylesheet declares; assuming the declared value overestimated the height available at every zoom where cards are collapsed.

### A write the backend refused

**Required behavior:** The canvas shows what is stored. A create, delete or update that the backend refused leaves the canvas as it was, and a notification names the node or edge.

- A failed create adds nothing. A node that was never stored can still be linked and edited, then disappears on the next load and takes those links with it.
- A failed delete removes nothing, as deleting several nodes already does.
- A change to a node is stored before it is shown: its title, colour, tags, border, pin and workspace, and a node restored by undo. A refusal changes nothing, names the node, and reaches the caller, so an agent or MCP client is not told it succeeded. These changes were shown first and a refusal only logged, so the canvas showed a change that was not stored until the next load.
- A move or resize is shown at once, because it follows the pointer, and a refusal puts the node back where it was and names it. Drags and layouts do not wait for these writes, so the refusal is not passed on to them.
- The same holds for links: deleting or restoring a link, and changing its direction or label, show on the canvas only once stored. These four changed the canvas whatever the backend answered; a link whose delete was refused disappeared and returned on the next load. An undo that restores several links reports a refused one and restores the rest.
- The browser build has no backend, so there creates stay local and the interface can be developed without the desktop shell. That exception depends on whether a backend exists, never on whether a call failed. A delete has nothing to confirm it there, so the browser build cannot delete.
- A failed load shows no nodes and reports the error. Sample nodes are for the browser build only. Shown in the desktop app, they could be edited and linked, and every such write went to the backend for ids it does not have.

### Creating a link that already exists

**Required behavior:** Asking for a link that is already stored succeeds and shows that link. Two nodes are linked at most once per direction and link type (`UNIQUE(source_node_id, target_node_id, link_type)`), so a request for a link that exists is already satisfied.

- The backend inserts the edge unless one with the same source, target and link type exists, and returns the stored edge either way. The existing edge keeps its label, colour and direction; the request does not overwrite them.
- The canvas adds the returned edge to its list unless it is already there, so the link appears when it was stored but not on screen.
- Before this rule the backend refused the insert with the database's constraint error whenever the canvas's list did not hold the stored edge, and the user saw "Could not create the link" for a link that existed but was not drawn. The list can miss a stored edge: loading folds an undirected A-B and B-A of one type into one entry, and edges written outside the canvas (MCP clients, imports) reach it only on the next load.
- Restoring a deleted edge on undo still inserts exactly the edge it removed and fails if that is not possible.

### Deleting nodes with files

Deleting a node moves its file to the vault's `.nodus-trash` folder, so the delete can be undone and no text is destroyed.

Each node's file goes into a folder of its own in the trash, named after the node's id: `.nodus-trash/<node id>/<file name>`. Named after the file alone, a second note deleted under the same file name, after the first was deleted and a new one written in its place, replaced the first copy in the trash, and undoing the first delete brought back the second note's text. Restoring a node takes its file from that folder, or, for a file an earlier version moved to the trash, from `.nodus-trash/<file name>`.

A node is deleted only once its file is in the trash. Deleting the row while the file stays in the vault leaves the file watcher to read it back, and the node returns - the user deletes something and it reappears. A node with no file has nothing to move and is deleted.

A node whose stored record cannot be read is not deleted. Without the record there is no file path to move, and deleting the row would leave the file for the watcher to read back.

Deleting several nodes therefore deletes those whose files moved and reports the rest by title. The interface removes from the view only what the backend deleted; clearing the view on a failure hid nodes that were still stored, and they came back on the next load.

### Redoing a delete or a create

Every action that can be undone can be redone. Undoing a delete puts the delete back on the redo stack, and undoing a create puts the create back.

Neither did. Undo removed the snapshot without recording anything to redo, and redo had no branch for either type, so it popped the snapshot and discarded it. A creation snapshot keeps the nodes themselves rather than only their ids, because an undo soft-deletes them and there is nothing left to look up.

### Walking a vault

Hidden files and folders are skipped when walking a vault, but the vault folder itself is always visited. A vault whose own name starts with a dot is still a vault, and testing every entry including the root pruned the walk at once, so the vault scanned as empty. The import walk and the file watcher share one rule.

The rule is tested against the path relative to the vault folder, never the absolute path. A vault that lives inside a hidden folder, such as `~/.config/notes`, is still walked and still watched.

A path is inside the vault only when it is the vault folder or lies below it. A sibling folder whose name begins with the vault's name, such as `notes-archive` next to `notes`, is outside.

Symbolic links inside a vault are not followed. A link can point outside the vault, where file operations would escape the vault check, or back into it, where the walk would not end.

### Refreshing a workspace from its files

**Required behavior:** A refresh brings in what changed on disk and leaves the arrangement on the canvas alone. Where a node sits is the user's decision, and a refresh has no information that should override it.

- A refresh moves no node: every node keeps the position it has.

Refresh re-ran the import grid for every folder that already had a frame, so each refresh put every node inside a folder frame back into a three-column grid.

### Importing a vault

**Required behavior:** A file that cannot be read or stored does not stop the import. The import takes every other file, then names the ones it skipped and why.

- Linking an existing node to its file takes the file's content and its checksum from one read, as the watcher does, so the node holds what the file holds.
- A node is recorded as synced with its wikilinks only once that sync has succeeded. A failed sync is left for the next pass rather than marked done.

### Storyline chain edges

A storyline's sequence is carried by edges belonging to that storyline. Adding a node links it to its neighbours in the sequence, and removing one reconnects the neighbours it sat between.

Whether such an edge already exists is decided by source, target, **and** storyline. Matching source and target alone let any other edge between the two nodes - a wikilink, a `supports` edge the user drew - stand in for the chain edge, so none was created and the sequence had a gap.

Removing a node from a storyline changes the chain edges only after the backend has removed the node.

The sequence stays numbered from zero without gaps, whatever reorders came before. A removal either completes or changes nothing: closing the gap after a reorder violated the unique order constraint, and because the removal and the renumbering were not one transaction, the node was gone while the call reported failure.

A reorder names the nodes the user sees, which leaves out a member in the trash: its storyline entry stays so that restoring the node puts it back. The named nodes take the first places, in the order given, and every member not named follows in its current order, so the whole sequence is renumbered in one transaction. Renumbering only the named nodes collided with a trashed member's place, the reorder was rolled back, and the interface, which keeps the order it showed, lost it on the next load.

### Storyline colour

**Required behavior:** A storyline's edges take the storyline's colour, and changing the colour recolours them, whether it is changed in the storyline panel or by the MCP `update_storyline` tool. The recolouring is part of updating the storyline, not a second step each caller has to remember: only the panel took that step, so a colour changed over MCP left the edges in the old colour. Every edge of the storyline is attempted; an edge the backend refuses keeps its old colour, and the update reports the refused edges instead of succeeding.

### Reordering a storyline's items

A drag stays within the list it started in. Several storyline lists can be on screen at once: expanded sections of the overview, and the reader's table of contents. Each numbers its items from zero, so the drop position is counted among the items of the list being dragged in, and a row of another list is not a drop target. Counting the items of every list on screen moved the item by the length of the lists above it and saved that order.

Dropping on a row inserts the dragged item above that row, which the drop line above the row shows. The slot after the last row is a drop target too, and moves the item to the end: with rows as the only targets, no drag could make an item last. A drop that leaves the order as it was - above the item itself or above the row below it - shows no drop line and saves nothing.

### Recording an undo step

An undo step is recorded when something changes, not when a gesture might begin. A press on a node or a resize handle that never moves has changed nothing, and an entry for it means the next undo does nothing visible while the step the user wanted stays buried.

Dragging waits for three pixels of movement before recording. A custom colour is applied when the colour picker closes on it, not for each colour passed while dragging inside the picker; each of those wrote every selected card and recorded a step, so one choice left dozens. Resizing recorded on `pointerdown`, so every click on a handle added a step. Resizing now captures the sizes at `pointerdown` - they are the baseline, and must be read before anything moves - but records the step only once movement passes the same threshold.

A bulk rewrite is one step. Three batch tools rewrote node content with no undo entry at all, while the single-node tool beside them recorded one. An entry per node would be no better: reversing one instruction would mean pressing undo once per node. Colour and size already model this as one entry holding a map of what changed, and content now does the same.

**Recording belongs to the store, not to the caller.** It used to be opt-in at each call site: every writer had to remember to record before changing content. Writers kept forgetting - the batch tools recorded nothing, the inline date editor recorded nothing, an agent rewriting a node recorded nothing - and each omission surfaced only when a user pressed undo and nothing happened. Fixing them one at a time never ends, because the next writer has the same chance to forget.

Every content write passes through the store, so the store records it. A caller cannot opt in, and therefore cannot forget. Undo and redo pass `skipUndo` when replaying, because a replay must not record a new step.

**One action is one step.** An agent's tool call is one group, so a tool that rewrites three hundred nodes produces one entry rather than three hundred, and a tool author does nothing to make their tool undoable. The group is made where the agent calls the tool and handed to the call's writes: the tool context's content, title and wikilink edge writes, and the marker actions that write after the tool returns. Renaming a node and restoring a version group their own writes the same way. The agent's moves are one step as well: `move_node`, `batch_update` and `auto_layout` move through the node service, which records the previous positions once. `auto_layout` moved each node through the store, which records no move, so a layout of the whole graph could not be undone. Within a group the first recording for a node wins, because that is the state undo must return to.

A group holds only the writes handed to it. It was module state, a depth counter, so while any group waited - on a model, or on the backend - every write from anywhere joined it: the user typing in another card during an agent run lost their own undo step, and undoing the run reverted their typing. Registry tools ran outside any group, and marker actions after it had closed, so both left one step per node.

Deleting several nodes at once is one step as well: one undo restores them all, with every edge they had, and one redo deletes them again. A batch delete recorded a step per node, and recorded them before asking the backend, so a refused batch left steps that "restored" nodes still on the canvas. The step is recorded after the delete and holds only the nodes the backend deleted. Its edges are every edge those nodes had, whichever layers the canvas draws: taken from the drawn edges, an edge in a hidden layer was deleted with its node and not restored by undo.

The recorder is connected by the same call that provides the undo handlers, so wiring cannot be done by halves: an unconnected recorder would make every change unundoable, silently.

### Claims the agent can check

The agent said "the graph is now fully connected" when it was not. It had no way to know: connectivity was computed for MCP clients and no tool exposed it to the in-app agent, so the answer could only be a guess.

`get_connected_components` reports how many separate groups the graph falls into and which nodes are in each, and both surfaces offer it. A claim about the graph's shape is one the agent can check before making it.

### Showing agent progress

The task panel shows the steps of an approved plan and how far the agent has got. It can be dismissed, and it sits clear of the canvas toolbar.

Progress never advanced, for two reasons at once. There were two task lists - a ref the tools wrote and the store the panel read - so a plan filled one and the tools the other. And the tools that report progress appeared in no mode's whitelist, so the model could never call them. Both are fixed: the tools write the list the panel reads, and they are offered in execute mode. The list the panel reads also decides which steps exist: `update_task` checked the step against the tools' own list, which every run empties and approving a plan never fills, so every report on an approved plan was refused as an invalid step.

### Rendering the conversation

The model writes markdown, and the transcript renders it. Interpolating the text showed `**emphasis**` and list markers literally.

The reply passes through the same renderer the canvas uses, so it crosses the sanitisation boundary: a model's output is untrusted text like any other.

### Answering a question

A request that asks what the notes say, and asks for no change, is answered: the agent reads what the answer needs and replies.

Every mode's instructions described building. The default mode told the model to read the graph, research on the web, synthesize, draft a plan and request approval, whatever the request was, so a plain question about the workspace set off that whole sequence: nine tool calls and still running, for a question the notes answer.

- The instructions state the rule ahead of the mode's method and say it takes precedence over it.
- For a question the agent makes at most the reads the answer needs - a search of the notes, then the notes the search turned up, or one reading of the graph for a question about the graph as a whole - and then gives the answer as its final message. It makes no plan, requests no approval, changes nothing, and uses web research only when the question asks for information the notes do not hold.
- Whether a request is a question is the model's judgement, stated in the instructions; the request is not classified by pattern matching (Classifying what the user wrote).
- The rule is an instruction to the model, so it lowers the number of calls without bounding it. The gate test checks that every mode's instructions carry the rule, not what a model does with it.

#### Reading the note the question is about

A question about one note is answered from that note. The agent searches the notes with `query_nodes`, reads the hits it needs with `read_node`, and answers.

Asked what one note's subject was for, the agent searched, found the note, and then had no way to read it: the search returned titles only, and the agent had no tool that reads one node. Its only path to the content was `read_graph` in full mode, which sent all 216 notes of the workspace with content in one request, and the provider's gateway gave up waiting for the model. The instructions had also told the model to read the whole graph first for any question.

- `read_node(title)` returns one node's full content and is available in every mode. A title that names no node is reported, so the model can search again rather than guess.
- `query_nodes` returns a preview of each hit's content next to its title, so the model can pick the relevant hit without a second call per node.
- The search term matches the other number of a plural: "FIPs" finds a note titled "FIP" and "FIP" finds "FIPs". The term is matched as typed and, when it ends in a plural suffix, as its stem, provided the stem is at least three characters long so a short word does not match everything. Nothing is inferred beyond that; a term in another language or an irregular plural is matched as typed.
- The instructions say to search and then read the hits, and to read the whole graph only for a question about the graph as a whole, such as duplicates or counts.

### What the agent acts on

A run acts on the nodes that were selected when the user asked. The selection is captured when the run starts and released when it ends.

Reading the live selection instead meant a click made while the model was still thinking redirected the change: a user who asked for one node to be rewritten, then selected another to look at it, had the second node overwritten with the first one's new text. Nothing said so, and before the store took over undo recording, nothing could reverse it.

The capture reaches every surface a tool reads its targets from. It was handed to one adapter that the selection tools do not read: those tools take their targets from the tool context the canvas builds for each call, and that context read the live selection, so the rule held only for the tools that never needed it.

A run paused for approval keeps its capture, because the resumed execution is the same run and must act on the same nodes. The prompt names the same nodes as the tools: the selection it lists, and the nodes it describes when there is a selection, come from the capture. The prompt for an approved plan was rebuilt from the live selection, so a node clicked while the approval dialog was open was listed as selected while the selection tools wrote to the captured ones.

### The prompt field after sending

Sending a prompt empties the prompt field at once. The prompt is shown in the transcript from that moment, so the field has nothing left to say.

The field was emptied only when the run ended. For the length of the run it showed, disabled, the text already standing in the transcript above it, which reads as a prompt that was not sent.

- The field is emptied when the run starts, not when it ends.
- A run that fails with an error puts the text back, so it can be sent again without retyping. Text is only put back into an empty field.

### Dropping a node on the storyline panel

Releasing a drag over the storyline panel adds the node to a storyline instead of moving it on the canvas. The drag handler has to know whether the pointer is over the panel, and the panel is what knows.

That was passed through a property on `window`. Neither side declared a dependency on the other, so no boundary test could express the contract, and the ordering held only because the panel cleared the flag in a deferred callback that happened to run after the drag ended - reordering either handler would have dropped the node on the canvas instead, silently. It is now a named module both sides import.

### Declaring a tool's parameters

A tool's schema says enough for a model to call it without guessing. An array declares what its elements are; eight did not, so nothing told the model whether to send strings, objects, or something else, and a wrong guess arrives as an argument the handler cannot use.

A parameter declared as an object is read as one. `push_task` declared `context` as an object and read it as a string, so every object a model sent was dropped without a word.

An array's declared element type is the type the handler reads. `create_nodes_batch` declared an array of strings and read `title` and `content` off each element, so a model that followed the schema produced a batch of untitled, empty nodes.

Every property in a schema is a parameter the handler reads. `batch_update` carried an `items` property beside `updates`, which is the element type of `updates` written one level too high: it declares a parameter that does not exist and leaves the real array's elements undeclared.

### Deciding an agent run has ended

A run ends when the model calls `done`, or when it asks the user a question the loop cannot answer. It is never decided by reading the wording of a reply.

The wording was read: a reply matching "created", "done", "finished" or "successfully" ended the run. So a message describing what the model was *about to* create ended it with the work undone, and a completion phrased any other way was missed and the loop carried on. This is the pattern the project rules forbid - regex over natural language is fragile and fails on varied phrasing.

A reply with no tool call gets one request to act or to declare itself finished. A model that answers with prose twice has stopped working, whatever the prose says, and the run ends saying so rather than claiming the model reported completion.

Every reply shown to the user as the agent's words is also kept in the conversation the next run sees. Only `done` answers were, so when the agent asked "Which nodes should I connect?" and the user answered "the red ones", the model received the answer without its own question.

### Superseding an agent run

Starting a run while one is in progress supersedes it. The superseded loop is still awaiting its request, so it must not write the new run's state when that request finally rejects.

Each run takes a generation number, and every write to shared state - the running flag, the log, the node's content - happens only while that generation is still current. Without it, the old loop cleared the new run's running flag, pushed into the log the new run had just reset, and could overwrite the new content from a tool call already in flight. Stopping advances the generation for the same reason.

A superseded loop stops iterating rather than merely stopping its writes. Guarding each write leaves the loop running: it keeps requesting completions and keeps executing the tool calls that come back, and a tool that writes through the store rather than through the guarded state still lands on the note. Both run loops check the generation at the top of each iteration and before any write to the node, so a superseded run makes no further request and no further change. The graph agent also checks it before each tool call of a reply: a reply can carry several calls, and the ones after the first ran after Stop, deletions included. The calls it skips are answered as skipped, so the conversation has no call left without a result.

### One path for a tool call

A tool call recovered from the text of a reply is executed on the same path as one the provider returned in `tool_calls`. Models that cannot emit native calls write them as fenced JSON, and that text was executed directly: it skipped the mode allow-list, so a plan-mode model could run a mutating tool the request had stripped, and it skipped the log and the transcript, so the call happened with no line saying so.

- One function handles a call whatever its shape: allow-list, execution, log line, transcript. One function handles the marker the call returns - done, plan created, approval requested, paused - whatever its shape. A recovered call handled only done, so a plan-mode model without native tool calls that asked for approval ran on instead of pausing.
- A message recognised as a tool call is not also appended to the transcript as prose.

### A reply that carries a tool call it could not make

Models that cannot emit native tool calls write them into the text, and they do not agree on how. A reply carrying such markers is never shown to the user as prose: it is not an answer, and rendering it puts raw markup in the transcript where the agent's words belong.

- A format the application can decode is executed on the one path every call takes, with the mode's allow-list, the log line and the transcript record that path applies.
- A format it cannot decode is reported back to the model, naming what it should send instead, so the run continues rather than stopping on a reply nobody can use. The model is told once; a second unusable reply ends the run, as an unusable prose reply already does.
- The user is told the reply could not be carried out, rather than being shown its markup.

One model wrote `call:name(key:value)` with its own string delimiters, and every pattern missed it, so seven node creations and eight edges arrived in the chat as text. The same reply also repeated a key, which is the model's own error: a decoder reports such a call as unusable rather than guessing at what was meant.

### One implementation per tool

A tool call is answered by exactly one layer. The canvas tries the registry, then the marker handlers, then the LLM-dependent tools, and takes the first real answer, so a tool with a real handler in two layers runs the first and the second is dead code that reads as the live one. Four tools had two implementations, and the unreachable copy was the one later edits were made against.

- A registry handler returns `__UNHANDLED__` only when the real implementation is elsewhere.
- A gate asserts that no tool name has both a real registry result and a case in the LLM-dependent dispatcher.

### A whitelist names registered tools

A mode's whitelist filters registered tools, so a name in it that matches no tool does nothing. Such names read as capabilities the mode has: the execute whitelist named tools for reporting progress that were never registered under those names, with a comment citing the rule that requires progress to advance.

- The reachability gate checks both directions: every registered tool reaches a mode, and every name a mode lists is a registered tool.

### Reads that stay live

The agent's view of the workspace is read when a tool runs, not when the agent was composed. The canvas builds the agent's store adapter once at setup, so a value copied rather than exposed as a getter freezes at that moment: the workspace identifier was copied, and after the user switched workspace the memory tools kept writing to the old one.

- Values the adapter exposes are getters.
- The same holds for every composable the canvas sets up: a store array is handed over as a getter, never as the array the store held at setup. The store replaces these arrays rather than changing them. Entity linking received the node list by value, so a node created, imported or loaded later got no entity badges; storylines received the selection and the workspace list the same way. Where a composable needs only store members, the canvas hands it the store itself, whose properties always read the current value; entity linking and storylines are set up this way, and `canvas-composables-live-reads.test.ts` replaces the store's arrays after setup and checks that badges and actions follow.
- A `computed` derives from reactive state. One built from a plain function call has no dependency that can invalidate it and never recomputes, which is how the model and context length reported for a run stayed at the values held when the panel was created.

### Classifying what the user wrote

What the user meant is decided by the model, never by matching patterns against their words. The phrasings are unbounded: a prompt was classified into a graph type and a domain by regular expressions, and a colour criterion was judged literal or semantic by testing whether it contained a quotation mark, the word "of", or a leading capital - so "Papers of Hinton" took the literal path and "papers about learning" the semantic one, for reasons no user could see.

- A classification that changes what the agent does is either asked of the model or removed.
- Where it adds little, removing it is the better fix: the graph-type enhancement appended two lines the system prompt already carried.

### The prompt of an approved run carries its plan

A run resuming after approval is given the plan the user approved. The prompt has a section for it, and the value that section renders from was never assigned, so it could never appear and the model executed approved plans it could not see.

### Retrying a provider failure

A failure that says the provider is busy, unreachable for a moment, or took too long to answer is tried again before it reaches the user. One that says the request itself was wrong is not: retrying a bad key or an unknown model only repeats the same answer more slowly.

A gateway timeout was missing from the list. Something between the application and the model gives up on a slow generation and answers 504, and that is the most ordinary way a long run fails: an agent researching a topic gathers findings for minutes, then asks for an answer carrying all of them, and the proxy in front of the model runs out of patience before the model finishes. A single retry usually carries it. Instead the run ended on the first refusal, with a message reading as an empty object, because a gateway that times out sends no body to quote.

- A gateway status - it timed out, or it could not reach the model - is retried like the other transient ones.
- A status with no body says what the status means, rather than showing an empty body as if the provider had said nothing worth repeating.
- The retries wait for the backend to recover: about 5, 15 and 45 seconds, rather than 1 and 2. A backend that stalls does so for longer than a second or two, so three attempts within three seconds all landed in the same stall and the user saw one failure. The waits are the same for every transient status, since none of them clears in a second.
- Each retry is written to the run's transcript as an action on the current turn, naming the failure and the wait, so a provider that is failing looks different from an application that crashed. Before, the retries were written to the browser console only and the user saw a single final error.
- Stopping the run interrupts the wait. A retry that is waiting 45 seconds would otherwise keep the run alive that long after the user pressed stop.
- A connection the gateway drops mid-body is transient and is retried. Once chat requests streamed, a gateway that had answered 504 to a buffered request instead sent the response headers, waited for the model, and closed the connection, which reaches the application as a body read ending in an unexpected end of file. The text carries no status and matched none of the retry patterns, so the run ended on the first drop.

### Stopping a request

Every model request goes through one queue, one request at a time. Stopping a run rejects its current request at once and frees the queue for the next one; the provider call is left to finish unheard, because the HTTP paths the providers use cannot all be aborted. Stop used to end only the wait between retries, so the call ran on until it answered or timed out, up to five minutes for a local model, and every request queued after Stop, a new run included, waited behind it.

### Reporting a provider failure

A failed request says what the provider said. The message the API returned was parsed and then thrown inside the `try` whose own `catch` replaced it with generic text, so a bad key, a rate limit and an unknown model all arrived as the same sentence.

- The parsed message survives to the caller.
- A failure that is not a connection failure is not reported as one. A malformed chunk from a running server was reported as "Cannot connect to Ollama. Start it with: ollama serve", which sends the user to start a server that is already running.
- Availability is decided by the one shared probe, for every provider. Three providers delegate to it and one re-implemented it by hand, so a change to the shared rule would have skipped that provider silently.
- A request failure that ends a run says how many attempts were made and how long they took, as in "after 4 attempts over 4 min 50 s" or "on the first attempt, after 62 s". A transcript that showed only the final status could not say whether the retries had run at all, and a stall of a minute per attempt looked the same as a refusal that came at once. Stopping the run is not a failure and carries no such note.

### Reading an event stream

A streamed response is split on event boundaries as the specification defines them, which are blank lines with either line ending. Splitting only on `\n\n` meant a server sending `\r\n\r\n` produced no events at all and the stream was reported as having ended before it was complete. Whatever remains in the buffer when the stream closes is dispatched rather than dropped.

### Showing a task's stored context

A task's context is stored as an object and rendered as text. Interpolating it directly printed `[object Object]`, so the context the model pushed came back to it as nothing.

### Reporting what a multi-phase run found

A run that works in phases reports what all of its phases found. The knowledge-base build overwrote its accumulator each phase, so the completion payload carried only the last phase's results, typically the smallest, and what the earlier phases found was dropped without a word. The same holds when a phase comes back incomplete and the build stops to ask for more: it reports everything found so far, taken from each phase in turn; it sent only the incomplete phase's findings.

The build researches and the agent creates the nodes, so the build runs all its phases and reports the findings with the number of nodes asked for. It stopped once the workspace held that many nodes, so in a workspace that already had them it ran one phase; it reported the workspace's node and edge counts as what it built; and its findings were withheld from the agent once the workspace had 30 nodes.

### Where research calls live

One module makes the research calls. Wikipedia search was written three times over, twice in the agent composables and once beside the article fetch it belongs with, with different timeouts and different result shapes, so a fix to one left the others as they were.

### One connection attempt at a time

The server reconnects, and several tool calls can want the link at the same moment. One attempt runs at a time, and a socket it replaces is detached.

Each call made its own attempt: with Nodus down, ten tool calls produced ten reconnection chains, each replacing the socket the others were holding. Handlers on the superseded sockets went on firing. An old socket's opening sent authentication down whichever socket was current, an old socket's reply could mark the connection approved, and an old socket's closing scheduled yet another attempt.

- An attempt already in flight is joined rather than started again.
- A socket that is replaced is closed and its handlers removed, and an event from a socket that is no longer the current one is ignored.
- A disconnection the application asked for does not reconnect. Closing the socket ran the same handler as a dropped link, so a deliberate disconnection reconnected at once.

### Reconnecting to Nodus

The MCP server outlives any one Nodus session, so it reconnects. A tool call attempts a connection when there is none - which the startup message already promised and nothing implemented - and a successful connection restores the retry budget, because a counter that never reset ended reconnection for good after ten drops across a long session.

A connection attempt ends after five seconds if the WebSocket upgrade has not been answered. Nodus can leave its server file behind when it crashes, and another program may later hold that port: one that accepts the connection and never answers the upgrade kept the attempt pending for ever, so the MCP server never started its stdio transport and every tool call waited on that attempt.

### Queueing citation fetches

Each queued paper carries the direction it was queued for. The direction used to be read once when the run began, from a value a later request overwrote: papers queued mid-run were fetched in whichever direction the run started with, and papers already queued could have their direction changed under them.

A lookup that fails, by an error from Semantic Scholar or an exception, ends the run with a message and empties the queue, as cancelling does. The failed paper used to stay queued: asking for it again was refused as "already in queue", and the next different paper queued retried it first.

### Updating edges in batches

**Required behavior:** An MCP client can change the label, direction, or color of many edges in one request. Edges could be created and deleted in batches but only updated one at a time, so relabelling a workspace's edges took one round trip per edge: 63 edges took 63 calls.

- `batch_update_edges` takes a list of updates, each naming an edge by id with any of `label`, `directed`, and `color`. An empty label or color clears it, as in `update_edge`.
- Every item is attempted. The result counts the edges updated and failed and lists each failure with the edge id and the reason, as `batch_update_nodes` does, so an edge that does not exist does not stop the rest and is not silently skipped.
- `success` is true only when no item failed.

### Duplicate edges over MCP

**Required behavior:** `get_duplicate_edges` and `cleanup_duplicate_edges` use the rule the app uses for when two edges are the same: they connect the same pair of nodes by the same link type, and an undirected edge connects its pair in either direction. Two notes can be connected by a wikilink and a citation at once, and neither is a duplicate of the other. Cleanup keeps the oldest edge of each group (by creation time, then id) and deletes exactly the others that `get_duplicate_edges` lists. The tools grouped edges by the pair alone and kept whichever edge was listed first, so cleanup deleted a wikilink or a storyline edge beside an edge of another type.

### Reporting MCP errors

A failure says what went wrong, and its code says what kind of failure it was.

- The code a handler chose is the code returned. It used to be discarded and guessed from the message text, so any message containing "not found" became an invalid-parameters error and every other deliberate code became an internal error.
- A request the user rejected is told apart from one still waiting. Both carry the same code, and treating them alike reported a refusal as "waiting for approval" while the caller's promise never settled.
- Requests still in flight when the socket closes are rejected. A promise nobody will settle looks to the caller like a request still running.
- "Not connected" covers six situations, and the reply names the one that applies, because the advice differs:
    - Nodus was never reached: check that it runs with the MCP server enabled.
    - The link dropped: Nodus closed, or its MCP server was switched off.
    - The server on the port could not prove it is Nodus (Finding Nodus): nothing was sent to it. If it is Nodus, it predates the proof, and the advice is to update Nodus.
    - Nodus said the connection waits for approval: approve the prompt Nodus shows. Only Nodus saying so produces this reply.
    - Nodus refused the connection: the reply quotes Nodus's reason, a declined prompt or a missing client proof, and says that restarting the client asks again. A refused client does not reconnect on its own or when a tool is called, so a declined prompt is not shown again on every call.
    - The handshake did not finish within 5 seconds: Nodus did not answer.
- A tool call waits for the handshake (`prove_server`, then `authenticate`) to finish, at most 5 seconds, before judging the connection. It used to judge as soon as the socket opened, so a trusted client whose token was still on its way was told to approve a prompt Nodus never showed.
- A rejection is recognised by the code and the state it carries, never by the words in its message. The text was matched against "reject", "denied" and "declined", so a refusal phrased any other way read as a wait. The refusal names no request to settle, so the connection itself records it: every later call then says the user refused, rather than that approval is still pending.

### Reading edges by label

**Required behavior:** An MCP client can find the edges with a given label, the edges with none, and the vocabulary of labels in use, without dumping every edge and joining against a node dump. Finding four unlabelled edges among 280, and the 80 distinct labels they carried, needed a full dump and a script.

- `get_edges` filters by `label`, matched exactly after trimming, and by `unlabelled_only`, which keeps edges whose label is null or blank. Both combine with the existing `node_id` filter and the limit and offset.
- `get_edges` with `include_titles` adds `source_title` and `target_title` to each edge, so a small edge query reads on its own. Without it the result is unchanged, since titles enlarge a full dump.
- `get_edge_labels` returns each distinct label with the number of edges carrying it, most frequent first, and the number of unlabelled edges. Labels are distinguished exactly, so `Supports` and `supports` are listed as two entries: the census exists to show such inconsistencies, not to hide them.

### A result keyed by what identifies a node

A result that maps to nodes is keyed by the node's id. Titles are not unique, and keying by title silently merges the nodes that share one: the adjacency list came back with fewer entries than the graph has nodes, and which of them survived depended on the order they were walked. The tool's own description already promised ids.

### Listing nodes by field and by tag

**Required behavior:** An MCP client can shape a node listing to what it needs and can read the nodes carrying a tag directly. A listing of 134 notes with every field overran the client's context, while the compact form lacked the degree, so a tag-driven audit needed a full dump of nodes and edges and a script.

- `list_nodes` takes `fields`, a list of the node fields to return. `id` is always present. `degree`, the number of edges at the node in the workspace, is a field like any other, computed only when asked for. A field name the node does not have is an invalid-parameters error naming the known fields, so a typo does not silently return less.
- `get_nodes_by_tag` returns the nodes whose recorded tags include the given tag, matched without the leading hash and without regard to case, as the tag nodes match. Tag nodes are not themselves listed. It takes the same `fields`, and returns id, title and tags by default.

### A routed tool is an advertised tool

A name the request router accepts is one the server advertises, and the reverse. A name routed but never advertised answers a request no client can send, which is a handler kept alive by nothing; three were in that state.

- Every case the router handles names an advertised tool, and every advertised tool is routed.
- A gate compares the two lists, so they cannot drift apart.

### Tag nodes over MCP

**Required behavior:** An MCP client can see the tags of a workspace with the tag nodes that stand for them, and can regenerate those nodes and their edges from the notes' tags. After a client deleted one tag node it had no way to tell what else had changed, and no way to put the tag layer back other than guessing.

- `list_tags` lists every tag in use, with the number of notes recording it, the id of its tag node when one is drawn, and the number of `tagged` edges at that node. A tag node that no note records any more is listed too, with no notes, so an orphan is visible. Most used first.
- `rebuild_tag_nodes` runs the tag node repair that Settings > Canvas > Repair Tag Nodes runs - merging duplicates, restoring a missing hash, deleting tag nodes no note uses - and then connects every shared tag as loading the workspace does. It reports what it changed: tag nodes merged, renamed and removed, edges repointed, deleted and added.
- The rebuild acts on the workspace open in the app, because the edges it reads and connects are the ones the app has loaded. A connection scoped to another workspace is refused with an error that names both workspaces, rather than silently rebuilding the wrong one. The settings panel and the MCP tool share one repair function, so the two cannot drift.

### An import the built MCP server can resolve

The MCP server is compiled by `tsc` and run by Node as an ES module. Node resolves a relative import specifier literally, so `./readTools` is not found where `./readTools.js` is, and `tsc` copies the specifier as written without reporting it. The tool index imported its six tool groups without the extension; the build succeeded and the server stopped at startup, so no client could connect.

- A relative import or re-export that survives compilation ends in `.js`. Type-only statements are erased and are exempt.
- A gate reads the server's source for such imports, so a build that cannot start fails the tests instead.

### The colour a node is given

A colour set through a tool is the colour the interface offers. The canvas stores a node's colour as a translucent tint and layers it over the surface, so a card keeps its depth and reads the same in light and dark themes, which the palettes are paired to convert between. Anything that needs the colour solid converts it where it is used, as the timeline marks do.

The MCP server kept a second palette of its own: eight saturated hex values. They appear in none of the canvas palettes, so a colour set by an agent matched no conversion and was painted raw, turning a card into a solid slab that ignored the theme.

- A colour name resolves to the palette value the colour bar writes, whoever asks for it.
- Those eight saturated values are recognised as the colours they were meant to be, so the nodes already carrying them correct themselves rather than staying solid.
- The ontology importer kept a ninth: it wrote a saturated purple onto every class node it created, which is how most solid nodes in a vault built from an ontology got that way. It is recognised as the palette's purple, so those nodes read like any other purple one. The same value on a `subClassOf` edge is left as it is, because an edge stroke is drawn as given.
- Grey is recognised even though it is not offered. A node that already carries it stops rendering as a slab, but the bar still does not hand grey out for a node.
- Edges and storylines keep solid values: an edge stroke is drawn as given, a timeline lane is painted opaque on purpose.
- The node palette holds seven colours and no grey, so grey is not offered for a node. It stays available where it already works.
- The row of colours in use offers only what the presets do not. Its purpose is to reach a colour the palette does not carry, so listing a colour that is already a swatch directly below it repeats the same choice twice and crowds out the custom ones it exists for. A colour the current theme's palette does not offer still belongs there, because in that theme it is not otherwise reachable. When every colour in use is a preset the row is empty and disappears, separator included.


### Placing the colour bar

The colour bar, shown while nodes are selected, is centred in the part of the canvas that is left free.

Other layers cover the canvas: the agent panel and the node preview panel from the left, the storyline reader from the right, the minimap in the top right corner. The bar was centred on the whole canvas, so with the reader open its right half ran under the reader, and it lay over the minimap.

- The free part runs from the right edge of the agent panel and of the preview panel, when shown, to the left edge of the minimap, when shown, and of the reader.
- The bar is centred in that part and no wider than it; when its colours do not fit on one line they wrap onto the next.
- The bar follows the reader as it slides, in step with the minimap.

### A node's colour is a colour or nothing

A node's stored colour is a value a stylesheet accepts as a colour, or it is empty. Nothing else is stored, and nothing else is painted.

The MCP colour tools declared their colour parameter as a string and described resetting as "or null", so a caller sent the word `null`. It was stored as the colour. The card background is the colour layered over the surface, and a background written with a word that is not a colour is discarded when it is computed, which leaves the card with no background at all: the card was see-through and the edges behind it showed.

- Resetting a colour over MCP takes JSON `null`, an empty string or the word `null`; all three store an empty colour. A value that is neither a colour name the tools offer nor a colour value is refused with an error rather than stored.
- The store refuses to write a colour that is not a colour value, whoever asks, and writes an empty colour instead.
- A node already holding such a value is reset to an empty colour when the application loads. Measured on the vault this was written against: 4 nodes, all holding `null`.
- The card background is built only from a colour value, so a card is never left without a background.

### Finding nodes by colour

A colour name and its hex value are the same colour. Writes normalise a name before storing it, so reads normalise too - comparing the raw input meant every query by name, which is how the tool documents itself, matched nothing.

### Reporting what a batch did

What a tool reports is what it did. The model reads these strings as the record of the action it just took, so an inaccurate one teaches it something false about the graph.

Two were inaccurate. A batch update counted lines of output rather than nodes, so a node both renamed and moved counted twice, a node whose content changed counted not at all, and titles that matched nothing were counted as updated - it now counts nodes and names what it could not find. And `batch_move_nodes` offered relative offsets that its schema does not accept and its handler does not implement, so a model taking the description at its word would send deltas and move nodes to the wrong place.

### Radial rings

A radial layout places each depth on a ring. When a depth holds more nodes than its ring can seat, it splits across several rings, and each ring seats as many as its own circumference allows.

Capacity was computed from the outermost radius the layout permits, while the nodes were placed at the ring's own radius - a small fraction of it at shallow depths. The branch meant to relieve crowding therefore put over a thousand nodes on a circle with room for a dozen, overlapping them completely: worse than the single ring it replaced. Rings were also sized for nodes the layout then skipped.

**Required behavior:** every ring distance is derived from the size of the cards it has to seat, not from a constant.

- The first ring clears the centre card: its radius is at least the centre's half-diagonal plus the neighbour's half-diagonal plus a gap.
- Adjacent rings are at least a card height plus a gap apart.
- Neighbours on one ring are at least a card width plus a gap apart, which is what a ring's seating capacity is computed from.

The `compact` and `spacious` styles set the gap - 40px and 160px - so they still differ visibly, and neither can place a card on top of another. The constants they used instead (a 300px first ring, 80px between neighbours in `compact`) were sized for the 200x120 default card. A workspace of 356x301 cards put all seventeen neighbours of a hub inside the hub's own card.

### Placing an edge label

A label sits on the curve it belongs to, computed from the four points that define the curve.

`curved` returns exactly those four points. `hyperbolic` returns six - port, standoff, two control points, standoff, port - and its curve is the middle four. Matching only a four-entry path meant hyperbolic edges fell through to the polyline calculation, which treats the control points as places the line passes through, so the label drifted further from the curve the further those points reached.

Labels do not overlap one another or a card. Each label stays on its own edge: its first choice is the spot described above; when that spot's box - the label's text at the size it is drawn at the current zoom - overlaps a label already placed or a card, the label moves to the next point along its own path, trying the middle of the longest segments first and then points nearer their ends. A label on a horizontal segment sits just above it, one on a vertical segment just to its right. When every point is taken, the label goes where it overlaps least. Labels are placed in a fixed order - edges with shorter paths first, since they have fewer places to go, then by id - so the same graph puts every label in the same place. Curved edges offer only their midpoint.

Labels keep their size on screen as the zoom changes, so their boxes in canvas units grow as the view zooms out and the placement depends on the zoom. It is recomputed when the label size changes by a step of 15 %, not on every zoom frame. Before, every label sat at its path's midpoint whatever was there: in a hierarchical layout of 23 labelled edges, labels lay on top of each other ("runs on" over "affects", "firmware" under "blocks main loop of") and behind cards. Measured on that graph, the edges themselves already ran in lanes of their own (two pairs shared a lane, for 23 px), so it was the labels, not the lines, that hid the structure.

### Showing an edge's colour

The colour swatch shown as active is the edge's own colour, and only falls back to the colour its link type implies. Passing just the link type meant a recoloured edge highlighted the swatch for its type instead of its colour.

### Searching inside a node

Match positions come from the text that is displayed. In view mode the highlight walks the rendered text nodes, so offsets taken from the raw markdown were shifted by the frontmatter block and by every syntax character, and the highlight landed on unrelated words. Edit mode was already correct, because the editor holds the body with its frontmatter removed.

### Reducing edge crossings

Ports are spread along a node's side, and the order matters: where a side's port order does not match the direction its edges leave in, those edges cross each other for nothing.

After ports are assigned, they are reordered so neighbouring ports lead to neighbouring nodes. That pass existed, complete and tested, and nothing called it - so no graph ever had its crossings reduced.

### Routing edges around nodes

An edge routes around a node rather than through it. The three-segment router checks each segment for obstructions and inserts a detour perpendicular to that segment: a horizontal segment detours vertically, and a vertical one horizontally.

Each of the three calls passed the opposite of the segment's own orientation, so a horizontal segment was offered a horizontal detour - which cannot clear a horizontal obstruction. Obstacle avoidance therefore never produced a waypoint, and edges ran straight through nodes at every zoom level.

### Re-routing edges during an interaction

**Required behavior:** The edge memo notices every change to node geometry, including geometry the store never records.

- Positions are usually written to the store, which bumps `nodeLayoutVersion`, and the memo keys on that. Neighbourhood mode is the exception: its positions are an overlay, deliberately never written, so leaving the mode restores the canvas exactly as it was.
- Keyed on the version alone, the memo reported a hit on entering the mode and returned edges routed against the positions the nodes had left. On screen the edges became stubs radiating from the focus node while its neighbours sat elsewhere, unconnected.
- The key therefore carries a running total over the displayed positions. It costs one pass of arithmetic and no allocation - cheaper than the edge-id string already in the key - and it notices a move no version counter saw.
- The routing cache under the memo carries the same total. Keyed on the version alone it answered a fresh memo with the paths it had routed against the previous geometry, so the cards moved and their edges stayed where the cards had been.
- The memo key also carries every edge field an edge line copies: label, colour, type, direction and storyline. An edit replaces the edge with a copy and so invalidates the memo, but a key holding only each edge's id and ends reported a hit and handed back the lines with the old values: a new label, colour, type or direction did not appear until something moved a node. The routing cache does not need these fields, because a route depends only on the ends and the geometry.

Edges are re-routed when the graph changes, and live while a node is dragged, because the edges attached to it must follow. A cached path cannot do that.

Zooming is not such a case. Pan and zoom are one container transform, so edge geometry in canvas coordinates does not change and the cache stays correct. Counting zoom as a reason to re-route ran the most expensive path on every recompute while zooming.

### Colouring edges by source card

**Required behavior:** A control next to "Highlight All Edges" colours every edge by the card it leaves: an edge with a colour of its own keeps it, an edge leaving a coloured card takes that card's colour, and an edge leaving an uncoloured card takes one of twelve palette colours: the cards with the most outgoing edges take the palette first, so the big bundles never share a colour while colours are left, and the assignment is the same for the same graph. Resting edges are drawn at 60 % opacity instead of 30 % while the mode is on, so the hues can be told apart. Hovering and selection work as before: the focused card's edges go to the highlight colour at full opacity. The setting is remembered per workspace.

- Why: with the PCB router every trace in a gutter is the same grey at the same weight, and a bundle of eight cannot be followed by eye to where it goes. Hovering shows one card's edges, but reading the graph should not need the pointer. Colouring by source is what board viewers do with nets: a bundle keeps its colour through every bend, so it can be followed.
- Twelve palette colours, not one per card: arrowheads need a marker per colour and a reader cannot tell more hues apart anyway. Two cards may share a colour; their bundles separate where they leave their cards.
- An edge that takes a card's colour takes that colour's hue at full strength for the theme, not the card's own value. Card colours are background tints - 28 % rgba in light themes, near-black in dark ones - so an edge drawn in them all but disappears. The tint was read as hex, which an rgba value is not, and the cyber theme looked up pastel values no palette writes any more, so light-theme edges were drawn in the tint and cyber edges in the card's dark background colour. A custom colour from the picker is used as given, unless the light theme would hide it or it cannot be read.
- Off by default. Plain grey is the quieter picture and the right one for a small graph.
- Source colours are resolved once per change of the edges, the cards or the toggle, in their own computed map, never in the per-hover edge pass. The first version looked each edge's source card up inside that pass with a linear scan of the reactive node array, which cost edges x cards proxy reads on every hover and zoom frame: 560 edges on 200 cards held the web process at 100 % CPU. Each source card is now looked up once per change, not once per edge per frame. Gated by `src/__tests__/color-edges-by-source.test.ts`: a hover looks up only the hovered card, once per pass, and a recompute looks up each source card at most once.

### Showing edges only around the focus

Above its own threshold, the canvas draws only the edges touching what is hovered or selected, plus one hop for context.

This was gated on the unrelated "hide all edges above N" setting, which defaults to 0 - so the path could never run in a default install, and a user who set that setting to 5000 silently also enabled hover-only rendering above 1500, which is not what the setting says.

When a threshold hides edges, the status bar says so: how many edges are hidden, which threshold hides them and what brings them back (hovering or selecting a note for the hover threshold, raising the setting for either). A canvas with no edges and no explanation reads as edges having been lost: a workspace that grew from 375 to 978 edges in an afternoon crossed a hover threshold of 500, and every edge disappeared at once.

Neither threshold applies in bubble mode, where all edges are straight lines on one 2D canvas and drawing them is cheap: the canvas draws every edge, and the status bar counts the edges it draws and reports none as hidden. It once counted the card-mode edge layer, which the hover threshold empties, and read "0/2053 edges, 2053 edges hidden" over a canvas showing all of them.

The Settings switches "Hide wikilink edges" and "Hide storyline edges" choose which kinds of edge exist on the canvas, so they apply in every mode, bubbles and the printed page included. Bubble mode once built its edge list from every edge and skipped both switches, so switching to bubbles brought back the edges the user had hidden.

### How far out zoom goes

The zoom-out floor comes from the content rather than a constant. A fixed floor serves every workspace the same number, and the number that lets a very large layout fit lets a mid-size one shrink to an unusable smudge while a pan crosses hundreds of canvas pixels per mouse pixel.

Deriving it from the fit scale then went too far the other way. The floor was the fit scale less a small margin, capped at half scale, so in any workspace whose content already fits the window zoom-out stopped at 0.5 - which is also the default threshold at which cards collapse to titles. The furthest the view could travel was exactly the point where the collapsed overview begins, so that overview could not be reached at all and zoom-out appeared to stop for no reason.

The floor is therefore set well below the fit scale, and always below the collapse threshold. Whatever the content, the user can pull back far enough to read the graph as titles. The absolute bound still applies for a vast or unknown layout, which is what keeps the smudge from returning.

The zoom buttons zoom about the centre of the viewport, as the wheel and the touchpad zoom about the pointer, so the part of the graph being looked at stays in view. They changed the scale alone, which zooms about the canvas origin, and the view slid towards a corner with each click.

### Semantic zoom collapse

Cards collapse to titles below a threshold the user can set. The collapse state is re-evaluated when the scale changes **and** when the threshold changes; watching only the scale left cards collapsed or expanded until the user happened to zoom, disagreeing with every other view of the same setting.

### Repainting above the LOD threshold

The canvas repaints when anything it draws changes. The repaint watcher must therefore list every prop the draw function reads.

It omitted the highlighted-node set, which is derived from edges as well as nodes. Adding an edge while the selection stood still changed what should be drawn without scheduling a frame, so the canvas kept drawing the previous highlight set until an unrelated pan or zoom.

### Graph size tiers

Three tiers change how the canvas renders as a graph grows: large, huge, massive, in that order. Each threshold is named once and the tiers ascend.

They were inline literals with "massive" at 800 nodes and "huge" at 1000, so a 900-node graph was massive but not huge, and the names carried no information about which came first.

### Detail also drops by zoom

A count tier alone cannot decide how much detail to draw, because a small graph can be drawn at a zoom where none of that detail is legible. Two mechanisms therefore have a zoom tier alongside their count tier, and either one turning on is enough:

| Mechanism | Count tier | Zoom tier |
|---|---|---|
| Bubble mode (`isLODMode`) | more visible nodes than the node threshold, or more edges on screen than the edge threshold | a default-width card would render under 30 screen px, with a floor of 20 visible nodes |
| Single-path edges (`useSimpleEdges`) | the large-graph tier | the 12px edge hit stroke would render under 4 screen px |

The floor keeps a sparse workspace as cards: a handful of nodes costs nothing to draw properly, and bubbling them would only take detail away.

**Two count thresholds, both settings (Settings > Appearance; 500 nodes and 1500 edges by default).** Edges are paint as much as cards are: a workspace of 200 cards and 560 edges was slow to hover and zoom while its node count sat far below any threshold, and the node count alone could never bubble it. An edge is counted as the canvas draws it: when either end is visible, so an edge running off-screen counts and one entirely off-screen does not. The edge default matches the large-graph tier, so nothing changes until a user lowers it for a graph that is dense rather than large.

Without the zoom tier the count tier could never fire for the case that needs it most. Fitting a workspace whose layout spans tens of thousands of canvas px puts every node on screen at once at a zoom near the floor, so viewport culling culls nothing and the node count never changes. A card is a composited DOM subtree of some sixty elements, and the compositor backs each one whatever its size on screen. Measured on a 215-node workspace with a 41,000 x 50,000 px layout: 6 GB of shared graphics memory and a kernel out-of-memory kill as cards, against 476 MB and a live application as circles. Card cost saturates by about 60 rendered cards, so the tier has to be reachable well below any node-count threshold.

### Keeping the webview at 100%

The webview stays at 100% zoom. Only the canvas zooms, and it has its own controls.

WebKitGTK zooms the whole page on Ctrl+wheel from inside the widget, which cannot be prevented from the page: the DOM event's default action is not what performs the zoom, so `preventDefault` has no effect on it. Scaling the interface up put the toolbar and the zoom controls outside the window with no way back, because Ctrl+0 and Ctrl+plus/minus are already the canvas font scale, and once the chrome has scaled away no non-canvas surface is left to Ctrl+wheel over. WKWebView has no such gesture, so this is a Linux problem in practice.

Since the zoom cannot be prevented, it is undone: after any gesture that could have zoomed, the zoom level is set back to 1. Two properties make that workable.

- **Every route is caught, not only the ones the guard can name.** A page zoom changes the viewport, so the webview reports a resize; listening for the resize covers the wheel gesture, the hotkeys, and anything the platform does natively that never reaches the DOM.
- **Resets are coalesced to one per frame.** A wheel burst is dozens of events, and one reset per event would be one IPC call per event.

### Arrowheads above the LOD threshold

An undirected edge has no arrowhead at any zoom level. Above the level-of-detail threshold the arrowhead-suppression flag was hardcoded to false, so an edge with `directed === false` drew no arrow at normal zoom and grew one as soon as the graph crossed the threshold.

A marker id is derived from a colour by removing everything that is not a letter or digit. Stripping only `#` assumed hex, and an `rgba(...)` colour produced an id whose spaces, commas and parentheses are invalid in both an `id` and a `url(#...)` reference, so arrowheads vanished while hovering a colour-tinted node. The marker definition and the reference derive the id from the same function, because they must agree.

### The line under an arrowhead

**Required behavior:** An arrowhead ends the line: the visible line stops inside the base of the head, and the tip of the head marks where the edge arrives. A line keeps a constant thickness on screen, so in canvas units it widens as the view zooms out, while the head had a fixed size of 20 canvas units and was drawn over the last 20 units of the line. Zoomed out, the line was wider than the pointed end of the head and its square end showed through the tip, so a head looked like two barbs on a blunt bar. The head is therefore at least four widths of a highlighted line, and never smaller than the 20 units it has at normal zoom, and the stroked line ends a tenth of the way into the head. The tip lies the arrow offset beyond the end of the routed path, which for an edge arriving at right angles is the border of the node. Routing is unchanged: the routers, the hit area and the label use the full path, and only the visible stroke of an edge that carries a head is shortened, by moving the last point of the path back along its final direction. A final segment shorter than the head keeps a stub, so the head keeps its direction.

### Rendering queued diagrams

A diagram render that arrives while another is in flight is queued with the container it asked for. Replaying the in-flight call's own container rendered that view twice and left the queued caller's diagrams unrendered. The queued container is replayed however the render in flight ends: it found no diagram, Mermaid failed to load, or it rendered. A render that found no diagram replayed its own container, so a reader opened while the canvas rendered a card without diagrams kept its diagrams as source text.

### Depending on what is supplied

A composable moves nodes through the collaborator it was given, not by reaching past it. `pushOverlappingNodes` mutated node objects and called the backend directly, while the same file used its injected `updateNodePosition` two functions away - so coordinate clamping, layout bookkeeping and persistence policy applied to every moved node except a pushed one.

### Frames removed

**Required behavior:** The canvas has no frames. A frame recorded membership by a stored `frame_id`, so resizing or moving it let the box on the canvas and the membership drift apart: a node inside a frame's box might not belong to it, and a member might sit outside it. Grouping is expressed with tags, which name a group without claiming a region of the canvas (docs/design/remove-frames.md).

- On upgrade, a migration gives each member of a titled frame that frame's title as a tag, clears every `frame_id` and empties the `frames` table. Node positions and Markdown files are not changed; the tags are written to the database only.
- A title becomes a tag by the hashtag rule: lowercased; ä, ö, ü and ß transliterated to ae, oe, ue and ss; every other character outside `a-z`, `0-9`, `_` and `-` replaced by a hyphen; hyphen runs collapsed; leading and trailing hyphens removed; cut to 50 characters. "Definitions (Art. 3)" becomes `definitions-art-3`. One rule serves the migration (Rust) and the agent's `tag_nodes` (TypeScript), and both are tested against the same cases.
- The empty `frames` table stays. `nodes.frame_id` has a foreign key to it, and SQLite checks that key on every node insert even when the value is NULL, so without the table no node could be written. Removing the key means rebuilding the `nodes` table with foreign keys off, which risks cascading deletes into edges and storylines for no gain beyond an empty table.
- Vault import places each folder's notes as a cluster; a refresh moves no node. A PDF's section nodes carry the paper's title as a tag, and a Zotero import can tag its citations with the collection name.
- Dragging a node no longer moves its file between folders: that happened only when a node was dropped into a folder frame.
- A gate test fails when frame code appears anywhere but the migration.

Measured at 260930 on a copy of the production database: 45 frames removed, 299 nodes gained a tag (20 members already carried their frame's tag), node, edge and storyline-membership counts unchanged, no node moved.

### Persisting a gesture

A gesture costs one write per thing it moved, not one per event. Dragging or resizing updates positions and sizes in memory while the pointer is down, and the final values are stored once when it ends.

Resizing wrote both position and size on every `pointermove`, so dragging a corner across the canvas issued hundreds of backend calls for one resize. The node drag path already had the mechanism - `skipPersist` on the update, a flush at the end - and the resize path did not use it.

Resizing one of several selected cards gives every selected card the new size, and each of them is stored when the gesture ends. The in-memory update during the gesture must not count as the stored one: the store skips a size a card already has, so the other cards were shown at the new size and came back at the old one after a restart.

### Telling a click from a drag

A click is not a drag. An undo step is recorded only when the pointer actually moved a node.

The set of dragged nodes was derived from the multi-drag baseline, which is captured on `pointerdown` before any movement. So a plain click with several nodes selected ran the whole drop path - for a gesture that moved nothing. A single-selection click took a different branch, so the two behaved differently as well.

### Persisting an interrupted drag

A drag updates positions in memory and stores them once when it ends, so a drag costs one write per node rather than one per frame.

A drag can end without a pointer release: the pointer is cancelled, the window loses focus, or the button comes up unseen. Those paths store the positions reached, the same as a normal release. Clearing the drag state without storing left the node where it was dropped on screen and back at its origin on the next load.

### Syncing wikilink edges

The backend resolver understands folder path links and `#section` anchors as well as plain titles. The local resolver matches exact titles only, so it is a fallback for running without a backend, never for a backend that failed.

Treating any rejection as "no backend" ran the local resolver against edges the backend had created, which it could not see and therefore deleted. A single transient failure destroyed real edges, with nothing reported. Whether a backend exists is checked directly, and a backend that fails leaves the edges exactly as they were.

Import resolves wikilinks with the same backend resolver as the sync, and canvas navigation uses the same frontend resolver as link rendering. Each carried its own copy, so a link could lead to a different node depending on where it was followed.

### Changing an edge's type

An edge's type is stored before the change is shown. The unique constraint covers source, target, and link type together, so setting a type that already connects the same two nodes fails, and the message says so.

Showing the change without storing it left the edge reverting on the next reload.

### Reading frontmatter on either line ending

A file written on Windows, or by any tool that writes CRLF, opens with `---\r\n`. Testing for `---\n` alone read such a file as having no frontmatter, which had two consequences: writing the file back dropped its metadata, and content that carried its own block was given a second one. One function answers "does this open with a frontmatter block", and every caller uses it.

The closing fence is a line that is exactly `---`, so a `---` inside a value does not end the block early.

### Exporting an OKF bundle

An exported document carries exactly one frontmatter block: the one built for the export, from the node's current metadata.

A file-backed node's content already holds a block, because Nodus writes one into the file. Prepending without removing it produced two, and every reader treats the second as body text. The export strips whatever block the content opens with, then writes the block it built.

A concept's description, in its document and in the bundle index, is the first line of the body that is not empty and not a heading, at most 150 characters. It is read after the block is stripped: read before, every file-backed concept was described as `type: Note`.

Every document is written inside the folder the user chose. A document's folder is named after its node type, and a node type is free text that the app or an MCP client sets, so the name keeps only the type's letters, digits, `-` and `_`, with any other run of characters made one `-`. Joined on as it was, a type such as `../../x` wrote the document outside the chosen folder.

### One schema, however you got there

A database created by a fresh install and one upgraded through every migration must end up with the same schema. Two mechanisms broke that:

- Migration 008 rebuilds the `edges` table with a three-column unique constraint and a `storyline_id` foreign key. Its guard checked only the constraint. A fresh install gets that constraint from 001, which cannot reference `storylines` because 002 creates that table afterwards, so 008 was skipped and the foreign key and `idx_edges_storyline` were never created. The guard now requires both, so 008 runs wherever either is missing.
- The `frames` table was defined in 001 and again in 007. Only the first definition applies: `CREATE TABLE IF NOT EXISTS` finds the table already there and does nothing. The two disagreed on nullability, default sizes, and the delete behaviour of the workspace foreign key, so 007 described a schema no database has ever had.

A dangling storyline reference follows from the first of those. Without the foreign key, deleting a storyline leaves edges pointing at a row that is gone, and storyline-filtered queries return them.

Two gates hold this: no table may be defined by two migrations, and no migration file may go unapplied.

### Splitting text into chunks

Long text is split into overlapping chunks for the model, breaking at a paragraph, sentence or word boundary so a chunk does not end mid-thought. Each chunk starts a little before the previous one ended, so context carries across the boundary.

The start of the next chunk must advance by at least one character. An overlap at least as large as the break point resolved to a start of zero, which left the remaining text unchanged and the loop running forever - a hang rather than a slowdown, with no output and no error.

### Validating caller-supplied paths

A path the interface names is not a path the user chose. Commands that act on the filesystem using a path from the webview must check it against the workspace vaults before touching it, using `validate_path_in_workspace` for an existing path or `validate_target_dir_in_workspace` for a directory that may not exist yet.

The rule applies to the path a command *stores* as well as the path it reads: a command that records a node's file path without validation hands an unchecked path to every later command that trusts it.

Creating a node with a file path is such a command: `create_node` checks the path as `update_node_file_path` does. Until this rule it stored whatever path it was given.

A command that moves or removes the file at a stored path checks that path again at that moment, against the vaults alone: a stored value is only as trustworthy as the check made when it was stored, and the grant for a dropped file covers reading it, not moving or deleting it. Deleting a node whose file lies outside every vault deletes the node and leaves the file where it is; no watcher reads outside the vaults, so the node cannot return from it. Deleting a workspace with its files removes only files inside a vault and lists the others among the files left on disk. Until this rule both moved or removed whatever file the stored path named.

**Choosing a vault (required behavior).** The vault list is what every other check compares against, so a vault folder cannot be validated against it; it must come from the user instead. The backend owns the folder dialog (`pick_folder`) and records each folder chosen there for the session. A command that defines or walks a vault - setting a workspace's vault, importing a folder, watching it, linking or syncing its files - accepts a folder only when it was chosen in that dialog during this session or is already a workspace's vault, which covers restarting the watcher at launch. The filesystem root and the home folder itself are refused as a vault, whatever chose them: a vault there would put every file of the account inside the boundary. `validate_vault_folder` holds this rule.

Until this rule the interface picked the folder with its own dialog and passed the path to these commands, which stored and walked any folder they were given. Code running in the webview could therefore name the home folder as a vault and, with it, read any file the account can read.

Everything else fails the gate: a command with a caller-supplied path parameter that performs a filesystem operation must call a validator, and the gate has no exemptions.

### Webview permissions

**Required behavior:** the webview holds only the plugin permissions the interface uses. Each permission in `src-tauri/capabilities/default.json` is a door into the backend for any script that runs in the page, so an unused one is reach without purpose. The file-system plugin was registered and its permissions granted although the interface reads and writes files only through the backend's commands, which check every path; the permissions let page code read the app's own data folder, the database included, past those checks. It is removed, as are the dialog permissions, now that every dialog is opened by the backend. A gate test fails when a capability names a plugin the interface never imports.

### API keys

**Required behavior:** API keys are kept in the operating system's credential store - the macOS Keychain, the Windows Credential Manager, or the Secret Service (GNOME Keyring, KWallet) on Linux - never in the webview's `localStorage`. The keys are those of the LLM providers, the web search service and Zotero; the Zotero key can rewrite and trash the user's library. `localStorage` is a plain file in the app's data folder, so a backup, a synchronised home folder or another program running as the user carried every key with it.

- The keys are kept together as one entry, service `nodus`, account `api-keys`, holding a JSON object from key name to key. One entry means one access prompt: macOS asks again for each item after an update changes an unsigned app. The backend reads the entry with `get_api_keys` and changes one key with `set_api_key`, where an empty value removes it. Only the names of the keys Nodus uses are accepted - `llm-<provider>`, `web-search` and `zotero` - and no other credential in the store is reachable through these commands.
- The interface reads the keys once at startup into memory and reads them from there; a key entered in Settings is written to the store at once.
- Keys found in `localStorage` from an earlier version are moved to the store at startup and then removed. A key whose move failed stays where it was, so a missing store never loses a key, and the move is tried again at the next start.
- When the store cannot be reached - on Linux without a Secret Service - Settings says so beside the key field. The key entered is used for the session but not kept.
- The keys still pass through the webview, which sends the requests that carry them. Sending those requests from the backend would keep the keys out of the page entirely; that is not done yet.

A gate test fails when the interface writes a key to `localStorage`.

### Inline styles in notes

**Required behavior:** a note's inline styles format its text and cannot place anything over the window. Notes arrive from imported vaults, MCP clients, agents and Zotero, so their HTML is untrusted, and the sanitiser keeps the `style` attribute for colours and emphasis. A style is reduced to text properties - `color`, `background-color`, `font-weight`, `font-style`, `font-size`, `text-decoration`, `text-align`, `vertical-align` - and every other property is dropped. Until this rule a note could carry `position: fixed` with a large `z-index`, cover the whole window with an invisible link so that any click opened a site of its choosing, or draw an imitation of an app dialog over the real one. When the sanitiser returns no result, the note renders empty; its unsanitised HTML is never shown in its place.

### Dependency advisories

Dependencies are checked against advisory databases as a release gate: the Rust crates against RustSec with `cargo audit`, and the npm packages the app and the MCP server use at run time against the npm registry's advisories with `npm audit --omit=dev`. The dependency bounds already cover day-to-day drift, so a per-push check would spend CI minutes on a constraint that is already enforced statically.

- The Rust gate fails on any advisory that is not listed in `src-tauri/.cargo/audit.toml`.
- The npm gate fails on any advisory against a run-time package, in the root lockfile or in `packages/nodus-mcp-server`. Development-only packages (the build and test tools) are left out: they never run on a user's machine. Without this gate a critical advisory in the MCP server's `cross-spawn` reached `main` and was found only by Dependabot.
- Each accepted advisory records why it cannot be fixed here. An entry kept after its dependency is upgraded hides a real advisory behind a stale exception, so the list is reviewed on upgrade.
- The advisory databases are fetched from outside services. When a fetch fails the gate reports "not checked" and passes: someone else's downtime is not a finding about this code.

### A created plan is presented

Whether the user sees a plan must not depend on the model making a second call. The prompt asks for `request_approval()` after `create_plan()`, and when the model skipped it - or called `create_plan` twice and then described the plan in prose - the plan existed in state with no dialog and nothing to approve, so the user was asked "would you like me to proceed?" in chat text they could not edit.

- Creating a plan opens the approval dialog, where its steps can be edited, added to, removed, approved or rejected.
- `request_approval()` remains for the model to call and opens nothing that is already open.
- Creating a second plan replaces what the dialog shows rather than opening another.
- A click outside the dialog does not close it. The dialog appears when the agent has a plan, often while the user is clicking on the canvas, and closing only hid it: the plan stayed pending with no way to reopen it, so the agent waited for an answer the user could no longer give. It closes through its close button or Escape.

### One creator per plan

A plan is created once, by whoever handled the `create_plan` call. The marker processed after the call must not create it again: the second creation replaced the real plan with one holding no steps, `requestApproval` refuses a plan with no steps, and so no approval dialog appeared. The agent reported that it was waiting for approval on a plan the user was never shown, then retried and wrote the plan into the chat as prose instead.

- A `__CREATE_PLAN__` payload that names an existing plan is passed through untouched.
- A payload carrying steps and no plan identifier is created, which is the path where nothing has created it yet.
- Requesting approval twice for the same plan opens one dialog.

### Saving edits when the open node changes

Both editors debounce writes, so a write can still be pending when the node being edited changes - clicking a wikilink in the fullscreen view swaps the open node within the debounce window. A pending write belongs to the node whose keystrokes armed it, not to whichever node is open when it fires.

- A scheduled write records the node it was armed for, along with the title and body to store.
- Changing the open node flushes the pending write first, then loads the new node.
- Closing the editor flushes rather than drops.
- The editor writes only the fields edited in it. A title or text changed elsewhere while the editor is open - by the vault watcher, the agent, an MCP client or a sync - stays as it is unless the user edits that field; writing the buffers back on close reverted such a change whenever a note was opened and closed again.
- An editor opened for one field, such as a date, a tag or the link picker, belongs to the node it was opened on. Changing the node closes it without writing, so nothing typed for one node is written into another.
- A request to the node agent belongs to the node it was sent from. The text and title the agent returns are written to that node, and into the editor only while that node is still the one open, even when another node was opened while the agent was working.

Without this, the write compares the new node's stored text against the previous node's buffer, finds no difference to make, and the previous node's last keystrokes are lost with nothing reported.

### Enforcing the file size limit

The 1000-line limit existed only as prose in the project rules, and seven files had grown past it. A rule with no gate erodes silently, so the limit is enforced as a ratchet: the files already over it are recorded with the line count they had when the gate was added, and the gate fails when any of them grows or when a new file crosses the limit.

- A recorded file may shrink freely; shrinking past 1000 lines removes it from the list.
- A recorded file that grows fails the gate, so splitting is the only way forward.
- A file not on the list may not cross 1000 lines at all.
- The gate covers every tree of shipped code: `src/`, `src-tauri/src/` and the MCP server package's `packages/nodus-mcp-server/src/`.

This enforces the limit from where the codebase actually is rather than blocking every commit until seven files are split.

### Log level

Twenty-five call sites called `logger.debug()`. None could ever emit: the threshold was `info` in development and `warn` in release, and nothing could set it lower, so every one of those messages was written and never seen. Detail nobody can turn on is not logging.

- The threshold defaults to `info` in development and `warn` in a release build.
- **Settings > General > Advanced** selects the threshold, including `debug`.
- The choice persists across restarts, so a user reproducing a problem is not re-selecting it after every relaunch.
- Changing the threshold takes effect for subsequent messages without a reload.

### Persisting animated positions

**Required behavior:** A layout animation moves nodes for the duration of the animation; only where they land needs storing. Writing every intermediate position issued one database write and one IPC call per node per frame - roughly 18,000 for a 600ms animation of 500 nodes, of which 500 mattered. This is the same defect the drag path already solved with `skipPersist`, and the animation must use it too.

- Frames update in-memory positions only.
- A frame applies all of its positions as one batch: the moving nodes are looked up through one map and the layout version changes once. Applied one node at a time, every write searched the whole node list and announced its own layout change; with 333 cards moving in a 1000-node workspace that cost 10.9 ms per frame (261001), two thirds of a 60 fps frame before any card moved on screen, and the animation stuttered. As one batch the same frame costs 0.8 ms.
- The final positions are persisted once, when the animation completes.
- An animation superseded by another persists what it reached, so a position is never left unsaved.

### Choosing a workspace

**Required behavior:** The workspace list is searchable, sortable by last use, name or creation date, and says how large each workspace is.

- The workspace scopes the canvas, search, the agent's context and file sync, so choosing one is the most consequential control in the toolbar. A plain dropdown of every workspace in creation order stops being usable somewhere around a dozen entries; this installation has thirty-seven.
- Typing filters the list by name, ignoring case and accents. The keyboard alone can reach any workspace: arrows move, Enter switches, Escape closes.
- A sort control in the list header offers three orders, and the chosen one is remembered across sessions:
    - **Last used** (default): workspaces in the order they were last opened, most recent first, then the never-opened ones by name. Every opened workspace is tracked, not only the latest few, so the order covers the whole list. Recency reflects how the list is actually used; the name order underneath keeps a workspace findable before it has been opened.
    - **Name**: alphabetical, ignoring case and accents, as the filter does.
    - **Created**: newest first, by the workspace's stored creation date, so a workspace made yesterday is at the top even if it was never opened.
- Last use is recorded in the app's local storage when a workspace is chosen in the switcher. Opening a workspace through MCP or the agent does not count as a use.
- Filtering narrows the list and keeps the chosen order.
- Each row carries its node count, taken from the nodes already in memory rather than a query, so the list says which workspaces hold work and which are empty.
- The default workspace, which holds the notes of no named workspace, is a row pinned above the others in every order, with its node count; the filter matches its name like any other. When the dropdown was replaced the list had no row for it, so only Settings could return to it.

### Workspace settings

**Required behavior:** The workspace editor offers only what is stored, and stores everything it offers.

- Creating a workspace stores no vault path. The vault is chosen in the workspace editor, which stores it there. The create command carried a vault path field that no caller ever filled, under a key the backend did not read, and both are gone.
- Restoring a deleted workspace restores its vault path and its sync setting.
- The description field is removed. No workspace description is stored anywhere, so text typed there was discarded on save.
- A rename that fails is reported. A new workspace is opened only after it has been created.
- A workspace delete the backend refused leaves the workspace in the list and the delete dialog open, and is reported. It was removed from the list anyway and reported as deleted, while it and its notes stayed in the database and returned as an orphan.
- Deleting the open workspace closes it as switching away does: the watcher on its vault stops and the default workspace opens with its own nodes and edges. Setting the open workspace to the default one directly left the watcher running, so changes in the deleted workspace's vault were filed under the default workspace, and the canvas kept the deleted workspace's edges.
- Deleting a workspace with "Keep original markdown files" unchecked permanently deletes the files of its nodes, as the dialog warns. A file that cannot be deleted is reported: the workspace is still deleted, and the notice names how many files remain on disk. Failures used to reach only the log, so the user was told the workspace and its files were gone while some files remained.

### What a card's chip row shows

A card's chip row surfaces the OKF frontmatter, which is stripped before the body is rendered and so appears nowhere else on the card. That is the date and the status.

Tags were shown there too, and a tag is not frontmatter: it is written as a `#hashtag` in the body, the body is what the card renders, and a sync keeps the node's tag list in step with it. A tag shared by more than one note is also drawn as a tag node with edges to the notes carrying it. So a chip was a fourth appearance of a fact already in the text, already in the preview and already on the canvas, and it took the bottom strip of every card that had one - space the preview is otherwise sized to use.

- Tags are read in the text, and followed through their tag nodes.
- Tags are edited by typing in the body. A chip that wrote the tag list directly could set a tag the body did not contain, which is the same duplication in the other direction, and only the body keeps the note and its file agreeing.
- A tag used by a single note still describes that note and is kept. What did not scale was drawing a node for it: one per distinct tag put 606 tag nodes into a workspace holding 360 real ones.

### Connecting tags on load

The pass that connects tagged notes walks the workspace that is open, because that is the workspace whose edges are loaded.

Its guard against making a connection twice checks the edges the application holds, and those are fetched for one workspace. The loop walked every node in the database. So for a note in any other workspace the guard saw no edge, concluded the connection was missing, and asked for one that already existed - which the database refuses, once per note, on every load. A vault of several workspaces produced a wall of failures saying a link could not be created, for links that were all present already.

- The loop and the guard see the same workspace. A note elsewhere is connected when its own workspace is opened and its edges are loaded.

### Tag nodes belong to a workspace

A tag node is looked up in the workspace of the node being tagged. Reusing a tag node from another workspace linked nodes across workspaces, where no view shows the link.

### Tags are not read from code

A `#word` inside a fenced code block or an inline code span is literal text, not a tag.

The scan read the whole body. A Mermaid diagram styles its nodes with colour codes (`classDef process fill:#f3e5f5`), so each colour became a tag on the note, and two notes with diagrams shared those tags and were joined through tag nodes named after colours.

- A fenced block opens on a line starting with three or more backticks or tildes and closes on a line of the same character at least as long; an unclosed block runs to the end of the text. An inline span is delimited by equal runs of backticks and does not cross a blank line.
- Tags recorded before this rule are withdrawn when their workspace is loaded or switched to: a recorded tag that the note's text holds only inside code, or only where a tag cannot start (see Tags start a word), leaves the note, its `tagged` edge is deleted, and the tag node goes when nothing else uses it. Measured on the vault this was written against (11,471 notes with content): 16 recorded tags on 5 notes.
- The withdrawal is limited to the open workspace, whose edges are loaded, so a tag and its edge leave together. It runs before the pass that connects tags, so that pass does not connect a tag about to be withdrawn.
- A tag added by hand that the text also holds only inside code is withdrawn as well; the two cannot be told apart from the stored data.

### Code is literal

Rendered Markdown treats a fenced code block and an inline code span as literal text: `$...$` in code is not math and `[[...]]` in code is not a wikilink. Code is found by one function, `splitCode` in `contentParser.ts`, which the tag extractor uses as well, so tags, math and links agree on what code is.

Math was cut out before Markdown was parsed and wikilinks were converted after, both over the whole text: `echo $HOME/$USER` in a code span became a Typst formula, and `[[x]]` in a code block, or in a Mermaid diagram, a link.

### Tags start a word

A `#` followed by a word is a tag only where the `#` starts a word: it does not directly follow a letter, a digit, `_`, `/`, `#` or `&`, it does not open a Markdown link target (`](#`), and it is not inside a `[[wikilink]]`. The extractor and live preview read the same pattern (`HASHTAG` in `contentParser.ts`).

The `#` was matched anywhere. The heading of `[[Page#Section]]`, the fragment of a URL and the local name of an ontology IRI (`owl#Thing`, `oeso#Leaf`) became tags, tag nodes and edges between unrelated notes.

- Punctuation before the `#` does not stop a tag, so `(#Findable, #Accessible)`, `**#AIRegulation**` and `"#tag"` are read. A rule requiring whitespace before the `#` would have dropped 146 tags written that way in the vault this was measured on.
- Recorded tags the earlier rule read and this one does not are withdrawn on load by the same pass as tags read from code (see Tags are not read from code). Measured 2026-12-18 on a database of 13,941 notes: 521 notes in 13 workspaces lose 508 distinct tags, nearly all ontology IRIs in imported ontologies, wikilinked headings and issue numbers inside wikilinked titles.

### Edge layers per workspace

**Required behavior:** Which edge layers the canvas draws - manual, storyline, wikilink and tag - is remembered for each workspace and holds across a restart. The manual, storyline and wikilink toggles were kept in memory only, so they reset on every launch and applied to every workspace alike; the tag layer was saved by the Settings checkbox alone, once for all workspaces, and the canvas's own tag toggle saved nothing.

- The four layers are saved together for the open workspace whenever one is switched, from the canvas's edge filters or from the Settings > Canvas tag checkbox, which switch the same value.
- The canvas's other edge settings are kept per workspace too and are read again when the open workspace changes: colouring edges by source card, the edge count above which edges show only around the focus, the edge label size, and hiding wikilink and storyline edges. The canvas is not recreated on a switch, and it read them once, so every workspace showed the values of the first one opened, and colouring by source card was saved under that workspace.
- Opening a workspace restores its layers. A workspace with none saved shows the manual, storyline and wikilink layers, and the tag layer as the earlier global tag setting had it.
- The layers are a view choice: they never create or delete a node or an edge, and MCP clients read the graph whatever is drawn (MCP reads are independent of the canvas layers).

### Collapsing a tag

**Required behavior:** A tag node can be collapsed: the notes carrying the tag are no longer drawn, and the tag node stands for them with its links to the rest of the canvas. A workspace of a few hundred notes showed every one of them, or one neighbourhood at a time; nothing folded a group away while keeping its connections visible (Lanum, *Visualizing Graph Data*, ch. 8.2; Ware, *Information Visualization*, ch. 10, elision).

- Collapsing changes only what the canvas draws. The store's node and edge lists are unchanged, so search, the agent, MCP, storylines, printing of selected cards and exports see every note and edge, and no position, node or edge is written. The canvas derives its drawn set from the store's in one place, and every drawing path - cards, bubbles, edges, routing, the minimap - reads that set.
- The members of a tag are the notes with a `tagged` edge to its tag node. A note with several collapsed tags is hidden by the tag collapsed first, and counts only toward that tag's edges.
- The tag node stays at its position and shows the number of notes it holds. Each drawn card linked to hidden notes gets one edge to the tag node, labelled with the number of edges it stands for; edges between hidden notes, and the members' `tagged` edges, are not drawn. These stand-in edges exist only in the drawing: they cannot be selected for editing, relabelled or deleted.
- Selecting a hidden note expands the tag that hides it, whatever selected it: search, a link, the contents sidebar or MCP `focus_node`.
- Layouts and physics mode arrange the cards that are drawn. Hidden notes keep their positions, so Expand returns every note to where it was.
- A collapsed tag node is drawn even while the tag layer is hidden, because it stands for notes that are not drawn either.
- The collapsed tags are remembered per workspace across restarts. A collapsed tag whose node no longer exists is forgotten.

### One tag node under concurrent callers

A tag has one tag node per workspace however many callers ask for it at once.

Finding a tag node and creating it when absent are two steps with a wait between them: the node exists in the application only once the database has answered. Two passes that connect tags can run at the same time - loading a workspace starts one, and the body scan that finishes after it starts another - and an edit can tag a note while either runs. Each caller looked, found nothing, and created a node, so a tag new to the workspace got two nodes with the same title, one holding a single edge and the other the rest.

- A creation in progress is shared: a caller asking for a tag whose node is being created waits for that node instead of creating another.
- Creations are distinguished by workspace and by the tag compared without regard to case, the same identity the lookup uses.

### Creating a comment

A comment is created the same way from the storyline panel and from the reader. It carries the type the user chose and the meta header that records it, and it is anchored into the node it comments on. The panel wrote neither and did not anchor, so a question or a todo created there was shown as a plain note.

### Checking outbound URLs

**Required behavior:** A URL that the interface or the agent asks the backend to fetch is checked before any request is made.

- Only `http` and `https` are allowed.
- Link-local addresses and cloud metadata services are refused however they are written: as an IPv4 literal, an IPv6 literal, an IPv4-mapped IPv6 literal, or a hostname that resolves to one. The check applies to the address the request connects to, so a name that resolves differently on a second lookup cannot pass it.
- Localhost stays reachable, because local model providers (Ollama, LM Studio) and the Zotero API run there.

### Requests to outside services go through the backend

**Required behavior:** A request to a service outside the application is made by the backend HTTP command, not by the web view.

The web view of the packaged application connects only to the hosts its content security policy lists. The Zotero Web API and the Wikipedia requests of the agent's research tool were made with the web view's own `fetch` to hosts the policy does not list, so they worked in a development build, which carries no such policy, and were refused in the installed application.

- The frontend reaches outside services through one function, which hands the request to the backend when running in the packaged application.
- A direct `fetch` is permitted only in the files a gate test lists, each for a host the policy names: the local Ollama server and the Semantic Scholar API.

### MCP reads are independent of the canvas layers

**Required behavior:** An MCP connection reads the graph as data: the nodes and edges of its workspace, whatever the canvas is currently drawing. The edge reads already ignored the layer toggles, but the node reads went through the canvas filter, which hides tag nodes while the tag layer is off, and the edge reads were derived from those nodes. With the layer hidden, the default, an unscoped connection listed no tag nodes and no `tagged` edges, and reported a graph without a tag type.

- The store exposes the workspace's nodes as data, independent of the tag layer toggle, beside the nodes it draws. The graph edges as data derive from the data nodes, not from the drawn ones.
- The MCP adapter reads nodes and edges from the data views. The layer toggles change what the canvas draws and nothing an MCP client sees.
- A scoped connection already read the workspace's nodes directly; the unscoped one now reads the same set for the open workspace.

### Workspace scoping for MCP connections

**Required behavior:** A connection scoped to a workspace sees that workspace, consistently. Scoping only the list getters produced a store that contradicted itself: a listing returned the target workspace's items while a lookup of those same ids failed, because it resolved against whichever workspace the user happened to have open.

- Single-entity lookups resolve within the connection's scope, exactly as the list getters do. An id a scoped listing returned must be usable by every operation that takes an id.
- A scoped store derives its lookups from its own scoped collections rather than from the application's, so the two cannot drift.
- A write lands in the connection's workspace, as its reads come from it.
- A write to the workspace open in the app goes through the live store, so it appears on the canvas immediately. Edge writes for a scoped connection bypassed the live edge store even when the scoped workspace was the open one, and the edges stayed invisible until the workspace was reloaded. Only a write to a workspace that is not open goes to the database alone; it appears when that workspace is opened.
- Storylines are scoped like nodes and edges. They were read and written through the application's open workspace throughout, so a scoped connection listed the wrong workspace's storylines and created its own in the wrong place.
- An unscoped connection follows the workspace open in the app, for lookups as for lists. Its node lookup searched every workspace's nodes, so `get_node`, `update_node`, `delete_node` and `create_edge` accepted ids of workspaces its lists did not show, and an edge could join two workspaces.
- A scoped connection reads its workspace's storylines from the database. The app holds only the open workspace's storylines, so a connection scoped to another workspace listed none and could not find its own.
- Adding, removing and reordering the nodes of a storyline are refused on a connection scoped to a workspace that is not open, with the names of both workspaces, as `rebuild_tag_nodes` is. These operations work out the storyline's chain edges from the edges and node order the app has loaded, the open workspace's, and write them through the live edge store; for another workspace the chain came out missing or wrong. Creating, renaming and deleting a storyline name it by id and write to the database, and are allowed.
- A store that scopes some of its methods and inherits the rest cannot be read for what it does. Each method is either scoped or recorded as independent of the workspace, and a gate holds the list.

### Creating an edge by node titles

**Required behavior:** An MCP client can create an edge by naming its endpoints by title, so a small addition does not need an id lookup for each end. Ids stay the precise address: a title names a node only when it names exactly one.

- `create_edge` takes `source_title` and `target_title` as alternatives to `source_node_id` and `target_node_id`. Each end may be given either way, and an id and a title may be mixed.
- A title matches a node of the connection's workspace by its whole title, ignoring case and surrounding whitespace. A title no node has is an invalid-parameters error, and a title several nodes share is one too, listing the ids it names, so the client can choose rather than have one chosen for it.
- An end given neither way is an invalid-parameters error.

### Deleting a merged wikilink edge

**Required behavior:** A merged wikilink edge is undirected because both nodes link to each other; it stands for two wikilinks, one in each file. Deleting it removed the link from the source's content only, so the next wikilink sync saw the surviving link in the other file and recreated the edge - the user deleted it and it came back.

- Deleting an undirected wikilink edge removes the wikilink from both nodes' content.
- Deleting a directed one removes it from the source only, as before.
- Removing the wikilink is an edit like any other. It is recorded as an undo step and saved through the store, so the node's checksum stays current and the watcher does not read the file back as an outside change.

### Deleting an edge that held back a wikilink

**Required behavior:** A wikilink gets no edge of its own when its two nodes are already connected by another edge, so a pair is never joined twice. Deleting that other edge left the pair unconnected although the text still linked them, until the source's text next changed. Converting drawn edges to wikilinks - write the link, then delete the edge - disconnected the graph without a message.

- Deleting an edge that is not a wikilink edge syncs the wikilinks of both its nodes, so a link it held back gets its edge at once. This holds for every way an edge is deleted: on the canvas and through the MCP tools `delete_edge`, `batch_delete_edges` and `delete_edges_for_node`.
- Undoing the deletion restores the edge and removes the wikilink edge the deletion brought back, since the restored edge holds it back again.

### Agent log contents

**Required behavior:** The log is where the user looks to see what the agent actually did, so every tool call appears there: its name, a short summary of its arguments, and whether it succeeded. Recording tool calls only in the chat transcript left the log showing prompts and warnings but never the actions between them.

- One line per call, with arguments summarised rather than dumped, so a run of fifty calls stays readable.
- A failed call is marked as failed with its error, since a silent line reads as success.
- Clearing the log is drawn with a bin, in the standalone log panel and in the agent panel alike; a cross means closing. The standalone panel drew the same cross for both, side by side, so the header read as two close buttons and the one that discards the log could not be told from the one that hides it.

### Tool reachability

**Required behavior:** A registered tool that no mode exposes is dead code, and a prompt that documents such a tool is worse - it instructs the model to call something the request does not contain. Both existed: 27 of 71 registered tools reached no agent surface, and the system prompt described five of them to the model in detail.

- Every registered tool is reachable from at least one agent mode, or is listed as deliberately unexposed with the reason.
- A tool the system prompt documents must be reachable, without exception: promising a capability that cannot be called is the defect the ledger exists to prevent.
- A gate compares the registry against the mode whitelists and the ledger, so a tool added without exposure fails the build rather than sitting unused.

### Answering questions about the app

**Required behavior:** The agent knows what Nodus can do from the same feature catalog that writes the starter note "What Nodus can do" (Starter Content), so a question such as "how do I put my notes on a timeline?" gets the place in the app, not a guess.

- The system prompt lists every catalog entry by its id and English name. It does not carry the descriptions, so the list costs a few hundred tokens at most.
- The read-only tool `app_guide(feature)` returns one entry in the app's language: what the feature does, where it is in the app, and the starter note to try it on or what it needs from outside. An unknown id returns the list of ids. Both modes offer it, so the agent can answer while it plans.
- The agent suggests at most one feature in a reply, and only one that serves the request in front of it; a feature that needs something from outside is suggested with what it needs.
- A test fails when the prompt omits a catalog entry or names the tool without exposing it.
- MCP clients have the same tool, so an assistant connected from outside can answer the same question. Such a client has no system prompt from Nodus, so `app_guide` without a feature returns the catalog: each id with its name in the app's language. With a known id it returns that entry's id, name and the same description the in-app agent gets. An unknown id is refused as invalid parameters, with the ids in the message. The answer reads no graph data, so it is the same whatever workspace the connection is scoped to.
- The in-app tool and the MCP handler read one function of the catalog, so the two cannot describe a feature differently.

### Plan approval summary

**Required behavior:** The approval dialog exists so the user can see a plan's effect on the graph before consenting to it. A summary that understates that effect is worse than none, because it invites consent the user would otherwise withhold.

- A count of nodes is only stated when the plan names them. A step that names its targets contributes those targets; the summary says how many and can list them.
- A step that names no targets has an unknown scope: it may touch one node or every node in the workspace. The summary says the scope is unstated rather than counting the step as one node - counting steps and labelling them nodes is how a step rewriting 317 nodes was presented as editing one.
- Counts and scope warnings are derived from the same source the executor uses, so the summary cannot drift from what the plan does.
- The summary, the step labels and the headings are in the user's language, with the plural chosen by the count. They were English sentences beside translated buttons, so a user of another locale was asked to approve a plan described in a language the rest of the dialog did not use.

### Anchored nodes

**Required behavior:** A note about a passage belongs at that passage. A comment that floats between sections says only which node it concerns, leaving the reader to work out which sentence provoked it - and the position is lost as soon as the text is edited anywhere above it.

- The anchor is a `[[wikilink]]` written at the point in the text it refers to. The text is the anchor, so it survives editing here, in Obsidian, or in any other editor, and needs no stored offsets that a later edit would silently invalidate.
- The reader shows every wikilink as an inline link, at every width; the links sidebar shows the linked node beside it. Links used to expand into callouts carrying the linked node's content at full width, which inserted whole notes mid-sentence: a chapter referenced inside a parenthesis opened inside the parenthesis.
- A link whose target does not exist is marked missing, as it is elsewhere.
- The links sidebar gives every link the reader shows one card, level with it. Cards are built from the rendered links, not from the section's Markdown: they were placed by counting rendered links, so any difference between the two counts misplaced cards out of view.
- The cards scroll with the text: they sit in the same scroll container, so the browser moves both together and no script runs while scrolling. Cards moved by script in response to scroll events trailed the natively scrolled text. Links are measured when the rendered content changes, relative to the text column, where their offset does not depend on scrolling.
- Creating a comment writes such a link at the anchor point, so a comment is an anchored node rather than a separate kind of thing.
- A comment is a normal note. What makes it one in a storyline is its comment header (`<!--comment-meta:...-->`, holding its kind and whether it is resolved) and its place in the storyline; the storyline views recognise it by the header. There is no comment node type: it was one, and a dashed border on the canvas came with it, so a note an agent wanted set apart became a "comment" that no storyline had asked for. The tools refuse `comment` as a node type.

### Reading a single node

**Required behavior:** Reading is currently only reachable through a storyline, so a node that belongs to no storyline cannot be read at all.

- Any node can be opened in the reader on its own, showing its text at full width, using the same reader the storylines use rather than a second implementation.
- The single-node reader is reachable from the node itself on the canvas.
- Storyline operations are unavailable while a single node is being read, because there is no storyline for them to act on. Adding, removing and reordering reached a placeholder storyline built from the node, and the refetch that followed replaced the node with the storyline read before it.
- The scroll position of a single node is not remembered under a storyline. It was saved under the storyline read before it.
- Opening a storyline in the reader clears any single node being read. It was cleared only by the reader's close button, so reading one node and then opening a storyline showed that node again instead of the storyline.

### Layout of a selection

**Required behavior:** A selection is an instruction. Every node the user selected takes part in the layout, and a node that is silently left where it was reads as the layout being broken - which is how it looked when nodes belonging to a frame were filtered out of a selected layout without a word.

- With a selection, exactly the selected nodes are laid out.
- Without a selection, the whole graph is laid out.
- The radial layout is the exception: its selection names the centre, not the nodes to arrange, so it needs exactly one selected node. With none or several selected it moves nothing and shows a hint toast asking for one node to centre on. It used to do nothing without a word, which read as a broken control. In neighbourhood mode the focus node is the centre and no selection is needed.

### Card border style

**Required behavior:** A card's border is solid or dashed. The colour bar, shown while cards are selected, has a dashed-border button: it gives the selected cards a dashed border, or a solid one when all of them are dashed already, and shows as active in that case. The style is stored with the node (`border_style`: empty for solid, `dashed`) and drawn wherever the card is, printed and exported pages included. The agent's and MCP's `create_node` take `border_style` (`solid` or `dashed`).

- The style is a look and nothing else. A dashed border used to come only with the comment node type, so setting a card apart meant giving it a type with a meaning it did not have.
- Upgrading turns every node of the former comment type into a note with a dashed border, so those cards look as before. Measured on the vault this was written against: 10 nodes, 7 of them live and 3 in the trash; none carried a comment header, so none was a storyline comment, and their text is left as it is.

### Pinned cards

**Required behavior:** A card can be pinned from its context menu ("Pin position"; "Unpin" when every affected card is pinned). A pinned card keeps its position: the grid, force, hierarchical and smart layouts arrange the other cards and leave it where it is, physics mode treats it as an anchor, and it cannot be dragged, though it can still be selected, edited and resized. The store refuses every position write for a pinned card, so no path that moves cards, including the agent's tools, can move one. A pinned card shows a small pin in its top-right corner. The flag is stored with the node (`is_pinned`).

- Why: a layout is a starting point, and the cards the user has placed by hand are the part worth keeping. Without pinning, one layout run throws away every manual placement.
- The layouts exclude pinned cards from the set they arrange rather than routing around them: the grid and hierarchical algorithms have no notion of fixed obstacles, so a pinned card can end up under the new arrangement. That is visible at once and fixed by one more layout run with the card unpinned, or by moving the others.

### Placing a new card

**Required behavior:** A card created without a position never lands on another card, and a card created for something it links to lands beside that card. An MCP `create_node` without coordinates placed every card at (100, 100), one on top of the other, and the agent placed new cards in a fixed grid at the centre of the view whatever was already there; either way the user had to find them and drag them apart, and the spatial order they had built was lost (Pinned cards).

- MCP `create_node` takes an optional `near`, the id of an existing card; the agent's `create_node` takes `near` as the title of an existing card. The new card is placed beside that card. A `near` that names no card is an error that names the missing card, so the caller can correct it rather than have the card land somewhere arbitrary.
- Coordinates given with the call are used as given; `near` is ignored then.
- Otherwise the new card, 200 × 120 px unless sized, takes the first free position among candidates around its anchor: to the right of it, below, to the left, above, each 96 px from the anchor's edge (the gap the grid layouts leave), then the same four directions one card and one gap further out at a time. A position is free when the card, with a 24 px margin on every side, overlaps no card of the workspace.
- Without `near`, the anchor is the point the caller placed cards at before: (100, 100) for MCP and the centre of the view for the agent. The first candidate is that point itself, then positions around it as above, so cards created one after another lie side by side.
- The agent's batch tools - `create_nodes_batch`, `generate_sequence` and `research_topic` - keep their grid from the centre of the view, but each card takes its grid point only if that is free, else the nearest free spot by the same search, clear of the workspace's cards and of the cards placed before it in the same call. Only `create_node` searched; the batch tools laid their grid over whatever was there.
- Placing a card never moves another card.

### Hierarchical layout spacing

**Required behavior:** A hierarchical layout places nodes as close together as they can go without overlapping. Nodes in the same rank are 24 px apart and consecutive ranks are 60 px apart, which keeps the edges between them visible. A gap that labelled edges cross is larger by the room their labels need beside those edges (Placing an edge label): two label rows when the ranks run top to bottom, the longest of those labels when they run left to right. The labels are measured at the size they are drawn at the lowest zoom that shows them (the edge label zoom threshold, 0.5 by default), where they are largest in canvas units; a gap no labelled edge crosses stays at 60 px. With 60 px everywhere, a 26-edge test graph viewed at 0.57 zoom had 7 labels on another label or on a card, as many as label placement could not move apart; with the label room it has none.

- Gaps are measured between card borders. The layout sizes each node by its stored width and height (default 200 x 120), which is the size the card renders at, so no gap is needed to absorb a size mismatch.
- The spacing is defined once, in the layout module. The canvas layout command does not pass values of its own.
- The ranks and the order within each rank come from dagre; the positions along a rank do not. dagre leaves room in every rank for the edges it would draw through it: an edge spanning several ranks gets a placeholder in each rank between, and on the 40-card test graph that was 1058 placeholders, a median gap of about 1000 px between neighbours in a rank, and a layout 4600 px wide. The canvas routes its own edges and never uses dagre's. So after dagre a compaction pass (`rankCompaction.ts`) re-places the cards along each rank: packed to the gap, each centred over the cards it connects to in the neighbouring ranks as far as the packing allows, order preserved. The same graph is 1800 px wide with a median gap of 30 px.

The gaps were 150 px within a rank and 360 px between ranks, three times the height of a default card between consecutive rows. The canvas command also passed its own values over the module's defaults, so the layout had two spacings and the one in effect was not the one the module declared.

### Edge handles

**Required behavior:** An edge that is live along its whole length fires during ordinary mouse travel. In a window that does not fill the screen the pointer crosses a border constantly - reaching for another application, the dock, the desktop - and every crossing opened a panel the user did not ask for. The gesture has to be aimed to count.

- Each edge is active only over a handle centred on that edge, not along its full length. A push registers when the pointer is inside the edge band *and* within the handle's span.
- The handle spans a fraction of the edge, bounded so it stays aimable on a small window and does not become an entire edge on a large one.
- Handles are drawn on screen. A gesture that requires aim must show where to aim, and a visible handle answers the discoverability problem the first-run coach addresses in words.
- The handle geometry has one definition, used by both the gesture and the drawing. A handle drawn anywhere other than where the gesture listens is worse than no handle at all.
- Handles never take pointer events. They mark a region; the canvas underneath stays fully interactive.
- **The gesture is live only while the window is in full screen.** A window edge that is not a screen edge is crossed constantly - reaching for another application, another window, the desktop - and aiming at a handle does not stop the crossing from being accidental. In full screen the window edge is the screen edge, the pointer stops there, and a push against it can only be deliberate. Windowed, the panels open from their toolbar buttons, as the timelines sheet already does. The handles are drawn only when the gesture is live, so an inert edge is never marked.
- **Only the left and right edges carry a gesture.** The bottom edge raised the timelines sheet after a short dwell and the top edge closed it again. A dwell is not an aimed gesture: panning the canvas towards the bottom of the window rests the pointer in the band for far longer than the dwell, and the sheet unfolded during ordinary work. Narrowing the gesture to a mouse fixed it only for pen and touch, because a mouse is exactly what pans the canvas. A sheet that covers the lower half of the screen is too disruptive to open on an ambiguous signal, so it opens from a toolbar button - a control the user can see, aim at, and choose. The edge stepper still supports a bottom and top step; nothing is wired to them.

### First-run gesture coach

**Required behavior:** The edge-step gestures are the canvas's primary navigation and are invisible: nothing on screen suggests that pushing the pointer against a screen edge reveals the storyline overview, or that the left edge reveals the agent. A user who never discovers them never finds those features at all.

- After onboarding, a coach teaches one gesture at a time, in the order a new user would need them: storylines (right edge), agent (left edge).
- **A lesson exists only for a gesture that exists.** The coach taught the bottom-edge timelines dwell; when that gesture was removed the lesson could never be performed, and the tour would have stalled on it forever. Removing a gesture removes its lesson in the same change. Timelines are not taught, because a visible toolbar button needs no teaching.
- A lesson advances only when the user actually performs the gesture, not on a timer or a click. Reading about a gesture is not learning it, and the coach exists precisely because the gesture is hard to guess.
- The coach can be skipped at any point, remembers that it has been completed or skipped, and never appears again.
- It listens to the same edge-step events the application already uses, so it cannot drift from the gestures it teaches: if a gesture stops firing, the lesson stops advancing.

### Updates

**Required behavior:** An installed copy checks for a newer release on startup and tells the user, rather than leaving them frozen on whatever version they first downloaded. Without this, every fix reaches only people who happen to visit the download page again.

- The check runs once per launch, in the background, and never blocks the canvas. A failure to reach the network is silence, not an error: being offline is the normal case for a local-first application, not a fault to report.
- When a newer version exists the user is told what it is, and can open its release page to download it; nothing downloads, installs or restarts on its own.
- The backend asks the GitHub releases API of this repository, a fixed address, and offers a version only when it is newer than the installed one. A pre-release, beta or release candidate, is offered only to someone running a pre-release. Versions order as beta, then release candidate, then full release: `1.8.0-beta.3` < `1.8.0-rc.1` < `1.8.0`. The release page link is checked to belong to this repository before it is shown.
- There is no in-place installer. Installing an update in place needs the updater's signature check, and that needs a signing key, which does not exist yet (development.md > Release signing). The updater plugin was registered with an empty key while no signed manifest was ever published, so the check never found an update and the install path could only fail or, depending on how the updater treats an empty key, accept an unsigned payload. Until signing exists the notice links to the release page, where the checksums are published (Getting Started > Installation).
- The setting is user-controllable and persisted: automatic checks can be turned off entirely in Settings > General, in which case the app never contacts the update endpoint.

### Snapping to the grid

**Required behavior:** Snap to grid and the grid size are one setting per workspace, read by everything that places a card: dragging, resizing, creating a card on the canvas and agent placement (`snapToGrid` in `useCanvasSettings`).

- The grid button in the canvas controls and Settings > Canvas > Snap to grid change the same stored value; either change reaches the open canvas at once, and switching workspace reads that workspace's value.
- Grid size is 5 to 100 px, default 20; a stored value outside that range, or not a number, reads as 20.
- Both settings were stored and never read: the canvas snapped to a hard-coded 20 px, and the toolbar toggle was not kept, so snapping was off after every restart.
- Snapping is off by default. The earlier stored value is not read: it defaulted to on and was written whenever any canvas setting was saved, so it does not record a choice. The setting is stored under a new key and starts off for every workspace.

### Settings

Settings modal with six tabs: General, Appearance, Canvas, AI, Citations, Integrations.

**General:**
- Language selector (en, de, fr, es, it)
- Collapsible About & License section
- Collapsible Advanced section with workspace diagnostics (scan for node counts per workspace, recovery)

**Appearance:**
- Theme selection grid (built-in + custom), delete custom themes
- Display options

**Canvas:**
- Snap to grid toggle, the same setting as the grid button in the canvas controls
- Grid size (px)
- Edge style (straight, orthogonal, diagonal, curved, hyperbolic)

**AI:**
- LLM Features toggle (show/hide AI prompts)
- Provider selection (Ollama, OpenAI, Anthropic, OpenAI-compatible)
- Streaming toggle (optional)
- API key, base URL, model selection
- Max tokens, context window, timeout
- Neighbor context limit
- Web search API key (Tavily)
- System prompt customization

**Citations:**
- Zotero connection (library access, collection import)
- Citation import via BibTeX / CSL-JSON

**Integrations:**
- MCP server controls

**Content Rules (System Prompt):**
- Title = label, Content = substance
- No meta-commentary
- Be concise: data, definitions, or markdown only

### MCP Server

Workspace scoping: each connection can target its own workspace via `list_workspaces` / `set_workspace` (id or name), independent of the workspace open in the app — multiple agents can work different workspaces in parallel. An unscoped connection follows the open workspace. Scoped reads serve that workspace's nodes, edges, and storylines; node creation lands there; scoped changes stay off the user's undo stack.

Creating a workspace: `create_workspace` takes a `name` and returns the new workspace's `id` and `name`. The workspace is created as the New Workspace dialog creates it - empty, with no vault folder and sync off - and appears in the app's workspace list at once. It changes neither the workspace open in the app nor the scope of the calling connection; the client calls `set_workspace` to work in it. The name is sanitized as in the dialog. A name that is empty after sanitizing, or that matches an existing workspace or `Default` without regard to case, is rejected as invalid parameters: `set_workspace` resolves a name to the first match, so a second workspace with the same name could not be reached by name.

Connection trust: a client proves that it runs under the user's account before Nodus considers it at all. With its answer to `prove_server` (Finding Nodus, below) the server sends a random `challenge`, fresh for each connection. The client's `authenticate` request carries `client_proof`, the SHA-256 of `client:<secret>:<challenge>`, computed from the secret in `~/.nodus/mcp-server.json`. A connection that sends anything but `prove_server` and `get_status` before a correct proof gets an error, and a wrong or missing proof refuses the connection; neither ever reaches the approval prompt. A process of another account on the same machine can reach the loopback port but cannot read the file, so it cannot ask the user for access. The `client:` prefix keeps the server's own answers from serving as a client proof: those hash `<secret>:<nonce>`, which starts with the secret, a hexadecimal string. A process of the user's own account can read the file and pass the proof; it can read the user's files directly as well, and the approval prompt is the only check against it.

A proven client's first connection requires user approval in the app. On approval the server issues a random token whose SHA-256 hash is stored in the `mcp_trusted_clients` table; the client persists the token (`~/.nodus/mcp-token`) and presents it in the `authenticate` request on later connections, which are then approved without a prompt. A token unused for 90 days no longer verifies, and the client is asked for approval again. Settings > Integrations lists the trusted clients, each with the name it gave, when it was approved and when it last connected. Forgetting one revokes its token alone; Forget all revokes every token. The name is reported by the client, not checked, so the dates are what tells two clients with the same name apart.

**Finding Nodus (required behavior):** the client sends its token only to the Nodus that issued it. When the server starts it writes its port and a fresh random secret to `~/.nodus/mcp-server.json`, readable only by the user's account, and removes the file when it stops. The client connects to the port in that file, sends a random nonce in a `prove_server` request, and continues only when the answer is the SHA-256 of `<secret>:<nonce>`; only then does it send `authenticate` with its token, or anything else. Without the file, or with a wrong answer, the client refuses to talk to the server. A program that took the default port 9742 before Nodus started - Nodus then moves to the next free port - is never contacted, and one that took the port of a stale file cannot answer the proof. Until this rule the client sent its token to whatever listened on 9742, which then had the user's trusted access, and could answer the user's assistant with text of its choosing.

**Connecting a client (required behavior):** the client ships with the app. Settings > Integrations named `npx nodus-mcp-server`, a package that was never published, so a user who followed the setup could not connect.

- The release bundles the MCP client into one JavaScript file with its dependencies and installs it with the app as a resource. Running it needs Node.js 18 or later and nothing else: no npm install, no clone.
- Nodus copies the bundled client to `~/.nodus/mcp/nodus-mcp-server.mjs` whenever it starts the MCP server or shows the setup, and the setup names that copy. The resource's own path is not stable: the Linux AppImage mounts the app at a new path on every launch, and an update or a moved app would leave a configured path pointing at a missing or older client. Copying on each start keeps the client the same version as the app.
- Settings > Integrations shows the setup for this installation: a JSON entry for Claude Desktop's configuration file and a `claude mcp add` command for Claude Code, each with a copy button. Both name the client by its absolute path on this machine, and Node by its absolute path when Nodus finds it on the user's login shell `PATH`: an MCP host starts the client with a minimal environment, in which a bare `node` or `npx` is often not found. When Node is not found, the setup says `node` and the panel states that Node.js 18 or later must be installed, and that its full path may be needed.
- The panel states that the client connects to the running app, so Nodus must be open with the MCP server enabled.
- The panel's text comes from the locale files, in every supported language; the locale parity gate fails on a key missing from any of them.
- The client package is marked private, so it cannot be published to npm by mistake. Its README describes the bundled client and building it from source.
- Only a packaged build carries the client: `src-tauri/tauri.bundle.conf.json` declares the resource and builds it before bundling, and `make build` and the release pass that file to `tauri build`. Tauri refuses to compile when a declared resource is missing, so declaring it in `tauri.conf.json` would break `cargo test` and every check that compiles the crate without building the client first. A development build shows the setup for `packages/nodus-mcp-server/dist/index.js`, built by `npm run build` in that package.
- Gate tests fail when the panel or the client's README names `npx nodus-mcp-server` or a global npm install, when the package is not private, when the bundle config does not declare and build the client, and when `make build` or the release workflow build without it.

```yaml
resources:
  - graph://nodes/{id}
  - graph://workspaces/{id}
  - graph://canvas/{workspaceId}

tools:
  - create_node
  - update_node
  - link_nodes
  - search_nodes
  - get_context      # Returns relevant nodes for a query
  - get_neighbors    # Returns connected nodes
```

---

## Monetization

### Open Core Model

| Component | License |
|-----------|---------|
| Desktop app | Open source (trust, academics) |
| Obsidian bridge | Open source |
| Local AI | Open source |
| Sync server | Proprietary |
| Team features | Proprietary |
| Enterprise features | Proprietary |

### Pricing

| Tier | Price | Features |
|------|-------|----------|
| **Free** | EUR 0 | 3 canvas boards, local only, Ollama, no mobile |
| **Pro** | EUR 10/mo | Unlimited boards, EU sync, mobile access, PDF import, Typst export |
| **Team** | EUR 15/user/mo | Shared workspaces, real-time collaboration |
| **Enterprise** | Custom | SSO, audit, self-hosted, SLA |

**Free Tier Limits (Critical for Conversion):**
- 3 canvas boards maximum
- Local only (no cross-device sync)
- No mobile access
- Ollama AI allowed (local)
- Obsidian bridge allowed

**Pro Value Prop:** Not just "sync" — **Cross-device intelligence**
- Desktop LLM summarizes node → appears summarized on phone
- Seamless mobile capture → lands on desktop canvas

### Competitive Pricing

| Competitor | Price | Our Advantage |
|------------|-------|---------------|
| Heptabase | EUR 12-18/mo, no free tier | Limited free tier + open source |
| Notion | EUR 10/mo, US cloud | EU sovereignty |
| Obsidian Sync | EUR 8/mo | More features, graph-first |

### Revenue Target

**Full-time: EUR 15K/month**

| Year | Pro | Team | MRR |
|------|-----|------|-----|
| 1 | 500 | 50 | EUR 5,750 |
| 2 | 1,500 | 200 | EUR 18,000 |
| 3 | 3,000 | 500 | EUR 37,500 |

---

## Technical Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| Frontend | Vue 3, TypeScript | Proven, ecosystem |
| Canvas | **DOM + SVG + Canvas 2D** | DOM cards for text and editing, SVG edges, a 2D canvas above the LOD threshold |
| Desktop | **Tauri v2** | Small binary (~10MB), Rust security, native WebView |
| Database | **SQLite** via `sqlx` | Embedded, WAL mode, no server to run |
| Content | **SQLite**, mirrored to .md files | SQLite holds every node's text; a node with a file is kept in sync with it (see Storage of node text) |
| State | Pinia | Vue standard |
| Math | **@myriaddreamin/typst.ts** | Typst WASM, sub-second rendering |
| Editor | CodeMirror 6 live preview; plain `textarea` on cards and in the reader | Markdown edited as text and drawn rendered in place (see Live preview editing) |
| Layout | D3-force | Force-directed auto-layout on import |
| Edge Routing | Custom PCB-style | Lane-based routing with GridTracker, obstacle avoidance |
| File Watch | Rust `notify` crate + **file locking** | Prevent corruption with Obsidian |
| Sync | *Not implemented* | Planned: CRDT merge of canvas positions only, never text |
| Backend | Rust (Tauri commands) | Local file, database and watcher work; no sync server exists yet |
| Hosting | *Not implemented* | Planned for sync: EU, GDPR-native |

### Critical Architecture Rule

**Separation of Concerns:**
- **SQLite:** Node text, metadata, canvas positions, edges, tags
- **.md files:** A synced copy of a node's text (Obsidian compatible); a node may have none
- **CRDTs (planned):** Would sync canvas positions across devices only

**Never** store CRDT binary data in the same column as Markdown content.

### Why No "Conflicting Copies" (Unlike OneNote)

OneNote creates duplicates because it syncs at file/section level. Nodus avoids this:

1. **Local-first:** All edits happen locally. No internet needed.
2. **CRDT sync for positions (planned):** would sync node x,y coordinates, NOT text.
3. **File locking:** Rust acquires lock on .md when open in Nodus.
4. **Checksum detection:** SHA-256 detects external changes.

### Canvas rendering

**As built.** The canvas is drawn with DOM, SVG and a 2D canvas. There is no WebGL renderer, and no GPU rasterisation of nodes or edges.

| Layer | Technology | What it renders |
|-------|------------|-----------------|
| Node cards | DOM components | Text, math, editing affordances |
| Edges | SVG | Connections, arrowheads, hit areas |
| Dense mode (over the LOD threshold) | Canvas 2D | Nodes collapsed to circles |
| Pan and zoom | One CSS transform on each layer, node cards included | Composited by the GPU; per-frame JavaScript is zero |

**Why DOM rather than WebGL:** editable text, text selection, accessibility and the existing math rendering all come free in the DOM and would have to be rebuilt against a WebGL renderer. The cost is that layout and paint run on the main thread, so the work scales with the number of *visible* elements.

**Pan and zoom (required behavior):** Every layer - frames, edges, and the node cards - lives inside a container that carries the single pan-and-zoom transform. A card's own style depends only on its canvas coordinates, never on the current scale or offset, so panning and zooming update one container style and composite on the GPU. The previous arrangement positioned each card in screen coordinates, which recomputed and patched every visible card's style on every frame: 24 ms per frame at 500 nodes, measured, against a 16.7 ms budget. Text crispness is unchanged: cards already applied `scale()` in their own transform, which rasterizes identically to a parent transform. A test holds the invariant that a card's style is independent of scale and offset.

**How it scales instead of using the GPU:**

1. Viewport culling keeps off-screen nodes out of the DOM entirely.
2. Above the LOD threshold (500 visible nodes by default) node cards are replaced by circles drawn into a single 2D context.
3. Edges have a single-path fast mode, and a user-configurable threshold that hides them entirely.

**Required behavior:** this section describes what exists. An earlier version of it specified a PixiJS/WebGL renderer that was never built, while the main canvas component was named after it - and a real zoom optimisation was removed in the belief that the absent renderer made it unnecessary. Documentation that describes an intention as an implementation is worse than no documentation: every later decision reasons from it. A gate test fails if the source claims a WebGL or PixiJS renderer again.

---

### Hovering a card

**Required behavior.** Hovering a card lights its edges and its neighbours and must cost a frame, not a pause. Measured on 2026-11-11 on a 216-card, 973-edge workspace at 49% zoom with 43 cards mounted, a hover took 500 to 600 ms on the way in and the same on the way out; the user's report was "it's not keeping up".

**What it cost, and the rule each cost left behind:**

1. *Trimming every path under its arrowhead, on every hover.* `shortenPathEnd` ran two end-anchored regular expressions over each routed path; with no start anchor the engine tried a match from every character of a path hundreds of characters long, and the trim was recomputed for every candidate edge whenever the hover changed. 459 ms per pass over 1,087 edges, measured, against 8 ms once the patterns run on the trailing run of coordinates only. The trimmed paths are a computed of their own, keyed by the routing and the line width, so a hover never recomputes them. **Rule:** nothing that is the same for every hover is computed per hover.
2. *Every card re-rendered.* A card re-renders when a prop changes by reference. Three did on every hover: its style object (rebuilt per render, and with it a title fit that measured text on a canvas), its linked-entity list (a fresh empty array for a card without any) and the class object of its own template, which read the shared hover id from the store. Each is now stable while nothing about that card changed: the style is cached by its inputs, the empty list is one shared constant, and the hover id is read into a boolean of its own, which only changes for the two cards it concerns. **Rule:** a card's props are the same objects until the card itself changes.
3. *The edge layer repainted whole.* With script down to 30 ms a hover still took half a second, all of it paint. Changing one path in the edge SVG - its opacity, its class, its position in the document - repainted every path whose box the change touched, and routed paths overlap each other across the viewport, so one change cost as much as painting the layer: 220 to 350 ms on 350 paths, measured by changing a single attribute. A `filter: drop-shadow()` on lit edges and a 150 ms transition on stroke opacity added their own repaints on top. The edges now live in two SVG layers, each composited on its own: a base layer holding every edge in its plain form, which nothing about the hover touches, and a focus layer holding the lit edges only, drawn again on top of their plain selves. The rest dim while a focus is lit by the base layer's opacity, a compositor change, and the glow is a wide translucent stroke under the line, not a filter. **Rule:** a hover writes nothing into the base edge layer. A test holds the base layer's markup equal with and without a lit edge.

**Measured after the change,** same workspace, same zoom: a hover takes 60 to 140 ms on the way in and 60 to 80 ms on the way out, 20 ms of it script. What remains is the focus layer's paint, the neighbour cards' glow and, where cards are collapsed, the hover tooltip.

### Zooming a canvas of cards

**Required behavior.** A zoom frame updates the container transform and nothing per card or per edge (see Canvas rendering above). Measured on 2026-11-11 while zooming out from 58% on the same workspace, frames grew with the number of mounted cards - 0.5 s at 31 cards, 1.6 s at 90, 2.9 s at 142 - and the switch to dense mode took 5 s. Script was a fraction of each frame; the rest was style, layout and paint.

**What broke the rule:**

1. *Two widths sized from the live scale.* Card borders and edge strokes are drawn in canvas units but meant to read as 2 px and 1.5 px on screen, so both were recomputed from the scale on every frame. A border change restyles every mounted card and a stroke change rewrites every edge path - at 30% on 71 collapsed cards and 563 paths, 0.9 s and 1.2 s a frame against 0.1 s for the transform itself. Both are now sized from a *style scale* (`useStyleScale`): held while a gesture is live, and taken in steps of 1.5x, so a short zoom restyles nothing and a long one restyles once, when it ends. Within a step a 2 px border is between 1.6 and 2.4 px on screen. The border is written once, as a custom property on the nodes layer, not per card.
2. *An unused prop.* Every card received the live scale as a prop it never read, which re-rendered every card on every frame. Removed.
3. *Edges entering the viewport.* Viewport culling admitted edges as the zoom uncovered them, and each admission was a change to the edge layer, which repaints whole (see Hovering a card). The culled edge set is now held while a gesture is live; the edges around what the zoom uncovered arrive when it ends.
4. *One painted surface for all cards.* The nodes layer was one composited surface whose bounds were the union of its cards. A card mounting outside the bounds so far grew the surface and re-rasterised every card in it; zooming out mounts cards at the periphery on every frame, so every frame paid it - 180 to 420 ms on 93 collapsed cards, measured by moving one card outside the bounds, against 1 ms for a move inside them. Each card is now a compositing layer of its own (`will-change: transform` on `.node-card`), so a card mounting paints that card. A test holds the rule.

What remains per frame is the transform, the paint of the few cards staged in that frame, and the collapse or dense-mode switch when the zoom crosses those thresholds. **Measured after the change,** the same zoom-out from 58% to 2%: 12 s of frames became under 2 s, the switch to dense mode 7 s became 0.2 s, and a frame in dense mode 50 ms became 15 ms. Frames in which a batch of cards mounts still reach 300 to 600 ms at 50 to 90 mounted cards; the staging budget and the cost of a card's first paint are the next things to look at.

---

## Implementation Roadmap

### Recommended Approach: Hybrid (Bottom-Up + Visual)

Given the priority on data integrity (no OneNote-style conflicts), but also need for momentum:

| Week | Focus | Deliverable |
|------|-------|-------------|
| 1 | Rust backend | File watcher, checksum logic, SQLite writes |
| 2 | Canvas MVP | Canvas with mock nodes (hardcoded JSON) |
| 3 | Integration | Canvas reads from SQLite, displays real nodes |
| 4 | Editing | Inline text editing in nodes |
| 5 | Connections | Draw edges between nodes |
| 6 | Obsidian import | Parse vault, auto-layout, wikilink → edges |

### Development Milestones

| Step | Task | Success Metric |
|------|------|----------------|
| 01 | Initialize Tauri v2 + Vue project | App opens in <0.5s |
| 02 | Implement Rust file-watcher for test folder | Adding `.md` file triggers console log |
| 03 | Basic canvas with draggable nodes | 100 nodes drag at 60fps |
| 04 | Integrate Typst WASM for math node | `$a^2 + b^2 = c^2$` renders instantly |
| 05 | Build Obsidian link parser | `[[Link]]` creates edge on canvas |
| 06 | Implement checksum-based sync | External file edit updates node |
| 07 | Auto-layout on import | D3-force positions 100 nodes in <3s |
| 08 | Inline editing | Double-click node, type, save |

### Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Sync method (planned) | Local SQLite + a CRDT layer | Granular merge of positions, no file-level conflicts |
| Data locality | Local-first | Instant editing, internet only for sync |
| File handling | Rust notify + locking | Prevents corruption when Obsidian open |
| Canvas renderer | DOM + SVG, Canvas 2D above the LOD threshold | Frame time measured by the render benchmark |
| Math renderer | Typst WASM + SVG cache | Sub-second, cached for performance |

### Project Scaffolding

```bash
# Create Tauri v2 project
npm create tauri-app@latest nodus
# Choose: Vite + Vue + TypeScript

# Project structure:
nodus/
├── src/                    # Frontend (Vue)
│   ├── components/
│   ├── canvas/             # Canvas logic
│   ├── stores/             # Pinia state
│   └── App.vue
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── main.rs
│   │   ├── watcher.rs      # File watcher (notify crate)
│   │   ├── database.rs     # SQLite operations
│   │   └── commands.rs     # Tauri commands
│   ├── Cargo.toml
│   └── tauri.conf.json
└── package.json
```

### Key Crates (Rust)

| Crate | Purpose |
|-------|---------|
| `notify` | File system watcher |
| `fs2` | File locking (cross-platform) |
| `sqlx` or `tauri-plugin-sql` | SQLite operations |
| `sha2` | Checksum calculation |
| `uuid` | Node ID generation |
| `serde` | JSON serialization |
| `y-crdt` *(planned)* | CRDT bindings for position sync; not a dependency yet |

### File Locking Workflow

```
User opens node in Nodus
    ↓
Acquire SHARED lock on .md file (read)
    ↓
User starts editing (double-click)
    ↓
Try to upgrade to EXCLUSIVE lock (write)
    ↓
┌─────────────────┬──────────────────────────┐
│ Lock acquired   │ Lock failed              │
│ → Edit enabled  │ → Show: "File is being   │
│                 │   edited in another app" │
└─────────────────┴──────────────────────────┘
    ↓
User saves → Write to .md → Release lock
```

**Important:** Do NOT lock during initial import checksum scan — only during active editing.

Editing a node on the canvas takes this lock, as editing in the reader does, through one composable for both. A second request for a lock Nodus already holds on the same node succeeds: Nodus is not another application, and reporting it as one locked the user out of their own note. Saving the note, by the editor or by a rename that rewrites links in it, writes the file under the lock Nodus holds instead of taking a second one: the operating system refuses a second exclusive lock on the file to the same process, so every save failed while the note was being edited.

### CRDT to canvas integration (planned)

The sync layer below is a design, not shipped code. Since it would sync canvas
positions only (never text):

```
CRDT Document (Backend)
    │
    │  Maps: NodeID → (x, y, z_index)
    ↓
Rust updates SQLite nodes table
    │
    │  Tauri event: "node-position-changed"
    ↓
Vue Frontend receives event
    │
    ↓
The canvas layer updates node positions
```

### Hybrid Rendering Workflow

```
┌─────────────────────────────────────────────┐
│                 CANVAS                      │
│  ┌─────────────────────────────────────┐   │
│  │ Canvas layer (DOM + SVG)                │   │
│  │ - Background grid                   │   │
│  │ - Edges/connections                 │   │
│  │ - Node containers (rectangles)      │   │
│  └─────────────────────────────────────┘   │
│  ┌─────────────────────────────────────┐   │
│  │ DOM Layer (HTML overlay)            │   │
│  │ - <textarea> for editing            │   │
│  │ - Positioned via CSS transform      │   │
│  │ - Maps canvas coords -> CSS top/left │   │
│  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────┘

Zoom threshold:
  zoom > 0.5 → Show DOM text elements
  zoom < 0.5 -> cards collapse to circles (2D canvas)
```

### Coordinate mapping (canvas -> DOM)

```typescript
function syncDOMToCanvas(nodeId: string, position: { x: number; y: number }) {
  const domElement = document.getElementById(`node-${nodeId}`);
  const screen = canvasToScreen(position, viewport);

  domElement.style.transform = `translate(${screen.x}px, ${screen.y}px)`;
}
```

### Multi-User & Collaboration Guidelines

**Local-First Principles:**
1. **Local database is source of truth** — sync is secondary
2. **Network is optional** — work is never trapped on one device
3. **Partition data** — per note/board/project, not one massive file
4. **Smaller payloads** — faster sync, graceful failures

**Conflict Resolution Strategy:**

| Approach | Pros | Cons | Use Case |
|----------|------|------|----------|
| **CRDTs** | Automatic merge, no data loss | More complex | Collaborative editing |
| **Last-Write-Wins** | Simple, fast | May lose data | Single-user sync |

**Recommendation:** CRDTs for content, LWW for metadata (positions, colors).

**Collaboration-Aware UI:**
- Show activity indicators (who's editing)
- Prevent conflicts through awareness, not just auto-merge
- Optional: real-time cursors for shared workspaces

### Task & Project Management Integration

Tasks and projects are **nodes in the graph**, not separate silos.

**Design Principles:**

1. **Actionable Integration:** Todos linked directly to notes and projects
2. **Minimalist Capture:** Fast entry, auto-organization via tags
3. **Context-Based Views:** Tasks grouped by project, not just flat list
4. **Daily Notes:** Canvas for daily thoughts, sort into tasks in evening

**Node Types for PM:**

| Type | Purpose | Properties |
|------|---------|------------|
| `task` | Actionable item | due_date, status, assignee |
| `project` | Container | progress, deadline |
| `milestone` | Achievement marker | target_date |
| `daily` | Daily note canvas | date |

**Task States:**

```
[ ] todo → [~] in_progress → [x] done
                ↓
            [!] blocked
```

### Mobile Strategy: The Capture Bridge

**Phase 1:** Do NOT rebuild canvas on mobile. Build a simple **PWA** for capture only.

**Mobile PWA Features:**
- Create new `.md` files in synced folder (Dropbox/Nextcloud initially)
- Tag and title new notes
- Voice-to-text capture
- Photo → OCR → node

**Desktop Integration:**
- Desktop detects new files via watcher
- Auto-adds to SQLite with default position
- User arranges on canvas later

**This justifies Pro tier** — mobile capture only works with cloud sync.

---

## Go-to-Market

### Phase 1: Community (Months 1-6)

- Open source desktop app
- "Stop managing windows" messaging
- Obsidian subreddit, Academic Twitter
- Blog: "LaTeX to Typst migration guide"
- Conference: local academic meetups

### Phase 2: Monetize (Months 6-12)

- Launch Pro tier
- First 100 paying researchers
- Case studies: "How I wrote my thesis in Nodus"
- University IT outreach

### Phase 3: Scale (Year 2+)

- Team tier
- Enterprise pilots
- Institutional licenses
- EU grant applications (Horizon Europe)

---

## Risks and Mitigations

### Business Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Empty canvas overwhelms users | High churn | Nail auto-layout, provide templates |
| Obsidian adds canvas editing | Competition | Move fast, deeper Zotero integration |
| Typst adoption slower than expected | Reduced differentiation | Keep LaTeX fallback |
| Mobile gap loses users | Incomplete solution | PWA capture app early |
| Enterprise sales cycle too long | Cash flow | Focus on self-serve researchers first |
| Free tier too generous | No conversion | Limit free to 3 canvas boards |

### Architectural Risks (Critical)

#### 1. The Sync Trilemma

**Problem:** SQLite (data) + a future CRDT layer (collab) + Obsidian (.md files) creates conflict risk. Only the first and third exist today; the mitigations below are the rules a sync layer would have to follow.

If user edits in Nodus (SQLite) AND Obsidian (.md) simultaneously → **data corruption**.

**Mitigations:**

| Strategy | Implementation |
|----------|----------------|
| **File Locking** | Rust backend acquires lock on .md when open in Nodus |
| **One primary store** | SQLite holds text, metadata and positions; a node's file is a synced copy, written under an exclusive lock |
| **CRDTs for Canvas Only** | A CRDT layer would sync node positions, NOT text content |

**Critical Rule:** Do NOT store CRDT binary data in the `markdown_content` column. It holds the node's Markdown text only.

#### Storage of node text

**Required behavior:** SQLite is the primary store for node text, as it is for metadata, positions and edges. The app reads a node's text from the `markdown_content` column.

- A node may have no file. Nodes created by an ontology import, and notes imported with "delete originals", exist only in SQLite.
- A node with a file is kept in sync both ways. An edit in Nodus is written to the file under an exclusive lock. An external edit, detected by checksum, updates the node.
- The `markdown_content` column holds Markdown text only, never CRDT binary data.
- Earlier versions of this document said text lived only in .md files while the schema and the sync rules stored it in SQLite. The code has always followed the schema; this section states it as the rule.

#### 2. Obsidian Canvas Drift

**Problem:** Obsidian Canvas (.canvas) has x,y coordinates. Nodus has x,y. If user moves nodes in Nodus, Obsidian Canvas becomes outdated.

**Mitigation:** Build an **Obsidian Plugin** that reads/writes x,y from Nodus database, or vice versa.

**Also:** Obsidian uses folder structure; Nodus canvas is flat. Import places each folder's notes as a cluster; the folder stays in each node's file path.

#### 3. Text editing

Editable text, selection and accessibility come from the DOM, which is why the canvas renders node cards as DOM elements rather than into a WebGL context. The cost is that layout and paint run on the main thread and scale with the number of visible cards; viewport culling and the LOD threshold are what keep that bounded.

## Success Metrics

### Product

- Daily active users
- Nodes created per session
- Connections created per user
- Obsidian vaults imported
- Typst equations rendered

### Business

- MRR
- Free → Pro conversion rate
- Churn rate
- NPS score

### Quality

- Canvas performance (60fps with 1000 nodes)
- Import success rate
- Sync conflict rate

---

## Open Questions

1. **Product name:** "Nodus" sounds like a library. Consider: Synapse, Loom, Kinetic, Aura, Marrow, Lattice
2. **Mobile strategy:** PWA capture app vs native? Focus on "add node" not full editing
3. **Zotero integration depth:** Plugin vs direct API?
4. **One-time purchase:** Offer perpetual license for desktop-only users?
5. **Academic discount:** 50% for .edu emails?

---

## Next Steps

### Completed (Weeks 1-8)

1. [x] Finalize product name → **Nodus**
2. [x] Initialize Tauri v2 + Vue project
3. [x] Set up the SQLite database (through sqlx) with schema
4. [x] Implement Rust file-watcher (notify crate)
5. [x] Write checksum function (SHA-256)
6. [x] Canvas with DOM cards, SVG edges and a 2D canvas above the LOD threshold
7. [x] DOM overlay for text editing
8. [x] Draggable nodes at 60fps
9. [x] Connect canvas to SQLite
10. [x] Inline node editing (DOM layer)
11. [x] Obsidian vault import
12. [x] Wikilink → edge parsing
13. [x] D3-force auto-layout
14. [x] Draw connections between nodes
15. [x] Semantic zooming
16. [x] PCB-style edge routing with lane separation
17. [x] Undo/redo system with node deletion support
18. [x] Multi-directional node resize (8 handles)
19. [x] Neighborhood mode with configurable depth (1-5 hops)
20. [x] Theme system with 4 themes and persistence
21. [x] External links open in system browser
22. [x] LLM agent with tool calling and queue manager
23. [x] Multi-language support (en, de, fr, es, it)
24. [x] Language selector in onboarding and settings
25. [x] Unified file drop import (PDF, MD, BibTeX, ontology)
26. [x] File locking mechanism (fs2 crate for cross-platform locks)
27. [x] Integrity test suite (concurrent edit tests, checksum validation)
28. [x] Typst backend rendering (Rust-side typst crate for math compilation)
29. [x] Folder → Frame mapping (auto-create frames from Obsidian folders on import; folders become clusters since 260930)
30. [x] Typst WASM frontend integration (browser mode fallback via @myriaddreamin/typst.ts)
31. [x] Bi-directional vault sync (file watcher + write-back with checksum tracking)
32. [x] Zotero integration (BibTeX/CSL-JSON import, collection-to-frame mapping (collection tags since 260930), direct library access)

### In Progress

- [ ] Obsidian Plugin (sync x,y coordinates with Obsidian Canvas)

### Future

20. [ ] **Obsidian Plugin** — sync x,y coordinates between Nodus and Obsidian Canvas
21. [ ] PDF import + highlights
22. [ ] EU sync service (a CRDT layer for positions + hosting)
23. [ ] Mobile PWA capture app
24. [ ] User interviews with PhD students

---

## Appendix: Key References

- **Tauri v2:** https://v2.tauri.app
- **Typst:** https://typst.app
- **typst.ts:** https://github.com/myriaddreamin/typst.ts (WASM)
- **Yjs:** https://yjs.dev (CRDT library considered for the planned sync layer)
- **sqlx:** https://github.com/launchbadge/sqlx (SQLite access from Rust)
- **D3-force:** https://d3js.org/d3-force
- **notify (Rust):** https://docs.rs/notify (file watcher)
- **Heptabase:** UX reference
- **Obsidian Canvas:** JSON format for import compatibility

---

*Document: `/docs/PRODUCT_DESIGN.md`*
*Version: 0.17.0 — Added: Frames documentation section with creation, interaction, and controls. Added Shift+F shortcut.*
