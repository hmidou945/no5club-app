#!/bin/bash
set -eu
cd "$(dirname "$0")"
config="$HOME/Library/Application Support/Claude/claude_desktop_config.json"
nodebin=$(/usr/bin/plutil -extract 'mcpServers.n5club-sales.command' raw -o - "$config")
if [ ! -x "$nodebin" ] || [ "$(basename "$nodebin")" != node ]; then
  echo 'Existing Claude Desktop N5 CLUB Node installation not found.'
  exit 1
fi
"$nodebin" update.mjs "$config"
"$nodebin" pair-founder.mjs "$config"
/usr/bin/open -R "$PWD/N5-Creator-Pairing.json"
