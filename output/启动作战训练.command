#!/bin/zsh
set -eu
umask 077
cd -- "${0:A:h}"
export PATH="$HOME/.local/share/fnm/aliases/default/bin:$HOME/Library/Application Support/fnm/aliases/default/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  print -u2 -- '作战训练需要 Node.js 22.4 或更新版本。'
  exit 1
fi
exec node './作战训练/start.mjs' "$@"
