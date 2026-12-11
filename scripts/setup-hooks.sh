#!/bin/bash
# Point git at the tracked hooks in .githooks (development.md > Commands). Git
# then runs the tracked files themselves, so a change to a hook applies to
# every checkout at once. npm install runs this through the prepare script;
# outside a git work tree (a container build from a source copy) it does
# nothing.

set -e

cd "$(dirname "$0")/.."
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  exit 0
fi
git config core.hooksPath .githooks
echo "Git hooks: core.hooksPath is .githooks"
