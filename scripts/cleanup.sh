#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ $# -gt 0 ]]; then
  echo "Uso: $0" >&2
  echo "Este script remove somente caches locais; dados do Supabase não são alterados." >&2
  exit 2
fi

rm -rf -- .next out coverage
find . -maxdepth 1 -type f -name '*.tsbuildinfo' -delete
printf 'Caches e artefatos locais removidos. Os dados do Supabase foram preservados.\n'
