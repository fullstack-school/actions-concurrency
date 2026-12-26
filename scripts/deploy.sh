#!/usr/bin/env bash
# A pretend deploy: say what ships, then take 30 seconds, like a real one would.
set -euo pipefail
echo "deploying ${*:-everything} at ${GITHUB_SHA:0:7}"
sleep 30
