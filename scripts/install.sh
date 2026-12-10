#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Erro: Node.js não foi encontrado. Instale o Node.js 20.9 ou mais recente." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Erro: npm não foi encontrado." >&2
  exit 1
fi

if ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major > 20 || (major === 20 && minor >= 9) ? 0 : 1)'; then
  echo "Erro: este projeto requer Node.js 20.9 ou mais recente. Versão atual: $(node --version)" >&2
  exit 1
fi

mkdir -p data/uploads
touch data/uploads/.gitkeep

if [[ ! -f data/db.json ]]; then
  cat > data/db.json <<'JSON'
{
  "stickers": [],
  "uploads": []
}
JSON
fi

npm install

echo
printf 'Instalação concluída. Execute: npm run dev\nAbra: http://127.0.0.1:4173/figurinhas/\n'
