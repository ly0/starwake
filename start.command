#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:8787
active() {
  curl --noproxy '*' --max-time 1 -fsS "$url/health" 2>/dev/null | grep -q '"service":"starwake"'
}
visit() {
  echo "星潮 · STARWAKE    $url/"
  if [[ "${STARWAKE_NO_BROWSER:-0}" != 1 && "$(uname -s)" == Darwin ]]; then open "$url/"; fi
}
if active; then
  visit
  exit 0
fi
if [[ -x ./starwake ]]; then
  game=./starwake
else
  mkdir -p .build
  go build -trimpath -buildvcs=false -o .build/starwake ./cmd/server
  game=.build/starwake
fi
if [[ "${STARWAKE_NO_BROWSER:-0}" != 1 ]]; then
  ( for _ in {1..50}; do
      if active; then visit; exit; fi
      sleep 0.2
    done ) &
fi
echo "保持本窗口开启。按 Ctrl+C 保存并关服。"
exec "$game" -addr 127.0.0.1:8787
