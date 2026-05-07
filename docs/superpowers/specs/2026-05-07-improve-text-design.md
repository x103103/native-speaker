# Improve Text — macOS App Design

**Date:** 2026-05-07
**Status:** Approved (pending user review of this document)

## Goal

A macOS app that lets the user select text in any application, right-click → Services → "Improve Text", and receive 2–3 professionally rewritten alternatives in a modal. Clicking an option copies it to the clipboard.

## Non-goals

- No text replacement in the source app (clipboard only).
- No support for non-macOS platforms.
- No custom model selection UI (Haiku is hardcoded).
- No history/persistence of past improvements.

## User flow

1. User selects text in any application.
2. Right-click → Services → **Improve Text**.
3. Modal appears (always-on-top, frameless) with a loading spinner.
4. After ~1–3s, modal shows 2–3 rewritten options as cards.
5. User clicks one → text is copied to clipboard, modal closes.
6. User pastes (⌘V) into the original location.

## Tech stack

- **Electron** (latest stable) + **TypeScript**
- **React** + **Vite** for the renderer (modal UI)
- **electron-builder** for packaging (DMG)
- **Vitest** for unit tests
- **zod** for runtime validation of Claude's JSON output
- **Automator Quick Action** (`.workflow` bundle) for Services menu integration — no native Obj-C code

## Architecture

### High-level

```
[Any app: selected text]
      │  right-click → Services → Improve Text
      ▼
[Automator Quick Action]   ~/Library/Services/ImproveText.workflow
      │  shell: open -a "Improve Text.app" --args "$@" (text on stdin → argv)
      ▼
[Electron main process]
      │  app.requestSingleInstanceLock + 'second-instance' event
      │  parses argv → selected text
      │  spawns: claude -p --model haiku "<prompt>"
      │  parses JSON {options: string[]}
      ▼
[Modal BrowserWindow (renderer)]
      │  React UI: loading → 3 cards → click
      │  ipc.invoke('copy', text)
      ▼
[Electron main: clipboard.writeText → close modal]
```

### Why Quick Action over native NSServices

A `.workflow` bundle in `~/Library/Services/` appears in the Services submenu identically to a native NSServices entry, but requires zero Objective-C bridging from Electron. The workflow's "Run Shell Script" action passes the selected text via stdin and we forward it as argv to the app binary. Trade-off: slightly less native (one extra process launch), but eliminates the need for a native Node addon.

## Components

### Main process (`src/main/`)

| File | Responsibility |
|------|----------------|
| `index.ts` | Entry. `app.whenReady`, single-instance lock, wire up tray + IPC + lifecycle. |
| `app-lifecycle.ts` | Handles `second-instance` event, extracts text from argv, orchestrates: install-check → modal show → claude call → push result. |
| `services-installer.ts` | Copies bundled `ImproveText.workflow` from app `Resources/` to `~/Library/Services/`. Runs `/System/Library/CoreServices/pbs -update`. Provides `install()`, `uninstall()`, `isInstalled()`. |
| `claude-client.ts` | `improve(text: string): Promise<{options: string[]}>`. Spawns `claude -p --model haiku <prompt>` via `child_process.spawn`. Strips markdown fences from stdout. `JSON.parse` + zod validation. Throws typed errors: `ClaudeNotFoundError`, `ClaudeExecError`, `ClaudeParseError`. |
| `prompt.ts` | Exports `buildPrompt(text: string): string`. |
| `modal-window.ts` | `showLoading()`, `showResult(options)`, `showError(msg)`. Single reusable `BrowserWindow` (frameless, always-on-top, ~480×360, centered on active screen). |
| `tray.ts` | Menu-bar icon. Items: "Reinstall service", "Uninstall…", "Open logs", "Quit". |
| `ipc.ts` | `IpcChannels` enum + main-side handlers (`copy`, `close`). |
| `logger.ts` | Writes to `~/Library/Logs/ImproveText/main.log`. |
| `config.ts` | Constants: app name, paths, model alias (`haiku`), CLI binary (`claude`). |

### Renderer (`src/renderer/`)

React app rendered into a single modal window.

| File | Responsibility |
|------|----------------|
| `main.tsx` | Mounts `<App />`. |
| `App.tsx` | Listens on IPC for `state` updates (`loading` / `result` / `error`). Renders accordingly. |
| `components/OptionCard.tsx` | One option card. `onClick` → `window.improveText.copy(text)`. |
| `components/LoadingSpinner.tsx` | Centered spinner + "Improving…". |
| `components/ErrorBanner.tsx` | Error + Retry button. |
| `styles.css` | Minimal, native-feeling (system font, vibrancy-friendly background). |

### Preload (`src/preload/preload.ts`)

`contextBridge.exposeInMainWorld('improveText', { copy, close, retry, onState })`. Strict typing in `shared/types.ts`.

### Resources (`resources/`)

- `ImproveText.workflow/` — Automator Quick Action source. `document.wflow` contains:
  - Input: text from any application.
  - Action: Run Shell Script (`/bin/zsh`, input as arguments):
    ```sh
    open -a "Improve Text" --args "$@"
    ```
    `open -a` is preferred over launching the binary directly: it re-uses the running instance (triggering Electron's `second-instance` event with argv) and launches the app if not running.
- `icon.icns` — app + tray icon.

### Build/dist

- `electron-builder.yml`: target `dmg`, mac category `productivity`, hardened runtime, ad-hoc signing for personal use.
- `scripts/build-workflow.sh`: copies `resources/ImproveText.workflow` into the packaged app's `Resources/`.

## Data flow

```
1. main: app.on('second-instance', (_, argv) => handleInvocation(argv))
2. handleInvocation: text = argv.slice(-1)[0]; if empty → modal.showError('No text selected'); return
3. modal.showLoading()
4. const result = await claudeClient.improve(text)
5. modal.showResult(result.options)
6. renderer: user clicks card → ipc.invoke('copy', text)
7. main: clipboard.writeText(text); modal.close()
```

## Prompt

Stored in `src/main/prompt.ts`:

```
You rewrite text to be professional, polite, and grammatically correct.
Preserve the original meaning, tone intent, and language.
Keep length similar to the original.

Return ONLY valid JSON in this exact shape, no prose, no markdown fences:
{"options": ["variant 1", "variant 2", "variant 3"]}

Provide exactly 3 distinct variants.

Text to improve:
<<<INPUT>>>
```

Parsing pipeline in `claude-client.ts`:
1. Run `claude -p --model haiku <prompt>`, capture stdout.
2. Strip leading/trailing whitespace.
3. If wrapped in ` ```json ... ``` ` fences, unwrap.
4. `JSON.parse`.
5. Validate with zod schema `z.object({ options: z.array(z.string()).min(2).max(3) })`.

## Error handling

| Condition | UX |
|-----------|----|
| Empty selection | Modal: "No text was selected." with Close button. |
| `claude` not on PATH (`ENOENT`) | Modal: "Claude Code CLI not found. Install: <link>". |
| `claude` non-zero exit | Modal: "Claude failed:" + last 500 chars of stderr + Retry. |
| JSON parse / schema fail | Modal: "Couldn't parse response" + raw text + Retry. |
| Workflow install failure (perms) | Tray notification: "Service install failed — see logs". App still works for next manual install. |
| Already running, modal busy | Queue the new request; show after current completes. |

All errors logged to `~/Library/Logs/ImproveText/main.log` with timestamp + stack.

## Install / uninstall

### Install
1. User downloads DMG, drags **Improve Text.app** to Applications.
2. First launch: app prompts "Install Services menu integration?" → on accept, copies workflow to `~/Library/Services/` and runs `pbs -update`. App stores `installed: true` in `~/Library/Application Support/ImproveText/config.json`.
3. Tray icon appears; service immediately available system-wide (logout may be needed in rare cases — README documents).

### First-run heal
On every launch, verify `~/Library/Services/ImproveText.workflow` still exists. If missing, silently reinstall.

### Uninstall
Tray menu → **Uninstall…** → confirm dialog →
1. Remove `~/Library/Services/ImproveText.workflow`.
2. Run `pbs -update`.
3. Delete `~/Library/Application Support/ImproveText/`.
4. Delete `~/Library/Logs/ImproveText/`.
5. Quit app.
6. Show final dialog: "Drag Improve Text from Applications to Trash to finish."

README also documents a manual cleanup one-liner for users who delete the app first.

## Testing

### Unit (Vitest)

- `prompt.test.ts` — template substitutes input, escapes nothing weird.
- `claude-client.test.ts` — mock `child_process.spawn`:
  - happy path JSON
  - JSON wrapped in ` ```json ` fences
  - garbage output → `ClaudeParseError`
  - `ENOENT` → `ClaudeNotFoundError`
  - non-zero exit → `ClaudeExecError`
  - schema rejects 1-element or 4-element arrays
- `services-installer.test.ts` — mock `fs` + `child_process`; verify source/dest paths, `pbs -update` invoked, idempotent install.

### Manual smoke (documented in `tests/MANUAL.md`)

1. Build & install DMG.
2. Open Notes, type a sentence, select it.
3. Right-click → Services → Improve Text.
4. Modal appears with 3 options.
5. Click option → paste in Notes → text matches selected card.
6. Tray → Uninstall → confirm services menu entry gone.

## Folder structure

```
native-speaker/
├── package.json
├── tsconfig.json
├── electron-builder.yml
├── vite.config.ts
├── README.md
├── docs/
│   └── superpowers/specs/2026-05-07-improve-text-design.md
├── resources/
│   ├── ImproveText.workflow/
│   │   └── Contents/
│   │       ├── Info.plist
│   │       ├── document.wflow
│   │       └── QuickLook/Preview.png
│   └── icon.icns
├── src/
│   ├── main/
│   │   ├── index.ts
│   │   ├── app-lifecycle.ts
│   │   ├── services-installer.ts
│   │   ├── claude-client.ts
│   │   ├── prompt.ts
│   │   ├── modal-window.ts
│   │   ├── tray.ts
│   │   ├── ipc.ts
│   │   ├── logger.ts
│   │   └── config.ts
│   ├── renderer/
│   │   ├── index.html
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── OptionCard.tsx
│   │   │   ├── LoadingSpinner.tsx
│   │   │   └── ErrorBanner.tsx
│   │   └── styles.css
│   ├── preload/
│   │   └── preload.ts
│   └── shared/
│       └── types.ts
├── tests/
│   ├── claude-client.test.ts
│   ├── prompt.test.ts
│   ├── services-installer.test.ts
│   └── MANUAL.md
└── scripts/
    └── build-workflow.sh
```

## Open risks

- **Claude CLI auth**: assumes user has run `claude` interactively at least once (token cached). README documents.
- **Quick Action discovery delay**: macOS sometimes takes a few seconds after `pbs -update` to surface a new service. Acceptable.
- **Latency**: Haiku call typically 1–3s; UX has loading state, but if >5s consider streaming partial results (out of scope v1).
- **Selection capture**: if user invokes the service with no text selected, the workflow still runs with empty input — handled by error path.
