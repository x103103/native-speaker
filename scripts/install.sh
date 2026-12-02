#!/bin/zsh
# Installs the Improve Text server as a login LaunchAgent and the "Improve Text" entry in the Services menu.
# Re-run after moving the repo or switching Node/Claude installs: it bakes their absolute paths in.
set -euo pipefail

ROOT=${0:A:h:h}
PORT=${IMPROVE_TEXT_PORT:-47321}
LABEL=com.improvetext.server
PLIST=$HOME/Library/LaunchAgents/$LABEL.plist
LOG_DIR=$HOME/Library/Logs/ImproveText
WORKFLOW=$HOME/Library/Services/ImproveText.workflow

resolve_bin() {
  local name=$1 found
  if [[ $name == node ]] && command -v asdf >/dev/null; then
    found=$(asdf which node 2>/dev/null) || true
  fi
  [[ -n ${found:-} ]] || found=$(command -v "$name") || { echo "Cannot find '$name' on PATH." >&2; exit 1; }
  echo ${found:A}
}

NODE_BIN=$(resolve_bin node)
CLAUDE_BIN=$(resolve_bin claude)

node_ok=$("$NODE_BIN" -e 'const [a, b] = process.versions.node.split(".").map(Number); console.log(a > 22 || (a === 22 && b >= 18))')
if [[ $node_ok != true ]]; then
  echo "Node $("$NODE_BIN" -v) at $NODE_BIN is too old: need 22.18+ to run TypeScript directly." >&2
  exit 1
fi

mkdir -p "$LOG_DIR" "${PLIST:h}" "${WORKFLOW:h}"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>--disable-warning=ExperimentalWarning</string>
    <string>$ROOT/src/web/main.ts</string>
  </array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>${NODE_BIN:h}:${CLAUDE_BIN:h}:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>CLAUDE_BIN</key><string>$CLAUDE_BIN</string>
    <key>IMPROVE_TEXT_PORT</key><string>$PORT</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>$LOG_DIR/server.log</string>
  <key>StandardErrorPath</key><string>$LOG_DIR/server.log</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$UID/$LABEL" 2>/dev/null || true
for _ in {1..50}; do
  launchctl print "gui/$UID/$LABEL" >/dev/null 2>&1 || break
  sleep 0.1
done
launchctl bootstrap "gui/$UID" "$PLIST"

trigger_command=$(cat <<EOF
url=http://127.0.0.1:$PORT
if id=\$(printf '%s' "\$*" | /usr/bin/curl -sf -m 3 -H 'X-Improve-Text: 1' -H 'Content-Type: text/plain; charset=utf-8' --data-binary @- "\$url/api/jobs"); then
  /usr/bin/open "\$url/j/\$id"
else
  /usr/bin/osascript -e 'display notification "The Improve Text server is not running. Run scripts/install.sh." with title "Improve Text"'
fi
EOF
)

rm -rf "$WORKFLOW"
cp -R "$ROOT/src/web/macos-service/ImproveText.workflow" "$WORKFLOW"
plutil -replace actions.0.action.ActionParameters.COMMAND_STRING -string "$trigger_command" "$WORKFLOW/Contents/document.wflow"
/System/Library/CoreServices/pbs -update

for _ in {1..50}; do
  /usr/bin/curl -sf -m 1 "http://127.0.0.1:$PORT/health" >/dev/null && break
  sleep 0.1
done

if /usr/bin/curl -sf -m 1 "http://127.0.0.1:$PORT/health" >/dev/null; then
  echo "Improve Text is running at http://127.0.0.1:$PORT (logs: $LOG_DIR/server.log)"
else
  echo "Server did not come up. Check $LOG_DIR/server.log" >&2
  exit 1
fi
