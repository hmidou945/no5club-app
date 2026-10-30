#!/bin/bash
set -eu
cd -- "$(dirname -- "$0")"
if [ "$#" -ne 1 ]; then
  printf '%s\n' 'Missing Sales profile identifier. Use your prepared INSTALL-N5-CLAUDE.command.'
  exit 1
fi
umask 077
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' 'Install Node.js LTS from https://nodejs.org, reopen Terminal and run this installer again.'
  exit 1
fi
if ! node --input-type=module -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22 || major===22 && minor>=13 ? 0 : 1)"; then
  printf '%s\n' 'Node.js 22.13 or newer is required. Install the current LTS version.'
  exit 1
fi
npm install --ignore-scripts --no-fund --no-audit
node prepare-access.mjs "$1"
printf '\n%s\n' 'Send ONLY private-access/activation.sql to Omid.'
printf '%s\n' 'NEVER share private-access/connection.env.'
printf '%s\n' 'The connection is not active yet. Follow START-HERE.txt for Claude Desktop setup.'
