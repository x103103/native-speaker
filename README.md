# Improve Text

A tiny local server (plain Node, no runtime dependencies, ~60 MB RAM) that rewrites selected text with Claude Code (Haiku) and shows 3 options in your default browser.

Flow: select text in any app → right-click → Services → **Improve Text** → a browser tab opens at `http://127.0.0.1:47321/j/<id>` → click an option (or press 1/2/3) to copy it. Opening `http://127.0.0.1:47321/` lets you paste text by hand.

## Install

Requires Node 22.18+ (runs the TypeScript directly) and the `claude` CLI, logged in.

```sh
scripts/install.sh
```

This registers a LaunchAgent (`com.improvetext.server`, starts at login, restarted if it dies) and installs the Services entry `~/Library/Services/ImproveText.workflow`. If the Services entry doesn't appear: System Settings → Keyboard → Keyboard Shortcuts → Services → Text → enable **Improve Text**.

Re-run `scripts/install.sh` after moving the repo or changing your Node/Claude install: their absolute paths are baked into the LaunchAgent.

## Updating

- Changes in `src/web/public/` (page, styles, scripts) are live on the next page load.
- Changes in `src/` need a restart: `npm run restart`.

## Develop

```sh
npm test          # node:test, no install needed
npm install && npm run typecheck
```

Logs: `~/Library/Logs/ImproveText/server.log`.

## Uninstall

```sh
scripts/uninstall.sh
```

## License

MIT, see `LICENSE`.
