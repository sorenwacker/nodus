#!/bin/bash
# Print the version after CURRENT for a cut of KIND, or refuse
# (development.md > Continuous integration and releases):
#   beta:    X.Y.Z-beta.N -> X.Y.Z-beta.N+1, X.Y.Z -> X.Y+1.0-beta.1;
#            refused during release candidates, since features are frozen
#   rc:      X.Y.Z-beta.N -> X.Y.Z-rc.1, X.Y.Z-rc.N -> X.Y.Z-rc.N+1;
#            refused after a full release, which has had no betas yet
#   release: X.Y.Z-rc.N -> X.Y.Z, at least 30 days after the last full release.
#            An EXCEPTION (critical-bugfix, security or owner) lifts the 30
#            days and may also release a beta (X.Y.Z-beta.N -> X.Y.Z) or fix a
#            full release (X.Y.Z -> X.Y.Z+1)
# Usage: scripts/next-version.sh beta|rc CURRENT
#        scripts/next-version.sh release CURRENT DAYS_SINCE_LAST_FULL_RELEASE [EXCEPTION]
set -e

KIND="$1"
CURRENT="$2"
DAYS="$3"
EXCEPTION="$4"
MONTH_DAYS=30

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

if [ "$KIND" = release ]; then
  case "$EXCEPTION" in
    "" | critical-bugfix | security | owner) ;;
    *)
      echo "Error: EXCEPTION must be critical-bugfix, security or owner, not '$EXCEPTION'" >&2
      exit 1 ;;
  esac
  if ! [[ "$DAYS" =~ ^[0-9]+$ ]]; then
    echo "Error: days since the last full release must be a number, not '$DAYS'" >&2
    exit 1
  fi
  if [ -z "$EXCEPTION" ]; then
    if [ "$STAGE" != rc ]; then
      echo "Error: $CURRENT is not a release candidate; a full release follows one (make rc), or name an EXCEPTION" >&2
      exit 1
    fi
    if [ "$DAYS" -lt "$MONTH_DAYS" ]; then
      echo "Error: the last full release was $DAYS days ago; wait until $MONTH_DAYS, or name an EXCEPTION" >&2
      exit 1
    fi
  fi
  if [ -z "$STAGE" ]; then
    echo "$CORE" | awk -F. '{ printf "%d.%d.%d\n", $1, $2, $3 + 1 }'
  else
    echo "$CORE"
  fi
  exit 0
fi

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
    echo "Usage: $0 beta|rc CURRENT | release CURRENT DAYS [EXCEPTION]" >&2
    exit 1 ;;
esac
