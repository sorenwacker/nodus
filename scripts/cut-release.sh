#!/bin/bash
# Cut the next beta, release candidate or full release, the only way a version
# is cut (development.md > Continuous integration and releases): compute the
# version with next-version.sh, commit the manifests, lockfiles and changelog,
# tag, and push main and that one tag. Refuses unless CHANGELOG.md has a section
# for the new version, because that section becomes the release notes, and
# unless each Added or Changed entry of it names its user guide section
# (check-changelog-docs.mjs). A full release within 30 days of the last one
# needs EXCEPTION=critical-bugfix|security|owner, stated in its section.
# Usage: scripts/cut-release.sh beta|rc|release
set -e

KIND="$1"
cd "$(git rev-parse --show-toplevel)"

if [ "$(git branch --show-current)" != "main" ]; then
  echo "Error: versions are cut from main" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- . ':!CHANGELOG.md'; then
  echo "Error: uncommitted changes outside CHANGELOG.md" >&2
  exit 1
fi
git fetch --quiet --tags origin
git merge --quiet --ff-only origin/main

CURRENT=$(node -p "require('./package.json').version")
if [ "$KIND" = release ]; then
  LAST=$(git tag --list 'v*' --sort=-creatordate | grep -v -- - | head -1)
  LAST_TIME=$(git for-each-ref --format='%(creatordate:unix)' "refs/tags/$LAST")
  DAYS=$((($(date +%s) - LAST_TIME) / 86400))
  VERSION=$(./scripts/next-version.sh release "$CURRENT" "$DAYS" "$EXCEPTION")
else
  VERSION=$(./scripts/next-version.sh "$KIND" "$CURRENT")
fi

if ! grep -qF "## [$VERSION]" CHANGELOG.md; then
  echo "Error: CHANGELOG.md has no section '## [$VERSION]'" >&2
  exit 1
fi
case "$EXCEPTION" in
  critical-bugfix) STATED="critical bugfix" ;;
  security) STATED="security patch" ;;
  owner) STATED="owner decision" ;;
  *) STATED="" ;;
esac
if [ "$KIND" = release ] && [ -n "$STATED" ] && ! ./scripts/release-notes.sh "$VERSION" | grep -q "^Exception: $STATED"; then
  echo "Error: the CHANGELOG section of $VERSION must state 'Exception: $STATED'" >&2
  exit 1
fi
node scripts/check-changelog-docs.mjs "$VERSION"

./scripts/bump-version.sh "$VERSION"
npm install --package-lock-only --silent
(cd src-tauri && cargo update -p nodus --offline --quiet)

git add CHANGELOG.md package.json package-lock.json src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "Release v$VERSION"
git tag "v$VERSION"
git push origin main "v$VERSION"
echo "Pushed v$VERSION"
