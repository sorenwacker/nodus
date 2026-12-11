#!/bin/bash
# Cut the next beta or release candidate: compute the version with
# next-prerelease.sh, commit, tag, push. Refuses unless CHANGELOG.md has a
# section for the new version, because that section becomes the release notes
# (development.md > Continuous integration and releases), and unless each Added
# or Changed entry of it names its user guide section (check-changelog-docs.mjs).
# Usage: scripts/prerelease.sh beta|rc
set -e

cd "$(git rev-parse --show-toplevel)"

if [ "$(git branch --show-current)" != "main" ]; then
  echo "Error: pre-releases are cut from main" >&2
  exit 1
fi
if ! git diff --quiet HEAD -- . ':!CHANGELOG.md'; then
  echo "Error: uncommitted changes outside CHANGELOG.md" >&2
  exit 1
fi

CURRENT=$(node -p "require('./package.json').version")
VERSION=$(./scripts/next-prerelease.sh "$1" "$CURRENT")

if ! grep -qF "## [$VERSION]" CHANGELOG.md; then
  echo "Error: CHANGELOG.md has no section '## [$VERSION]'" >&2
  exit 1
fi
node scripts/check-changelog-docs.mjs "$VERSION"

./scripts/bump-version.sh "$VERSION" >/dev/null
npm install --package-lock-only --silent
(cd src-tauri && cargo update -p nodus --offline --quiet)

git add CHANGELOG.md package.json package-lock.json src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "Release v$VERSION"
git tag "v$VERSION"
git push origin main "v$VERSION"
echo "Pushed v$VERSION"
