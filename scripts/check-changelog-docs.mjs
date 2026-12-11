#!/usr/bin/env node
// List the Added and Changed entries of a CHANGELOG.md section that do not name
// the user guide section describing them, as `(Features > Heading)` or
// `(Getting Started > Heading)`, or that name a heading the page does not have
// (development.md > Continuous integration and releases > Documentation before
// a release). Exits 1 when there is any.
// Usage: scripts/check-changelog-docs.mjs [--root DIR] VERSION
//        scripts/check-changelog-docs.mjs [--root DIR] --since VERSION
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** User guide pages an entry may cite, by the title used in the reference */
const GUIDE_PAGES = { Features: 'features.md', 'Getting Started': 'getting-started.md' }
const REFERENCE = new RegExp(`(${Object.keys(GUIDE_PAGES).join('|')}) > ([^);]+?)\\s*[);]`, 'g')

function parseArgs(argv) {
  const args = { root: process.cwd(), version: null, since: null }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root') args.root = argv[++i]
    else if (argv[i] === '--since') args.since = argv[++i]
    else args.version = argv[i]
  }
  const malformed = [args.version, args.since].some(v => v !== null && !core(v ?? ''))
  if (!args.version === !args.since || malformed || !args.root) {
    console.error('Usage: check-changelog-docs.mjs [--root DIR] VERSION | --since VERSION')
    process.exit(2)
  }
  return args
}

/** [major, minor, patch] of X.Y.Z or X.Y.Z-pre, or null */
function core(version) {
  const m = version.match(/^(\d+)\.(\d+)\.(\d+)/)
  return m ? m.slice(1, 4).map(Number) : null
}

function atLeast(version, floor) {
  const [a, b] = [core(version), core(floor)]
  if (!a) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return true
}

/** Headings (levels 2 to 6) of a Markdown text, outside fenced code blocks */
function headingsOf(text) {
  const found = new Set()
  let fence = null
  for (const line of text.split('\n')) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/)
    if (marker) {
      if (fence === null) fence = marker[1][0]
      else if (marker[1][0] === fence) fence = null
      continue
    }
    const heading = fence === null && line.match(/^#{2,6} +(.+?)\s*$/)
    if (heading) found.add(heading[1])
  }
  return found
}

/** Headings of each user guide page */
function guideHeadings(root) {
  const headings = {}
  for (const [title, file] of Object.entries(GUIDE_PAGES)) {
    headings[title] = headingsOf(readFileSync(join(root, 'docs/content', file), 'utf8'))
  }
  return headings
}

/** Map of version to section text, for every `## [X.Y.Z...]` section */
function sections(changelog) {
  const found = new Map()
  for (const part of changelog.split(/^## /m).slice(1)) {
    const m = part.match(/^\[([^\]]+)\]/)
    if (m) found.set(m[1], part)
  }
  return found
}

/** Problems with the top-level Added and Changed entries of one section */
function problems(version, section, headings) {
  const found = []
  for (const block of section.split(/^### /m).slice(1)) {
    const kind = block.split('\n')[0].trim()
    if (kind !== 'Added' && kind !== 'Changed') continue
    for (const line of block.split('\n')) {
      if (!line.startsWith('- ')) continue
      const refs = [...line.matchAll(REFERENCE)]
      if (refs.length === 0) found.push(`${version} ${kind}: no user guide section named: ${line}`)
      for (const [, page, heading] of refs) {
        if (!headings[page].has(heading))
          found.push(
            `${version} ${kind}: ${page} > ${heading} is not a heading of ${GUIDE_PAGES[page]}`
          )
      }
    }
  }
  return found
}

const args = parseArgs(process.argv.slice(2))
const all = sections(readFileSync(join(args.root, 'CHANGELOG.md'), 'utf8'))
const headings = guideHeadings(args.root)

let checked
if (args.version) {
  if (!all.has(args.version)) {
    console.error(`CHANGELOG.md has no section '## [${args.version}]'`)
    process.exit(1)
  }
  checked = [args.version]
} else {
  checked = [...all.keys()].filter(v => atLeast(v, args.since))
}

const found = checked.flatMap(v => problems(v, all.get(v), headings))
for (const p of found) console.error(p)
process.exit(found.length ? 1 : 0)
