#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
echo '=========================================='
echo '  GT500 2025 Online Racer - Launcher'
echo '=========================================='
if ! command -v node >/dev/null 2>&1; then
  echo '[ERROR] Node.js が見つかりません。Node.js 20以上をインストールしてください。'
  echo 'Chromebook: 設定から Linux開発環境を有効にして、Linuxターミナルで実行します。'
  read -r -p 'Enterキーで終了...'
  exit 1
fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 20 ]; then echo "[ERROR] Node.js 20以上が必要です。現在: $(node --version)"; exit 1; fi
PORT="${PORT:-8080}"
echo "Node.js: $(node --version)"
echo "ブラウザで http://localhost:${PORT} を開いてください。"
echo '終了するには Ctrl+C を押してください。'
(sleep 1; if command -v xdg-open >/dev/null 2>&1; then xdg-open "http://localhost:${PORT}" >/dev/null 2>&1 || true; fi) &
node server.mjs
