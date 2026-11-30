#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo 'Node.js 20以上をインストールしてください。'; exit 1; fi
node -e 'if (Number(process.versions.node.split(".")[0]) < 20) process.exit(1)' || { echo 'Node.js 20以上が必要です。'; exit 1; }
(sleep 1; open 'http://localhost:8080' >/dev/null 2>&1 || true) &
node server.mjs
