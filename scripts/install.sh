#!/bin/sh
set -eu
if ! command -v npm >/dev/null || ! node -e 'const [m,n]=process.versions.node.split(".").map(Number);process.exit(m>22||m===22&&n>=13?0:1)' ; then
  echo 'Install Node.js 22.13+ with npm first (Node 24 LTS recommended).' >&2
  exit 1
fi
prefix="${SAYNOMORE_PREFIX:-$HOME/.local}"
npm install -g --prefix "$prefix" --registry "$(npm config get registry)" --ignore-scripts --no-audit --no-fund \
  https://github.com/kranthi0003/saynomore/releases/latest/download/saynomore.tgz
echo "Installed in $prefix/bin. Add it to PATH for future runs."
exec "$prefix/bin/saynomore" start "$@"
