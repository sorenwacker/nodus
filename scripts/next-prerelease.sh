#!/bin/bash
# Print the version after CURRENT for a pre-release of KIND (beta or rc), or
# refuse (development.md > Continuous integration and releases):
#   beta: X.Y.Z-beta.N -> X.Y.Z-beta.N+1, X.Y.Z -> X.Y+1.0-beta.1;
#         refused during release candidates, since features are frozen
#   rc:   X.Y.Z-beta.N -> X.Y.Z-rc.1, X.Y.Z-rc.N -> X.Y.Z-rc.N+1;
#         refused after a full release, which has had no betas yet
# Usage: scripts/next-prerelease.sh beta|rc CURRENT
set -e

KIND="$1"
CURRENT="$2"

if ! [[ "$CURRENT" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+)(-(beta|rc)\.([0-9]+))?$ ]]; then
  echo "Error: $CURRENT is not X.Y.Z, X.Y.Z-beta.N or X.Y.Z-rc.N" >&2
  exit 1
fi
MAJOR="${BASH_REMATCH[1]}"
MINOR="${BASH_REMATCH[2]}"
PATCH="${BASH_REMATCH[3]}"
STAGE="${BASH_REMATCH[5]}"
N="${BASH_REMATCH[6]}"
CORE="$MAJOR.$MINOR.$PATCH"

case "$KIND:$STAGE" in
  beta:beta) echo "$CORE-beta.$((N + 1))" ;;
  beta:) echo "$MAJOR.$((MINOR + 1)).0-beta.1" ;;
  beta:rc)
    echo "Error: $CURRENT is a release candidate, so its features are frozen; release $CORE first" >&2
    exit 1 ;;
  rc:beta) echo "$CORE-rc.1" ;;
  rc:rc) echo "$CORE-rc.$((N + 1))" ;;
  rc:)
    echo "Error: $CURRENT is a full release; cut a beta of the next version first" >&2
    exit 1 ;;
  *)
    echo "Usage: $0 beta|rc CURRENT" >&2
    exit 1 ;;
esac
