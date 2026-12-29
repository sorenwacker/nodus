# Development

## Prerequisites

- Node.js 22.12+ (Vitest 5 requires it; CI uses 24)
- Rust (latest stable)
- [Tauri prerequisites](https://tauri.app/start/prerequisites/)

## Setup

```bash
# Clone the repo
git clone https://github.com/sorenwacker/nodus.git
cd nodus

# Install dependencies
npm install

# Start development server
make dev
```

## Development container

`make docker-dev` runs the app's dev server in Docker (`docker-compose.yml`); the `debug` profile adds `sqlite-web` to browse the notes database. Both publish their ports on `127.0.0.1` only: the database viewer has no authentication, and published on every interface it would show the notes to anyone on the same network. A gate test (`src/__tests__/compose-ports.test.ts`) fails on a published port without the loopback address.

## Commands

| Command | Description |
|---------|-------------|
| `make dev` | Start development server |
| `npm test` | Run tests |
| `npm run lint` | Lint the frontend with ESLint 9 (see Linting) |
| `npm run build` | Build frontend |
| `npm run tauri build` | Build for production |
| `cargo test` | Run Rust tests (in src-tauri/) |
| `cargo clippy --all-targets -- -D warnings` | Lint Rust code, test code included (in src-tauri/) |
| `npm ci && npm run build` | Install and type-check the MCP server (in packages/nodus-mcp-server/) |
| `npm run build:mcp-client` | Bundle the MCP client into `src-tauri/resources/mcp/`, the file a packaged build carries; `make build` and the release run it through `src-tauri/tauri.bundle.conf.json` |
| `scripts/setup-hooks.sh` | Point git at the tracked hooks in `.githooks` by setting `core.hooksPath`; `npm install` runs it. The pre-commit hook runs the CI checks for the parts of the tree a commit touches. Git runs the tracked file itself, so a change to the hook applies to every checkout at once; a copy in `.git/hooks` kept running the old version (`src/__tests__/git-hooks.test.ts`) |
| `scripts/ci-check.sh` | Run every check CI runs, on the whole tree |
| `make beta` | Cut the next beta: `X.Y.Z-beta.N+1`, or `X.Y+1.0-beta.1` after a full release; commit, tag and push |
| `make rc` | Cut the next release candidate: `X.Y.Z-rc.N+1`, or `X.Y.Z-rc.1` after the last beta; commit, tag and push |
| `make release` | Cut the full release: `X.Y.Z` from its last release candidate; commit, tag and push. `make release EXCEPTION=critical-bugfix\|security\|owner` releases within the month (see Continuous integration and releases) |

## Conventions

These rules apply to every change. Where a check enforces one it is named; the others are checked in review.

- **Workflow:** document-driven and test-driven. The documentation (the user guide and `PRODUCT_DESIGN.md`) is changed first to describe the intended behaviour, then the tests (Vitest for the frontend, `cargo test` for Rust), then the code; the full suite runs before a merge. A new test is shown failing against the unchanged code before the change makes it pass. Review only.
- **Tests that need outside files:** a test never passes by skipping its work. A test that reads files kept outside the repository, such as published ontologies or a copy of a real database, is marked `#[ignore]`, names the folder or file through an environment variable, and fails when it is missing; what every build must check is covered by a fixture in the repository. Ontology tests that returned early when a file under one developer's home folder was missing passed in CI without parsing anything. `src/__tests__/tests-do-not-skip.test.ts`.
- **File size:** no source file grows past 1000 lines; files that were already longer may shrink but not grow. `src/__tests__/file-size-limit.test.ts`.
- **Dead code and naming:** code that nothing reaches is removed rather than commented out, and a name says what the code does, not what it is meant to do one day. ESLint's unused-variable rule (see Linting) catches part of the first; the rest is review.
- **Commits:** one line saying why the change was made, no emoji, no mention of AI assistants; each commit is one coherent change. Review only.
- **Documentation:** objective, with the precise term for each concept and no topic described twice. No emoji, also not as HTML entities: `src/__tests__/docs-no-emoji.test.ts`. A description must match the implementation: `src/__tests__/architecture-honesty.test.ts`.
- **Changelog:** a change is listed once, under `[Unreleased]` (`src/__tests__/changelog-unreleased.test.ts`). Version headings carry the release date as ISO 8601, `## [1.8.0] - 2026-12-11`, the Keep a Changelog form (`src/__tests__/project-guidelines.test.ts`).
- **Secrets:** no key, token or password is committed. gitleaks scans every commit before it is made: the pre-commit hook runs `gitleaks protect --staged` on the staged changes and fails when gitleaks is not installed (`brew install gitleaks`). CI's Secret Scan job and the release workflow's test job run `gitleaks detect` over the whole git history, with gitleaks from Ubuntu's package archive. A false positive is listed by its fingerprint in `.gitleaksignore`, with the reason in a comment above it. The rule sets of gitleaks versions differ, so the hook (the developer's gitleaks) and CI (Ubuntu's) can report different findings; the file lists both: a BibTeX citation key that gitleaks 8.30 matches, and a SHA-256 test vector that 8.16 matches. `detect` and `protect` are used because the runner's Ubuntu release ships an older gitleaks (8.16 on Ubuntu 26.04) that lacks the newer `git` and `dir` commands; later versions keep both. `src/__tests__/secret-scanning.test.ts`.
- **Agent instructions:** `CLAUDE.md` points to this page instead of restating its rules, so the rules have one tracked copy. `src/__tests__/project-guidelines.test.ts` fails when `CLAUDE.md` is ignored by git or restates the release rules.

## Linting

`eslint.config.js` is an ESLint 9 flat config. It applies the recommended rule sets of ESLint, typescript-eslint and eslint-plugin-vue, and `npm run lint` checks `src` and `scripts`; the scripts in `scripts/**/*.mjs` run under Node and are given Node's globals. It parses `.vue` files with vue-eslint-parser and their script blocks with the typescript-eslint parser, and ends with eslint-config-prettier so no rule contradicts Prettier. Unused function arguments are allowed when their name starts with an underscore, and `v-html` is a warning rather than an error. The pre-commit hook and CI run the same `npm run lint`, so a finding fails the commit and the build alike.

## Project Structure

```
nodus/
├── src/                    # Vue frontend
│   ├── canvas/             # Canvas rendering (DOM, SVG, Canvas 2D)
│   ├── components/         # Vue components
│   ├── composables/        # Vue composables
│   ├── stores/             # Pinia state management
│   ├── llm/                # LLM integration
│   └── lib/                # Utility libraries
├── src-tauri/              # Rust backend
│   └── src/
│       ├── database.rs     # SQLite operations
│       ├── watcher.rs      # File system watcher
│       └── commands.rs     # Tauri commands
└── docs/                   # Documentation
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Desktop | Tauri v2 |
| Frontend | Vue 3 + TypeScript |
| Canvas | DOM cards, SVG edges, and a 2D canvas above the level-of-detail threshold |
| Database | SQLite via `sqlx` |
| Math | Typst WASM |

## Logging

The application uses a structured logging system with namespace prefixes.

### Log Levels

| Environment | Default Level | Shows |
|-------------|---------------|-------|
| Development | `info` | info, warn, error |
| Production | `warn` | warn, error |

### Namespaces

| Logger | Prefix | Usage |
|--------|--------|-------|
| `appLogger` | `[Nodus]` | General application logs |
| `storeLogger` | `[Store]` | Pinia store operations |
| `canvasLogger` | `[Canvas]` | Canvas rendering |
| `agentLogger` | `[Agent]` | LLM agent operations |

### Usage

```typescript
import { storeLogger } from '../lib/logger'

storeLogger.debug('Verbose debugging info')  // Only in development
storeLogger.info('General information')       // Development only
storeLogger.warn('Warning message')           // Always shown
storeLogger.error('Error occurred', error)    // Always shown
```

## Measuring canvas performance

Canvas cost on a large workspace is dominated by graphics memory, not by the JS heap, so the browser devtools memory panel does not show it. Build with the inspector (`make build-inspect`, which enables the `inspector` Cargo feature), then press Ctrl+Shift+I, open **Performance**, record about five seconds of panning, and compare Paint against Style/Layout and against JS. Released builds do not carry the inspector: in a user's copy it would let anyone at the machine, or a pasted console snippet, call every backend command and read the page's storage. Debug builds always have it.

On Linux, watch shared memory rather than resident size. A runaway canvas shows as `shmem` growth in `journalctl -k` after an out-of-memory kill, attributed to no process's RSS, because the surfaces belong to the i915 GEM allocator. The WebProcess's very large `total-vm` is not evidence of a leak: JSC's gigacage reserves that address space on every page.

To reproduce a suspected out-of-memory condition without taking the machine down, cap the process:

```bash
systemd-run --scope -p MemoryMax=4G -- ./nodus
```

Two levers already reduce cost by zoom rather than by graph size; see "Detail also drops by zoom" in the product design document. One known lever remains untried: the edge SVG is `width:100%;height:100%` inside a 1px by 1px parent with `overflow: visible`, which gives the browser no real viewport to cull paint against. Sizing it to the graph's bounding box is worth testing if more is needed.

## Known dependency advisory

`glib` 0.18 carries a medium-severity unsoundness advisory (`VariantStrIter`). It
cannot be upgraded from this repository: Tauri 2.11.5, the latest release, pins
it transitively through `gtk` 0.18 and `muda`. Nodus contains no direct `glib`
usage and never calls the affected API, and the issue is Linux-only. The alert is
dismissed as tolerable risk and should be revisited when Tauri's gtk stack moves
to `glib` 0.20.

## Continuous integration and releases

- **Pull requests and `main`:** `ci.yml` runs the check jobs - Rust tests, frontend tests, MCP server build. `main` requires these three to pass before a pull request merges; no review is required. Platform builds are not run here: a three-platform Tauri build took about 50 runner minutes per push, and the release workflow builds the same platforms from the tag.
- **Releases:** pushing a `v*` tag runs `release.yml`. Its test job runs every check `ci.yml` runs, so a tag cut from a commit that never passed a pull request is checked the same way; a gate test fails when the two drift apart. The tag must equal the version in `package.json` and `Cargo.toml`.
- **Release stages:** a version goes through betas, then release candidates, then a full release. A beta (`X.Y.Z-beta.N`) may add features; a release candidate (`X.Y.Z-rc.N`) follows the feature freeze and carries fixes and security patches only, so feature pull requests wait until the full release. `make beta`, `make rc` and `make release` run `scripts/cut-release.sh`, the only way a version is cut. It computes the next version with `scripts/next-version.sh`, which refuses a beta while the version is in release candidates, a release candidate before any beta or after the full release, and a full release that does not follow a release candidate. It refuses to continue unless `CHANGELOG.md` has a section for the new version, since that section becomes the release notes, and unless that section passes the documentation check below. It then updates both manifests and lockfiles, commits only those files and the changelog, tags, and pushes `main` and that one tag. The release workflow fails on a tag that has no CHANGELOG section instead of publishing a placeholder. A gate test (`src/__tests__/release-stages.test.ts`) fails on a release candidate section with an Added or Changed heading, from 1.8.0 on, on the version steps the scripts must take or refuse, and on any other way to cut a version. RPM does not accept a `-` in a version, so a pre-release is bundled for Linux as AppImage and deb only; full releases also ship an RPM.
- **One full release a month:** `make release` refuses a full release less than 30 days after the previous one, counted from the tag dates. Three exceptions may ship at any time, named with `EXCEPTION=`: `critical-bugfix`, `security`, or `owner` (the maintainer's decision, as for 1.8.0). An exception may skip the release candidates, and from a full release `X.Y.Z` it cuts `X.Y.Z+1`. Its CHANGELOG section must state it on a line starting with `Exception: critical bugfix`, `Exception: security patch` or `Exception: owner decision`, so the release notes say why it came early.
- **Trying the build before a release:** before `make rc` or `make release`, the maintainer installs a local build (`make install-mac` on macOS, `make build` elsewhere) and uses it; the version is cut only after that. Neither script can tell whether a person tried the build, so this step has no automated check.
- **Documentation before a release:** the documentation is updated before a version is tagged, not after. Before a beta, a release candidate or a full release, the user guide (Getting Started, Features), the product design document, the README and the website are checked against what the version ships, and the changes are merged first. From 1.9.0 on, every entry under Added or Changed in a version's `CHANGELOG.md` section names the user guide section that describes it, in the form `(Features > Editing Notes)` or `(Getting Started > Installation)`, where the part after `>` is a heading of that page. `scripts/check-changelog-docs.mjs` lists the entries without such a reference, or whose heading does not exist. `make beta`, `make rc` and `make release` run it before they commit, and a gate test (`src/__tests__/release-docs.test.ts`) runs it on every section from 1.9.0 on, so the pre-commit hook and the release workflow's tests refuse the release commit too. Since every version must have a section, none can be cut without the check. The check proves that a section exists for each change, not that the section is correct, which the review before tagging still has to establish. 1.8.0 was tagged while the Features page described live preview only for the fullscreen editor; the fix followed the release.
- **Branches:** a merged pull request's branch is deleted automatically.
- **Dependency updates:** `.github/dependabot.yml` covers every manifest - the app's npm packages, the MCP client's, the Rust crates and the workflow actions - and groups each ecosystem's updates into one weekly pull request, with security updates grouped the same way. A version update is proposed only once the release is 7 days old (Dependabot's `cooldown`): a hijacked release is usually withdrawn within days, and the wait keeps one out of the build. `dependabot-auto-merge.yml` sets every Dependabot pull request to merge automatically, which happens only when the checks `main` requires pass (Rust Tests, Frontend Tests, MCP Server Build). Security updates are not delayed, since they fix a known vulnerability. Dependabot skips the major versions the toolchain cannot take yet, each listed under `ignore` with the reason: TypeScript stays on 6 because vue-tsc and typescript-eslint have no TypeScript 7 support, and a pull request carrying it fails to install; oxiri stays at 0.2, the version whose types rio's RDF parsers take, since the ontology parser passes an `oxiri::Iri` to them. Version ranges in `package.json` name stable releases: a range that starts at a release candidate, such as `^0.7.0-rc2`, lets Dependabot propose further release candidates, which would then merge automatically. Single pull requests per package left dependencies behind until an advisory failed a release's audit gate. A gate test (`src/__tests__/dependabot-merge-policy.test.ts`) fails when a manifest is not covered, when an ecosystem has no group or a cooldown under 7 days, when the merge stops waiting for the required checks, when TypeScript majors are no longer skipped while typescript-eslint does not accept them, when oxiri is not held while rio depends on it, or when a range in `package.json` names a prerelease.
- **Declared dependencies are used:** a dependency nothing uses still has to be updated, audited and reviewed, and still ships its advisories. Cargo's `unused_dependencies` lint is set to `deny` in `src-tauri/Cargo.toml`, so `cargo build` fails on a crate the code no longer uses. A gate test (`src/__tests__/unused-dependencies.test.ts`) fails on an npm package that no source file imports, in the app and in the MCP server; tools used only by a script or by the type checker are listed in the test with the reason.
- **Imported packages are declared, with their types:** every package that a source file, test or build configuration imports is declared in that package's `package.json`, and so is the `@types` package of any import that ships no types of its own. A package that arrives only as a dependency of another one disappears when that one changes: `@types/d3-force` came in through mermaid 12, so the Dependabot update to mermaid 13 removed it and the type check failed in the two layout files that import `d3-force`, though nothing Nodus uses had changed. A gate test (`src/__tests__/declared-imports.test.ts`) fails on an import whose package is not declared, and on an import of a package without types whose `@types` package is not declared, in the app and in the MCP server. To tell which packages ship types it reads their installed copies, so the CI jobs that run the frontend tests install the MCP server's packages before them.
- **Dependency audit:** before anything is built, the release workflow's test job checks `src-tauri/Cargo.lock` with `cargo audit` and the run-time npm packages of the app and of `packages/nodus-mcp-server` with `npm audit --omit=dev`; a known vulnerability fails the release. It is a release gate, not a per-push one, since the dependency bounds and Dependabot's weekly updates cover day-to-day drift; `make audit` runs the same checks locally. When the advisory database cannot be reached, the step reports "not checked" and passes, because another service's outage says nothing about this code. A vulnerability with no fixed version Nodus can reach is accepted by its advisory id in `src-tauri/.cargo/audit.toml`, under a comment that gives the reason it does not reach Nodus or cannot be fixed yet. A gate test (`src/__tests__/dependency-audit.test.ts`) fails when the release job stops running an audit, when an outage would fail it, or when an accepted advisory has no reason.
- **What the workflows run:** the release jobs hold the credentials for the download bucket and the release, so they run only code whose identity is fixed in the repository. No workflow pipes a downloaded script into a shell. Tools come from the runner image or the distribution's signed package archive. Actions from outside the `actions/` organisation are pinned to a commit SHA, with the tag in a comment; a tag can be moved, a commit cannot. The documentation generator is pinned to an exact version. Credentials enter only the steps that use them, after any installation. A gate test (`src/__tests__/workflow-supply-chain.test.ts`) fails on each of these.
- **Time limits:** every job sets `timeout-minutes`, two to three times its longest run so far: 15 to 30 minutes for the checks a pull request needs, 45 for the release tests and 90 for the platform builds (macOS takes up to 37). Without a limit a job that hangs runs for GitHub's default of six hours, and the pull request it gates waits that long: a Rust test run hung for over two hours on a dependency update. A gate test (`src/__tests__/workflow-supply-chain.test.ts`) fails on a job without a limit or with one over 120 minutes.
- **Checksums:** every release publishes `SHA256SUMS.txt` beside its installers, so a download can be checked against the release whatever mirror served it (Getting Started > Installation).
- **Built documentation is not committed:** `docs.yml` builds the site from `docs/content/` on each run. Committed copies of a built site only drift from the source.

## Release signing

Two kinds of signing apply to releases. Neither is configured in this repository, because both need credentials only the maintainer holds.

### In-place updates (not configured)

The app has no updater. It checks the GitHub releases API and links to the release page (PRODUCT_DESIGN.md > Updates), so the release publishes no update manifest and its build receives no update-signing key. Installing updates in place would take three changes made together: a signing keypair whose private key is a release secret, the Tauri updater plugin registered with the matching public key, and a release step that publishes the signed manifest. A gate test (`src/__tests__/update-check.test.ts`) fails when the release workflow or `tauri.conf.json` prepares for an updater the app does not register.

### Distribution signatures (removes the install warnings)

Unsigned builds are the largest avoidable loss of users: macOS reports an
unidentified developer and Windows SmartScreen warns before the first run.

- **macOS** needs an Apple Developer account. Add `APPLE_CERTIFICATE`,
  `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
  `APPLE_PASSWORD` and `APPLE_TEAM_ID` as repository secrets, then add the same
  names to the `env` block of the release job. Add them together: declaring the
  variables while the secrets are unset makes `tauri-action` attempt a
  certificate import with an empty value, which fails the macOS build.
- **Windows** needs a code-signing certificate; set
  `bundle.windows.certificateThumbprint` in `tauri.conf.json`, or supply the
  certificate to the signing step.
