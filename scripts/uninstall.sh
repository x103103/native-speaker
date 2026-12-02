#!/bin/zsh
set -euo pipefail

LABEL=com.improvetext.server

launchctl bootout "gui/$UID/$LABEL" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
rm -rf "$HOME/Library/Services/ImproveText.workflow"
/System/Library/CoreServices/pbs -update
echo "Improve Text uninstalled. Logs remain in ~/Library/Logs/ImproveText."
