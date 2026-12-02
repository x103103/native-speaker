# Improve Text

Rewrites selected text with the Claude Code CLI and offers 3 options. Setup and usage: `README.md`.

## Architecture: core + adapters

- **Core** (`src/core/`) owns all text-improvement logic: input validation, the prompt, the Claude CLI call, response parsing. It is interface-agnostic: `improveText(text)` returns the options or throws an `ImproveError` carrying a `kind` and `retryable`. Its public surface is `src/core/index.ts`.
- **Adapters** (`src/<interface>/`) own one way of reaching the user: transport, UI, wording, retries, config. Today there is `src/web/` (local HTTP server, browser page, macOS Services workflow); a terminal or Electron adapter would sit beside it as `src/cli/` or `src/electron/`. Adapters import core only through `src/core/index.ts`.
- Place new behaviour by asking whether a second adapter (say, a terminal one) would need it too: if yes, it belongs in core; if it is about presentation or delivery, it belongs in the adapter.
- `tests/architecture.test.ts` enforces the boundary: core imports only its own files and an allowlist of Node builtins. Extend the allowlist only with a builtin every adapter could run with (no `node:http`, no Electron, no DOM).

## Conventions

- Node runs the TypeScript directly (type stripping), so write erasable TS only and import with explicit `.ts` extensions. `tsconfig.json` checks both.
- Core and adapters get their side effects injected (`spawn`, the improver function) so tests run without the Claude CLI.
- After changing `src/`, run `npm test` and `npm run typecheck`, then `npm run restart` so the installed background server picks it up.
