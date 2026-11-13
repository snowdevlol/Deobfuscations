#!/bin/sh
set -e
cd "$(dirname "$0")"
if [ ! -d engine/.git ]; then
  git clone https://github.com/prostone4/Prometheus-Deobfuscator engine
fi
cd engine
git fetch origin || true
git checkout c07ee55e8c7a5c3b2498ff6ead6e8d85c40b6ff4 || true
node -e "require('./src/index.js'); console.log('engine OK')"
