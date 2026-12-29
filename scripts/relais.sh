#!/bin/sh
# Construit le jeu et le fait tourner comme en ligne, salons compris, sur http://localhost:3152/ (le relais ne voit pas une nouvelle construction : on le relance).
set -e; cd "$(dirname "$0")/.."; for p in $(lsof -tiTCP:3152 -sTCP:LISTEN); do kill "$(ps -o ppid= -p "$p")" 2>/dev/null || true; done; npm run build | tail -1; WRANGLER_SEND_METRICS=false nohup npm run relais > "${1:-/tmp/brise-relais.log}" 2>&1 &
i=0; sleep 4; while [ $i -lt 40 ]; do [ "$(curl -s -o /dev/null -m 1 -w '%{http_code}' http://localhost:3152/)" = 200 ] && echo "prêt : http://localhost:3152/" && exit 0; sleep .5; i=$((i+1)); done; echo "le relais ne répond pas"; exit 1
