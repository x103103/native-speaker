# Improve Text

A macOS Services menu entry that rewrites selected text using Claude Code (Haiku) and proposes 3 alternatives.

## Install

1. Download the latest DMG from Releases.
2. Drag **Improve Text** to /Applications.
3. Launch once (right-click → Open the first time).
4. Done — right-click selected text in any app → Services → **Improve Text**.

If the Services entry doesn't appear: System Settings → Keyboard → Keyboard Shortcuts → Services → Text → enable **Improve Text**.

## Requirements

- macOS 12+
- [Claude Code CLI](https://docs.anthropic.com/claude/claude-code) installed and authenticated (`claude` on PATH).

## Uninstall

Tray menu → **Uninstall…** → confirm. Then drag /Applications/Improve Text.app to Trash.

Manual cleanup if the app is gone first:

```sh
rm -rf "$HOME/Library/Services/ImproveText.workflow"
rm -rf "$HOME/Library/Application Support/ImproveText"
rm -rf "$HOME/Library/Logs/ImproveText"
/System/Library/CoreServices/pbs -update
```

## Develop

```sh
npm install
npm run dev      # vite + tsc -w + electron
npm test
npm run package  # builds DMG into out/
```

Logs: `~/Library/Logs/ImproveText/main.log`.
