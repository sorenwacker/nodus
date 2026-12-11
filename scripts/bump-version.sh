#!/bin/bash
# Set the version in package.json and Cargo.toml; cut-release.sh calls it with
# the version next-version.sh computed.
# Usage: ./scripts/bump-version.sh X.Y.Z[-tag]

set -e

VERSION="$1"
if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?$ ]]; then
  echo "Usage: $0 X.Y.Z or X.Y.Z-tag (e.g., 1.9.0 or 1.9.0-rc.1)" >&2
  exit 1
fi

# Cross-platform sed in-place editing
if [[ "$OSTYPE" == "darwin"* ]]; then
  # macOS
  sed -i '' "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" package.json
  sed -i '' "s/^version = \"[^\"]*\"/version = \"$VERSION\"/" src-tauri/Cargo.toml
else
  # Linux/other
  sed -i "s/\"version\": \"[^\"]*\"/\"version\": \"$VERSION\"/" package.json
  sed -i "s/^version = \"[^\"]*\"/version = \"$VERSION\"/" src-tauri/Cargo.toml
fi

