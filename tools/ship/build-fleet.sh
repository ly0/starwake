#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
program=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
if [[ ! -x "$program" ]]; then program=${BLENDER:-blender}; fi
exec "$program" --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/ship/foundry.py -- "$@"
