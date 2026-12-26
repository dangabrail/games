#!/usr/bin/env bash
# Bump the root VERSION file (semantic version) and the fallback
# version spans in the HTML pages. Usage: bump-version.sh [patch|minor|major]
set -euo pipefail

level="${1:-patch}"
case "$level" in
  patch|minor|major) ;;
  *) echo "usage: $0 [patch|minor|major]" >&2; exit 1 ;;
esac

root="$(git rev-parse --show-toplevel)"
cd "$root"

old="$(tr -d '[:space:]' < VERSION)"
if ! printf '%s' "$old" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then
  echo "VERSION is not MAJOR.MINOR.PATCH: '$old'" >&2
  exit 1
fi
IFS=. read -r major minor patch <<<"$old"

case "$level" in
  patch) patch=$((patch + 1)) ;;
  minor) minor=$((minor + 1)); patch=0 ;;
  major) major=$((major + 1)); minor=0; patch=0 ;;
esac
new="$major.$minor.$patch"

printf '%s\n' "$new" > VERSION

for f in index.html carcombat/index.html sinkcity/index.html; do
  if [ -f "$f" ]; then
    sed -i "s/id=\"version\">[^<]*/id=\"version\">$new/" "$f"
  fi
done

echo "$old -> $new"
