#!/usr/bin/env bash
# Copies the project from Windows into Ubuntu's own disk, where builds are much faster.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HOME/crash-duel"
mkdir -p "$DST"
tar -C "$SRC" --exclude=target --exclude=node_modules --exclude=dist --exclude=.git -cf - . | tar -C "$DST" -xf -
echo "synced to $DST"