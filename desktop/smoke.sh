#!/bin/bash
set -euo pipefail
mount=$(mktemp -d)
hdiutil attach -quiet -readonly -nobrowse -mountpoint "$mount" "$1"
trap 'hdiutil detach -quiet "$mount"; rmdir "$mount"' EXIT
app="$mount/Say No More.app"
codesign --verify --strict "$app"
"$app/Contents/MacOS/SayNoMore" --smoke-test
