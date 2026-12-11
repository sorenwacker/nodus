#!/bin/bash
# Print the CHANGELOG section for a version, for use as a GitHub release body.
# Usage: ./scripts/release-notes.sh <version|vVersion>
set -euo pipefail

VERSION="${1#v}"
CHANGELOG="$(dirname "$0")/../CHANGELOG.md"
DOWNLOADS="https://sorenwacker.net/nodus/"

# Lines between this version's heading and the next version heading
SECTION=$(awk -v ver="$VERSION" '
  index($0, "## [" ver "]") == 1 { found = 1; next }
  found && index($0, "## [") == 1 { exit }
  found { print }
' "$CHANGELOG" | sed -e '/./,$!d')

if [ -z "$(printf '%s' "$SECTION" | tr -d '[:space:]')" ]; then
  # No section for this version: refuse, so the release workflow fails instead
  # of publishing a release whose notes say nothing (development.md >
  # Continuous integration and releases)
  echo "Error: CHANGELOG.md has no section for $VERSION" >&2
  exit 1
fi

printf '%s\n\nDownloads for macOS, Windows, and Linux: %s\n' "$SECTION" "$DOWNLOADS"
