#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

clean_data=false
assume_yes=false

for argument in "$@"; do
  case "$argument" in
    --data) clean_data=true ;;
    --yes|-y) assume_yes=true ;;
    *)
      echo "Uso: $0 [--data] [--yes]" >&2
      exit 2
      ;;
  esac
done

rm -rf -- .next out coverage
find . -maxdepth 1 -type f -name '*.tsbuildinfo' -delete
printf 'Caches e artefatos de build removidos.\n'

if [[ "$clean_data" != true ]]; then
  exit 0
fi

if [[ "$assume_yes" != true ]]; then
  if [[ ! -t 0 ]]; then
    echo "A limpeza de dados exige confirmação interativa ou as opções --data --yes." >&2
    exit 1
  fi
  read -r -p "Apagar todas as figurinhas e redefinir o banco local? [s/N] " answer
  [[ "$answer" =~ ^[sS]$ ]] || { echo "Dados preservados."; exit 0; }
fi

mkdir -p data/uploads
find data/uploads -mindepth 1 -maxdepth 1 -type f ! -name '.gitkeep' -delete
touch data/uploads/.gitkeep
cat > data/db.json <<'JSON'
{
  "stickers": [],
  "uploads": []
}
JSON
printf 'Banco local e uploads removidos.\n'
