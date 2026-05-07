# Improve Text Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a macOS Electron app that adds an "Improve Text" entry to the system Services menu. The app rewrites selected text via the Claude Code CLI (Haiku) and presents 3 options in a modal; clicking one copies it to the clipboard.

**Architecture:** Electron main process owns lifecycle, modal window, tray, and a `child_process.spawn` of the `claude` CLI. A bundled Automator Quick Action (`.workflow`) installed to `~/Library/Services/` forwards the user's selected text to the app via `open -a "Improve Text" --args`. React renderer shows loading / 3-card / error states.

**Tech Stack:** Electron, TypeScript, React, Vite, Vitest, zod, electron-builder, Automator Quick Action.

**Spec:** `docs/superpowers/specs/2026-05-07-improve-text-design.md`

---

## File map

Created in this plan:

| Path | Responsibility |
|------|----------------|
| `package.json` | scripts + deps |
| `tsconfig.json` | TS config (composite for main/renderer/preload) |
| `tsconfig.main.json`, `tsconfig.preload.json`, `tsconfig.renderer.json` | per-target overrides |
| `vite.config.ts` | renderer build |
| `electron-builder.yml` | DMG packaging |
| `vitest.config.ts` | test runner |
| `.gitignore` | node_modules, dist |
| `src/shared/types.ts` | IPC channel + state types |
| `src/main/config.ts` | constants (paths, app name, model) |
| `src/main/logger.ts` | file logger |
| `src/main/prompt.ts` | prompt template |
| `src/main/claude-client.ts` | spawn `claude`, parse JSON |
| `src/main/services-installer.ts` | install/uninstall `.workflow` |
| `src/main/ipc.ts` | IPC channel constants + handlers |
| `src/main/modal-window.ts` | BrowserWindow lifecycle + state push |
| `src/main/tray.ts` | menu bar |
| `src/main/app-lifecycle.ts` | single-instance, second-instance, orchestration |
| `src/main/index.ts` | entry |
| `src/preload/preload.ts` | contextBridge |
| `src/renderer/index.html` | renderer HTML |
| `src/renderer/main.tsx` | React mount |
| `src/renderer/App.tsx` | state machine UI |
| `src/renderer/components/OptionCard.tsx` | one rewritten variant |
| `src/renderer/components/LoadingSpinner.tsx` | spinner |
| `src/renderer/components/ErrorBanner.tsx` | error + retry |
| `src/renderer/styles.css` | minimal native-feel css |
| `tests/prompt.test.ts` | prompt template |
| `tests/claude-client.test.ts` | spawn mocking |
| `tests/services-installer.test.ts` | fs mocking |
| `tests/MANUAL.md` | manual smoke checklist |
| `resources/ImproveText.workflow/Contents/Info.plist` | Quick Action metadata |
| `resources/ImproveText.workflow/Contents/document.wflow` | Quick Action |
| `resources/icon.icns` | placeholder icon (1024px PNG converted) |
| `scripts/build-icon.sh` | optional helper to regenerate icon |
| `README.md` | install/uninstall/dev |

---

## Task 1: Initialize repo and toolchain

**Files:**
- Create: `package.json`, `.gitignore`, `tsconfig.json`, `tsconfig.main.json`, `tsconfig.preload.json`, `tsconfig.renderer.json`, `vite.config.ts`, `vitest.config.ts`

- [ ] **Step 1: Verify prerequisites**

Run: `node --version && npm --version && which claude`
Expected: Node ≥ 20, npm ≥ 10, `claude` resolvable on PATH.

- [ ] **Step 2: Create `.gitignore`**

```
node_modules
dist
out
*.log
.DS_Store
.vite
```

- [ ] **Step 3: Create `package.json`**

```json
{
  "name": "improve-text",
  "version": "0.1.0",
  "description": "macOS Services menu entry that rewrites selected text via Claude Haiku.",
  "main": "dist/main/index.js",
  "scripts": {
    "dev": "concurrently -k \"npm:dev:*\"",
    "dev:vite": "vite",
    "dev:tsc": "tsc -b -w",
    "dev:electron": "wait-on tcp:5173 dist/main/index.js && electron .",
    "build": "npm run build:renderer && npm run build:main && npm run build:preload",
    "build:renderer": "vite build",
    "build:main": "tsc -p tsconfig.main.json",
    "build:preload": "tsc -p tsconfig.preload.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "package": "npm run build && electron-builder --mac dmg",
    "lint": "tsc -b --noEmit"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "concurrently": "^9.0.0",
    "electron": "^33.0.0",
    "electron-builder": "^25.0.0",
    "typescript": "^5.6.0",
    "vite": "^5.4.0",
    "vitest": "^2.1.0",
    "wait-on": "^8.0.0"
  },
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "zod": "^3.23.0"
  }
}
```

- [ ] **Step 4: Create root `tsconfig.json`**

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.main.json" },
    { "path": "./tsconfig.preload.json" },
    { "path": "./tsconfig.renderer.json" }
  ]
}
```

- [ ] **Step 5: Create `tsconfig.main.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "outDir": "dist/main",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "composite": true,
    "declaration": false,
    "types": ["node"]
  },
  "include": ["src/main/**/*", "src/shared/**/*"]
}
```

- [ ] **Step 6: Create `tsconfig.preload.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "outDir": "dist/preload",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "composite": true,
    "types": ["node"]
  },
  "include": ["src/preload/**/*", "src/shared/**/*"]
}
```

- [ ] **Step 7: Create `tsconfig.renderer.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "composite": true,
    "noEmit": true,
    "lib": ["DOM", "ES2022"]
  },
  "include": ["src/renderer/**/*", "src/shared/**/*"]
}
```

- [ ] **Step 8: Create `vite.config.ts`**

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
  server: { port: 5173 },
});
```

- [ ] **Step 9: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 10: Install deps**

Run: `npm install`
Expected: completes without errors.

- [ ] **Step 11: Verify type-check passes on empty project**

Run: `npm run lint`
Expected: passes (no source files yet, exits 0).

- [ ] **Step 12: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.json tsconfig.main.json tsconfig.preload.json tsconfig.renderer.json vite.config.ts vitest.config.ts
git commit -m "chore: scaffold Electron + TS + Vite + Vitest toolchain"
```

---

## Task 2: Shared types

**Files:**
- Create: `src/shared/types.ts`

- [ ] **Step 1: Create `src/shared/types.ts`**

```ts
export type ImproveOption = string;

export type ModalState =
  | { kind: 'loading' }
  | { kind: 'result'; options: ImproveOption[]; original: string }
  | { kind: 'error'; message: string; canRetry: boolean };

export const IpcChannel = {
  StateUpdate: 'modal:state-update',
  Copy: 'modal:copy',
  Close: 'modal:close',
  Retry: 'modal:retry',
} as const;

export type IpcChannelName = (typeof IpcChannel)[keyof typeof IpcChannel];

declare global {
  interface Window {
    improveText: {
      copy: (text: string) => Promise<void>;
      close: () => Promise<void>;
      retry: () => Promise<void>;
      onState: (cb: (state: ModalState) => void) => () => void;
    };
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add src/shared/types.ts
git commit -m "feat(shared): define IPC channels and modal state types"
```

---

## Task 3: Config + logger

**Files:**
- Create: `src/main/config.ts`, `src/main/logger.ts`

- [ ] **Step 1: Create `src/main/config.ts`**

```ts
import { homedir } from 'node:os';
import { join } from 'node:path';

export const APP_NAME = 'Improve Text';
export const APP_ID = 'ImproveText';
export const CLAUDE_BIN = 'claude';
export const CLAUDE_MODEL = 'haiku';

export const SERVICES_DIR = join(homedir(), 'Library', 'Services');
export const WORKFLOW_NAME = 'ImproveText.workflow';
export const INSTALLED_WORKFLOW_PATH = join(SERVICES_DIR, WORKFLOW_NAME);
export const PBS_BIN = '/System/Library/CoreServices/pbs';

export const APP_SUPPORT_DIR = join(homedir(), 'Library', 'Application Support', APP_ID);
export const LOG_DIR = join(homedir(), 'Library', 'Logs', APP_ID);
export const LOG_FILE = join(LOG_DIR, 'main.log');
export const CONFIG_FILE = join(APP_SUPPORT_DIR, 'config.json');
```

- [ ] **Step 2: Create `src/main/logger.ts`**

```ts
import { appendFileSync, mkdirSync } from 'node:fs';
import { LOG_DIR, LOG_FILE } from './config';

function write(level: string, msg: string): void {
  try {
    mkdirSync(LOG_DIR, { recursive: true });
    appendFileSync(LOG_FILE, `${new Date().toISOString()} [${level}] ${msg}\n`);
  } catch {
    // last-resort: fall back to console
    console.error(`[${level}] ${msg}`);
  }
}

export const log = {
  info: (msg: string) => write('INFO', msg),
  warn: (msg: string) => write('WARN', msg),
  error: (msg: string, err?: unknown) => {
    const detail = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err ?? '');
    write('ERROR', `${msg} ${detail}`.trim());
  },
};
```

- [ ] **Step 3: Type-check**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 4: Commit**

```bash
git add src/main/config.ts src/main/logger.ts
git commit -m "feat(main): add config constants and file logger"
```

---

## Task 4: Prompt module (TDD)

**Files:**
- Create: `src/main/prompt.ts`, `tests/prompt.test.ts`

- [ ] **Step 1: Write the failing test `tests/prompt.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { buildPrompt } from '../src/main/prompt';

describe('buildPrompt', () => {
  it('embeds the input verbatim', () => {
    const out = buildPrompt('hey can u send me the file');
    expect(out).toContain('hey can u send me the file');
  });

  it('asks for exactly 3 JSON variants with the required shape', () => {
    const out = buildPrompt('test');
    expect(out).toMatch(/\{"options":/);
    expect(out.toLowerCase()).toContain('exactly 3');
  });

  it('forbids markdown fences and prose', () => {
    const out = buildPrompt('test');
    expect(out.toLowerCase()).toMatch(/no prose/);
    expect(out.toLowerCase()).toMatch(/no markdown/);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/prompt.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/main/prompt.ts`**

```ts
export function buildPrompt(input: string): string {
  return `You rewrite text to be professional, polite, and grammatically correct.
Preserve the original meaning, tone intent, and language.
Keep length similar to the original.

Return ONLY valid JSON in this exact shape, no prose, no markdown fences:
{"options": ["variant 1", "variant 2", "variant 3"]}

Provide exactly 3 distinct variants.

Text to improve:
${input}`;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/prompt.test.ts`
Expected: 3 passing.

- [ ] **Step 5: Commit**

```bash
git add src/main/prompt.ts tests/prompt.test.ts
git commit -m "feat(main): add prompt template with tests"
```

---

## Task 5: Claude client (TDD with mocked spawn)

**Files:**
- Create: `src/main/claude-client.ts`, `tests/claude-client.test.ts`

The client wraps `child_process.spawn`. To keep tests deterministic we inject a `spawn` function so production wires the real one and tests pass a fake.

- [ ] **Step 1: Write the failing test `tests/claude-client.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import {
  improveWith,
  ClaudeNotFoundError,
  ClaudeExecError,
  ClaudeParseError,
} from '../src/main/claude-client';

type FakeProc = EventEmitter & {
  stdout: Readable;
  stderr: Readable;
};

function makeProc(opts: {
  stdout?: string;
  stderr?: string;
  code?: number;
  spawnError?: NodeJS.ErrnoException;
}): FakeProc {
  const proc = new EventEmitter() as FakeProc;
  proc.stdout = Readable.from(opts.stdout ? [opts.stdout] : []);
  proc.stderr = Readable.from(opts.stderr ? [opts.stderr] : []);
  setImmediate(() => {
    if (opts.spawnError) {
      proc.emit('error', opts.spawnError);
      return;
    }
    proc.emit('close', opts.code ?? 0);
  });
  return proc;
}

describe('improveWith', () => {
  it('parses a clean JSON response', async () => {
    const spawn = vi.fn(() =>
      makeProc({ stdout: '{"options":["a","b","c"]}' }),
    ) as any;
    const res = await improveWith(spawn, 'hello');
    expect(res.options).toEqual(['a', 'b', 'c']);
  });

  it('strips ```json fences', async () => {
    const spawn = vi.fn(() =>
      makeProc({ stdout: '```json\n{"options":["x","y","z"]}\n```' }),
    ) as any;
    const res = await improveWith(spawn, 'hi');
    expect(res.options).toEqual(['x', 'y', 'z']);
  });

  it('accepts 2-element arrays', async () => {
    const spawn = vi.fn(() =>
      makeProc({ stdout: '{"options":["a","b"]}' }),
    ) as any;
    const res = await improveWith(spawn, 'hi');
    expect(res.options).toHaveLength(2);
  });

  it('rejects 1-element arrays with ClaudeParseError', async () => {
    const spawn = vi.fn(() =>
      makeProc({ stdout: '{"options":["only one"]}' }),
    ) as any;
    await expect(improveWith(spawn, 'hi')).rejects.toBeInstanceOf(
      ClaudeParseError,
    );
  });

  it('rejects 4-element arrays with ClaudeParseError', async () => {
    const spawn = vi.fn(() =>
      makeProc({ stdout: '{"options":["a","b","c","d"]}' }),
    ) as any;
    await expect(improveWith(spawn, 'hi')).rejects.toBeInstanceOf(
      ClaudeParseError,
    );
  });

  it('throws ClaudeParseError on garbage output', async () => {
    const spawn = vi.fn(() => makeProc({ stdout: 'not json' })) as any;
    await expect(improveWith(spawn, 'hi')).rejects.toBeInstanceOf(
      ClaudeParseError,
    );
  });

  it('throws ClaudeNotFoundError on ENOENT', async () => {
    const err = Object.assign(new Error('not found'), { code: 'ENOENT' });
    const spawn = vi.fn(() => makeProc({ spawnError: err })) as any;
    await expect(improveWith(spawn, 'hi')).rejects.toBeInstanceOf(
      ClaudeNotFoundError,
    );
  });

  it('throws ClaudeExecError on non-zero exit', async () => {
    const spawn = vi.fn(() =>
      makeProc({ stderr: 'boom', code: 1 }),
    ) as any;
    await expect(improveWith(spawn, 'hi')).rejects.toBeInstanceOf(
      ClaudeExecError,
    );
  });

  it('passes prompt to claude on stdin via -p', async () => {
    let captured: { cmd: string; args: string[] } | null = null;
    const spawn = vi.fn((cmd: string, args: string[]) => {
      captured = { cmd, args };
      return makeProc({ stdout: '{"options":["a","b","c"]}' });
    }) as any;
    await improveWith(spawn, 'hello world');
    expect(captured!.cmd).toBe('claude');
    expect(captured!.args).toContain('-p');
    expect(captured!.args).toContain('--model');
    expect(captured!.args).toContain('haiku');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/claude-client.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/main/claude-client.ts`**

```ts
import type { spawn as nodeSpawn } from 'node:child_process';
import { spawn as realSpawn } from 'node:child_process';
import { z } from 'zod';
import { CLAUDE_BIN, CLAUDE_MODEL } from './config';
import { buildPrompt } from './prompt';

export class ClaudeNotFoundError extends Error {
  constructor() {
    super('Claude Code CLI not found on PATH');
    this.name = 'ClaudeNotFoundError';
  }
}

export class ClaudeExecError extends Error {
  constructor(public stderr: string, public code: number | null) {
    super(`claude exited with code ${code}`);
    this.name = 'ClaudeExecError';
  }
}

export class ClaudeParseError extends Error {
  constructor(public raw: string, cause?: unknown) {
    super(`Could not parse claude output: ${cause instanceof Error ? cause.message : String(cause ?? '')}`);
    this.name = 'ClaudeParseError';
  }
}

const ResultSchema = z.object({
  options: z.array(z.string().min(1)).min(2).max(3),
});

export interface ImproveResult {
  options: string[];
}

type SpawnFn = typeof nodeSpawn;

function stripFences(s: string): string {
  const trimmed = s.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function improveWith(
  spawnFn: SpawnFn,
  text: string,
): Promise<ImproveResult> {
  const prompt = buildPrompt(text);
  return new Promise((resolve, reject) => {
    let proc;
    try {
      proc = spawnFn(CLAUDE_BIN, ['-p', '--model', CLAUDE_MODEL, prompt]);
    } catch (err) {
      reject(err);
      return;
    }

    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (chunk) => { stdout += chunk.toString(); });
    proc.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });

    proc.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        reject(new ClaudeNotFoundError());
      } else {
        reject(err);
      }
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new ClaudeExecError(stderr.trim(), code));
        return;
      }
      const cleaned = stripFences(stdout);
      let parsed: unknown;
      try {
        parsed = JSON.parse(cleaned);
      } catch (err) {
        reject(new ClaudeParseError(stdout, err));
        return;
      }
      const result = ResultSchema.safeParse(parsed);
      if (!result.success) {
        reject(new ClaudeParseError(stdout, result.error));
        return;
      }
      resolve({ options: result.data.options });
    });
  });
}

export function improve(text: string): Promise<ImproveResult> {
  return improveWith(realSpawn, text);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/claude-client.test.ts`
Expected: 9 passing.

- [ ] **Step 5: Commit**

```bash
git add src/main/claude-client.ts tests/claude-client.test.ts
git commit -m "feat(main): add Claude CLI client with parse/error handling and tests"
```

---

## Task 6: Services installer (TDD with mocked fs)

**Files:**
- Create: `src/main/services-installer.ts`, `tests/services-installer.test.ts`

Inject `fs` and `exec` so tests don't touch the real filesystem.

- [ ] **Step 1: Write the failing test `tests/services-installer.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest';
import {
  isInstalledWith,
  installWith,
  uninstallWith,
  type Deps,
} from '../src/main/services-installer';

function makeDeps(overrides: Partial<Deps> = {}): Deps {
  return {
    existsSync: vi.fn(() => false),
    rmSync: vi.fn(),
    cpSync: vi.fn(),
    mkdirSync: vi.fn(),
    runPbs: vi.fn(async () => {}),
    sourceWorkflow: '/app/Resources/ImproveText.workflow',
    targetWorkflow: '/Users/u/Library/Services/ImproveText.workflow',
    servicesDir: '/Users/u/Library/Services',
    ...overrides,
  };
}

describe('services-installer', () => {
  it('isInstalled returns false when target missing', () => {
    const deps = makeDeps({ existsSync: vi.fn(() => false) });
    expect(isInstalledWith(deps)).toBe(false);
  });

  it('isInstalled returns true when target exists', () => {
    const deps = makeDeps({ existsSync: vi.fn(() => true) });
    expect(isInstalledWith(deps)).toBe(true);
  });

  it('install creates services dir, copies workflow, runs pbs', async () => {
    const deps = makeDeps();
    await installWith(deps);
    expect(deps.mkdirSync).toHaveBeenCalledWith(deps.servicesDir, { recursive: true });
    expect(deps.cpSync).toHaveBeenCalledWith(deps.sourceWorkflow, deps.targetWorkflow, { recursive: true });
    expect(deps.runPbs).toHaveBeenCalledOnce();
  });

  it('install is idempotent: removes existing target before copy', async () => {
    const deps = makeDeps({ existsSync: vi.fn(() => true) });
    await installWith(deps);
    expect(deps.rmSync).toHaveBeenCalledWith(deps.targetWorkflow, { recursive: true, force: true });
    expect(deps.cpSync).toHaveBeenCalled();
  });

  it('uninstall removes target and runs pbs', async () => {
    const deps = makeDeps({ existsSync: vi.fn(() => true) });
    await uninstallWith(deps);
    expect(deps.rmSync).toHaveBeenCalledWith(deps.targetWorkflow, { recursive: true, force: true });
    expect(deps.runPbs).toHaveBeenCalledOnce();
  });

  it('uninstall is a no-op if target missing', async () => {
    const deps = makeDeps({ existsSync: vi.fn(() => false) });
    await uninstallWith(deps);
    expect(deps.rmSync).not.toHaveBeenCalled();
    expect(deps.runPbs).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run tests/services-installer.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `src/main/services-installer.ts`**

```ts
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { app } from 'electron';
import {
  INSTALLED_WORKFLOW_PATH,
  PBS_BIN,
  SERVICES_DIR,
  WORKFLOW_NAME,
} from './config';

const execFileAsync = promisify(execFile);

export interface Deps {
  existsSync: (p: string) => boolean;
  rmSync: (p: string, opts: { recursive: boolean; force: boolean }) => void;
  cpSync: (src: string, dest: string, opts: { recursive: boolean }) => void;
  mkdirSync: (p: string, opts: { recursive: boolean }) => void;
  runPbs: () => Promise<void>;
  sourceWorkflow: string;
  targetWorkflow: string;
  servicesDir: string;
}

export function isInstalledWith(d: Deps): boolean {
  return d.existsSync(d.targetWorkflow);
}

export async function installWith(d: Deps): Promise<void> {
  d.mkdirSync(d.servicesDir, { recursive: true });
  if (d.existsSync(d.targetWorkflow)) {
    d.rmSync(d.targetWorkflow, { recursive: true, force: true });
  }
  d.cpSync(d.sourceWorkflow, d.targetWorkflow, { recursive: true });
  await d.runPbs();
}

export async function uninstallWith(d: Deps): Promise<void> {
  if (!d.existsSync(d.targetWorkflow)) return;
  d.rmSync(d.targetWorkflow, { recursive: true, force: true });
  await d.runPbs();
}

function resolveSourceWorkflow(): string {
  // In dev: <repo>/resources/<name>. In prod: <app>/Contents/Resources/<name>.
  const candidate = app.isPackaged
    ? join(process.resourcesPath, WORKFLOW_NAME)
    : join(app.getAppPath(), 'resources', WORKFLOW_NAME);
  return candidate;
}

function defaultDeps(): Deps {
  return {
    existsSync,
    rmSync,
    cpSync,
    mkdirSync,
    runPbs: async () => {
      await execFileAsync(PBS_BIN, ['-update']);
    },
    sourceWorkflow: resolveSourceWorkflow(),
    targetWorkflow: INSTALLED_WORKFLOW_PATH,
    servicesDir: SERVICES_DIR,
  };
}

export const isInstalled = (): boolean => isInstalledWith(defaultDeps());
export const install = (): Promise<void> => installWith(defaultDeps());
export const uninstall = (): Promise<void> => uninstallWith(defaultDeps());
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/services-installer.test.ts`
Expected: 6 passing.

Note: importing `electron` in the source pulls a real module that fails under Vitest. The test imports only the `*With` functions, but the module loads. To avoid this, gate the `electron` import behind the resolver function:

- [ ] **Step 5: Refactor module to lazy-import `electron`**

Replace the top-of-file `import { app } from 'electron';` with a lazy require inside `resolveSourceWorkflow`:

```ts
function resolveSourceWorkflow(): string {
  // Lazy: importing 'electron' at module top breaks vitest.
  const { app } = require('electron') as typeof import('electron');
  const candidate = app.isPackaged
    ? join(process.resourcesPath, WORKFLOW_NAME)
    : join(app.getAppPath(), 'resources', WORKFLOW_NAME);
  return candidate;
}
```

- [ ] **Step 6: Re-run all tests**

Run: `npm test`
Expected: all green.

- [ ] **Step 7: Commit**

```bash
git add src/main/services-installer.ts tests/services-installer.test.ts
git commit -m "feat(main): add Services workflow installer with tests"
```

---

## Task 7: Bundled Quick Action workflow

**Files:**
- Create: `resources/ImproveText.workflow/Contents/Info.plist`
- Create: `resources/ImproveText.workflow/Contents/document.wflow`

The workflow must accept text input system-wide and forward it to the app.

- [ ] **Step 1: Create `resources/ImproveText.workflow/Contents/Info.plist`**

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSServices</key>
  <array>
    <dict>
      <key>NSMenuItem</key>
      <dict>
        <key>default</key>
        <string>Improve Text</string>
      </dict>
      <key>NSMessage</key>
      <string>runWorkflowAsService</string>
      <key>NSSendTypes</key>
      <array>
        <string>NSStringPboardType</string>
        <string>public.plain-text</string>
      </array>
      <key>NSRequiredContext</key>
      <dict>
        <key>NSTextContent</key>
        <string>Editable</string>
      </dict>
    </dict>
  </array>
</dict>
</plist>
```

- [ ] **Step 2: Create `resources/ImproveText.workflow/Contents/document.wflow`**

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>AMApplicationBuild</key>
  <string>523</string>
  <key>AMApplicationVersion</key>
  <string>2.10</string>
  <key>AMDocumentVersion</key>
  <string>2</string>
  <key>actions</key>
  <array>
    <dict>
      <key>action</key>
      <dict>
        <key>AMAccepts</key>
        <dict>
          <key>Container</key>
          <string>List</string>
          <key>Optional</key>
          <true/>
          <key>Types</key>
          <array>
            <string>com.apple.cocoa.string</string>
          </array>
        </dict>
        <key>AMActionVersion</key>
        <string>2.0.3</string>
        <key>AMProvides</key>
        <dict>
          <key>Container</key>
          <string>List</string>
          <key>Types</key>
          <array>
            <string>com.apple.cocoa.string</string>
          </array>
        </dict>
        <key>ActionBundlePath</key>
        <string>/System/Library/Automator/Run Shell Script.action</string>
        <key>ActionName</key>
        <string>Run Shell Script</string>
        <key>ActionParameters</key>
        <dict>
          <key>COMMAND_STRING</key>
          <string>open -a "Improve Text" --args "$@"</string>
          <key>CheckedForUserDefaultShell</key>
          <true/>
          <key>inputMethod</key>
          <integer>1</integer>
          <key>shell</key>
          <string>/bin/zsh</string>
          <key>source</key>
          <string></string>
        </dict>
        <key>BundleIdentifier</key>
        <string>com.apple.RunShellScript</string>
        <key>CFBundleVersion</key>
        <string>2.0.3</string>
        <key>CanShowSelectedItemsWhenRun</key>
        <false/>
        <key>CanShowWhenRun</key>
        <true/>
        <key>Category</key>
        <array>
          <string>AMCategoryUtilities</string>
        </array>
        <key>Class Name</key>
        <string>RunShellScriptAction</string>
        <key>InputUUID</key>
        <string>00000000-0000-0000-0000-000000000001</string>
        <key>Keywords</key>
        <array>
          <string>Shell</string>
        </array>
        <key>OutputUUID</key>
        <string>00000000-0000-0000-0000-000000000002</string>
        <key>UUID</key>
        <string>00000000-0000-0000-0000-000000000003</string>
        <key>UnlocalizedApplications</key>
        <array>
          <string>Automator</string>
        </array>
        <key>arguments</key>
        <dict/>
        <key>isViewVisible</key>
        <integer>1</integer>
        <key>location</key>
        <string>309.500000:316.000000</string>
        <key>nibPath</key>
        <string>/System/Library/Automator/Run Shell Script.action/Contents/Resources/Base.lproj/main.nib</string>
      </dict>
      <key>isViewVisible</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>workflowMetaData</key>
  <dict>
    <key>serviceApplicationBundleID</key>
    <string></string>
    <key>serviceApplicationPath</key>
    <string></string>
    <key>serviceInputTypeIdentifier</key>
    <string>com.apple.Automator.text</string>
    <key>serviceOutputTypeIdentifier</key>
    <string>com.apple.Automator.nothing</string>
    <key>serviceProcessesInput</key>
    <integer>0</integer>
    <key>workflowTypeIdentifier</key>
    <string>com.apple.Automator.servicesMenu</string>
  </dict>
</dict>
</plist>
```

The key field is `COMMAND_STRING = open -a "Improve Text" --args "$@"` and `inputMethod = 1` (arguments).

- [ ] **Step 3: Sanity check both files are valid plists**

Run: `plutil -lint resources/ImproveText.workflow/Contents/Info.plist resources/ImproveText.workflow/Contents/document.wflow`
Expected: both report `OK`.

- [ ] **Step 4: Commit**

```bash
git add resources/ImproveText.workflow
git commit -m "feat(resources): add Automator Quick Action workflow"
```

---

## Task 8: IPC channel constants and main-side handlers

**Files:**
- Create: `src/main/ipc.ts`

The handlers themselves will be wired in `app-lifecycle.ts`; this module just exposes typed registration helpers.

- [ ] **Step 1: Create `src/main/ipc.ts`**

```ts
import { clipboard, ipcMain } from 'electron';
import { IpcChannel } from '../shared/types';

export interface IpcWiring {
  onCopy: (text: string) => void;
  onClose: () => void;
  onRetry: () => void;
}

export function registerIpc(w: IpcWiring): void {
  ipcMain.handle(IpcChannel.Copy, (_evt, text: string) => {
    clipboard.writeText(text);
    w.onCopy(text);
  });
  ipcMain.handle(IpcChannel.Close, () => w.onClose());
  ipcMain.handle(IpcChannel.Retry, () => w.onRetry());
}
```

- [ ] **Step 2: Type-check**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add src/main/ipc.ts
git commit -m "feat(main): register typed IPC handlers"
```

---

## Task 9: Modal window manager

**Files:**
- Create: `src/main/modal-window.ts`

- [ ] **Step 1: Create `src/main/modal-window.ts`**

```ts
import { BrowserWindow, screen } from 'electron';
import { join } from 'node:path';
import { IpcChannel, type ModalState } from '../shared/types';
import { APP_NAME } from './config';

const WIDTH = 480;
const HEIGHT = 360;

let win: BrowserWindow | null = null;

function rendererUrl(): string {
  if (process.env.VITE_DEV_SERVER_URL) return process.env.VITE_DEV_SERVER_URL;
  return `file://${join(__dirname, '..', 'renderer', 'index.html')}`;
}

function preloadPath(): string {
  return join(__dirname, '..', 'preload', 'preload.js');
}

function ensureWindow(): BrowserWindow {
  if (win && !win.isDestroyed()) return win;
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    x: Math.round(display.bounds.x + (display.bounds.width - WIDTH) / 2),
    y: Math.round(display.bounds.y + (display.bounds.height - HEIGHT) / 2),
    title: APP_NAME,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    show: false,
    skipTaskbar: true,
    titleBarStyle: 'hidden',
    vibrancy: 'sidebar',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadURL(rendererUrl());
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
  return win;
}

export function show(state: ModalState): void {
  const w = ensureWindow();
  const send = () => w.webContents.send(IpcChannel.StateUpdate, state);
  if (w.webContents.isLoading()) {
    w.webContents.once('did-finish-load', send);
  } else {
    send();
  }
  if (!w.isVisible()) w.show();
  w.focus();
}

export function close(): void {
  if (win && !win.isDestroyed()) win.close();
  win = null;
}
```

- [ ] **Step 2: Type-check**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 3: Commit**

```bash
git add src/main/modal-window.ts
git commit -m "feat(main): add modal BrowserWindow manager"
```

---

## Task 10: Preload bridge

**Files:**
- Create: `src/preload/preload.ts`

- [ ] **Step 1: Create `src/preload/preload.ts`**

```ts
import { contextBridge, ipcRenderer } from 'electron';
import { IpcChannel, type ModalState } from '../shared/types';

contextBridge.exposeInMainWorld('improveText', {
  copy: (text: string) => ipcRenderer.invoke(IpcChannel.Copy, text),
  close: () => ipcRenderer.invoke(IpcChannel.Close),
  retry: () => ipcRenderer.invoke(IpcChannel.Retry),
  onState: (cb: (state: ModalState) => void) => {
    const listener = (_e: unknown, state: ModalState) => cb(state);
    ipcRenderer.on(IpcChannel.StateUpdate, listener);
    return () => ipcRenderer.removeListener(IpcChannel.StateUpdate, listener);
  },
});
```

- [ ] **Step 2: Verify build**

Run: `npm run build:preload`
Expected: produces `dist/preload/preload.js`.

- [ ] **Step 3: Commit**

```bash
git add src/preload/preload.ts
git commit -m "feat(preload): expose typed IPC bridge to renderer"
```

---

## Task 11: Renderer (React modal UI)

**Files:**
- Create: `src/renderer/index.html`, `src/renderer/main.tsx`, `src/renderer/App.tsx`, `src/renderer/components/OptionCard.tsx`, `src/renderer/components/LoadingSpinner.tsx`, `src/renderer/components/ErrorBanner.tsx`, `src/renderer/styles.css`

- [ ] **Step 1: Create `src/renderer/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Improve Text</title>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Create `src/renderer/main.tsx`**

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
```

- [ ] **Step 3: Create `src/renderer/components/LoadingSpinner.tsx`**

```tsx
import React from 'react';

export function LoadingSpinner(): JSX.Element {
  return (
    <div className="centered">
      <div className="spinner" />
      <div className="muted">Improving…</div>
    </div>
  );
}
```

- [ ] **Step 4: Create `src/renderer/components/OptionCard.tsx`**

```tsx
import React from 'react';

interface Props {
  index: number;
  text: string;
  onPick: (text: string) => void;
}

export function OptionCard({ index, text, onPick }: Props): JSX.Element {
  return (
    <button className="option" onClick={() => onPick(text)}>
      <span className="option-num">{index + 1}</span>
      <span className="option-text">{text}</span>
    </button>
  );
}
```

- [ ] **Step 5: Create `src/renderer/components/ErrorBanner.tsx`**

```tsx
import React from 'react';

interface Props {
  message: string;
  canRetry: boolean;
  onRetry: () => void;
  onClose: () => void;
}

export function ErrorBanner({ message, canRetry, onRetry, onClose }: Props): JSX.Element {
  return (
    <div className="error">
      <div className="error-msg">{message}</div>
      <div className="error-actions">
        {canRetry && <button onClick={onRetry}>Retry</button>}
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Create `src/renderer/App.tsx`**

```tsx
import React, { useEffect, useState } from 'react';
import type { ModalState } from '../shared/types';
import { LoadingSpinner } from './components/LoadingSpinner';
import { OptionCard } from './components/OptionCard';
import { ErrorBanner } from './components/ErrorBanner';

export function App(): JSX.Element {
  const [state, setState] = useState<ModalState>({ kind: 'loading' });

  useEffect(() => window.improveText.onState(setState), []);

  if (state.kind === 'loading') return <LoadingSpinner />;
  if (state.kind === 'error') {
    return (
      <ErrorBanner
        message={state.message}
        canRetry={state.canRetry}
        onRetry={() => window.improveText.retry()}
        onClose={() => window.improveText.close()}
      />
    );
  }
  return (
    <div className="results">
      <div className="header">Pick a rewrite — click to copy</div>
      {state.options.map((text, i) => (
        <OptionCard
          key={i}
          index={i}
          text={text}
          onPick={(t) => window.improveText.copy(t)}
        />
      ))}
    </div>
  );
}
```

- [ ] **Step 7: Create `src/renderer/styles.css`**

```css
:root {
  font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif;
  font-size: 13px;
  color: #1d1d1f;
}
body { margin: 0; background: transparent; }
#root { padding: 16px; }
.centered { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 320px; gap: 12px; }
.muted { color: #6e6e73; }
.spinner { width: 24px; height: 24px; border: 3px solid #d2d2d7; border-top-color: #0071e3; border-radius: 50%; animation: spin 0.9s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.header { font-weight: 600; margin-bottom: 8px; }
.results { display: flex; flex-direction: column; gap: 8px; }
.option { display: flex; gap: 10px; padding: 10px 12px; border: 1px solid #d2d2d7; border-radius: 8px; background: rgba(255,255,255,0.55); text-align: left; cursor: pointer; font: inherit; color: inherit; }
.option:hover { background: rgba(0,113,227,0.08); border-color: #0071e3; }
.option-num { color: #6e6e73; min-width: 14px; }
.option-text { white-space: pre-wrap; }
.error { padding: 16px; }
.error-msg { white-space: pre-wrap; margin-bottom: 12px; }
.error-actions { display: flex; gap: 8px; justify-content: flex-end; }
button { font: inherit; padding: 6px 12px; border-radius: 6px; border: 1px solid #d2d2d7; background: white; cursor: pointer; }
```

- [ ] **Step 8: Build renderer to verify**

Run: `npm run build:renderer`
Expected: produces `dist/renderer/index.html` and assets.

- [ ] **Step 9: Commit**

```bash
git add src/renderer
git commit -m "feat(renderer): add modal UI with loading/result/error states"
```

---

## Task 12: Tray menu

**Files:**
- Create: `src/main/tray.ts`

- [ ] **Step 1: Create `src/main/tray.ts`**

```ts
import { Menu, Tray, app, dialog, shell, nativeImage } from 'electron';
import { join } from 'node:path';
import { LOG_DIR } from './config';
import { install, uninstall } from './services-installer';
import { log } from './logger';

let tray: Tray | null = null;

export function initTray(onUninstallComplete: () => void): void {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'tray-icon.png')
    : join(app.getAppPath(), 'resources', 'tray-icon.png');
  const image = nativeImage.createFromPath(iconPath);
  // Fallback if icon missing — empty image is allowed
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image.resize({ width: 18, height: 18 }));
  tray.setToolTip('Improve Text');
  rebuildMenu(onUninstallComplete);
}

function rebuildMenu(onUninstallComplete: () => void): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Reinstall service',
      click: async () => {
        try {
          await install();
        } catch (err) {
          log.error('Reinstall failed', err);
        }
      },
    },
    {
      label: 'Uninstall…',
      click: async () => {
        const res = await dialog.showMessageBox({
          type: 'warning',
          buttons: ['Cancel', 'Uninstall'],
          defaultId: 0,
          cancelId: 0,
          message: 'Uninstall Improve Text service?',
          detail:
            'This removes the Services menu entry and app data. The app itself stays in /Applications — drag it to Trash to finish.',
        });
        if (res.response !== 1) return;
        try {
          await uninstall();
        } catch (err) {
          log.error('Uninstall failed', err);
        }
        onUninstallComplete();
      },
    },
    { type: 'separator' },
    {
      label: 'Open logs',
      click: () => shell.openPath(LOG_DIR),
    },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}
```

- [ ] **Step 2: Add a placeholder tray icon**

Generate an 18×18 black template PNG (any image works; this is a stand-in until a real icon is designed):

```sh
mkdir -p resources
python3 - <<'PY'
import zlib, struct
w = h = 18
raw = b''.join(b'\x00' + b'\x00\x00\x00\xff' * w for _ in range(h))  # opaque black RGBA rows
def chunk(t, d):
    return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = (
    b'\x89PNG\r\n\x1a\n'
    + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    + chunk(b'IDAT', zlib.compress(raw))
    + chunk(b'IEND', b'')
)
open('resources/tray-icon.png', 'wb').write(png)
PY
```

Verify: `file resources/tray-icon.png` reports `PNG image data, 18 x 18`.

- [ ] **Step 3: Type-check**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 4: Commit**

```bash
git add src/main/tray.ts resources/tray-icon.png
git commit -m "feat(main): add tray menu with reinstall/uninstall/logs"
```

---

## Task 13: App lifecycle + entry

**Files:**
- Create: `src/main/app-lifecycle.ts`, `src/main/index.ts`

- [ ] **Step 1: Create `src/main/app-lifecycle.ts`**

```ts
import { app, dialog } from 'electron';
import { improve } from './claude-client';
import { ClaudeNotFoundError, ClaudeExecError, ClaudeParseError } from './claude-client';
import * as installer from './services-installer';
import * as modal from './modal-window';
import { registerIpc } from './ipc';
import { initTray } from './tray';
import { log } from './logger';

let lastInput: string | null = null;
let busy = false;

function extractText(argv: readonly string[]): string {
  // electron passes flags first; selected text comes as the last positional arg from `open -a ... --args "..."`.
  const args = argv.slice(1).filter((a) => !a.startsWith('-'));
  return args.length ? args[args.length - 1] : '';
}

async function ensureInstalled(): Promise<void> {
  if (installer.isInstalled()) return;
  try {
    await installer.install();
    log.info('Service installed.');
  } catch (err) {
    log.error('Service install failed', err);
    dialog.showErrorBox(
      'Improve Text',
      'Could not install the Services menu entry. See ~/Library/Logs/ImproveText/main.log',
    );
  }
}

async function runImprove(text: string): Promise<void> {
  if (!text.trim()) {
    modal.show({ kind: 'error', message: 'No text was selected.', canRetry: false });
    return;
  }
  if (busy) return; // keep last input; user can retry after current completes
  busy = true;
  lastInput = text;
  modal.show({ kind: 'loading' });
  try {
    const { options } = await improve(text);
    modal.show({ kind: 'result', options, original: text });
  } catch (err) {
    if (err instanceof ClaudeNotFoundError) {
      modal.show({
        kind: 'error',
        message: 'Claude Code CLI not found. Install: https://docs.anthropic.com/claude/claude-code',
        canRetry: false,
      });
    } else if (err instanceof ClaudeExecError) {
      modal.show({
        kind: 'error',
        message: `Claude failed (exit ${err.code}):\n${err.stderr.slice(-500)}`,
        canRetry: true,
      });
    } else if (err instanceof ClaudeParseError) {
      modal.show({
        kind: 'error',
        message: `Couldn't parse response:\n${err.raw.slice(-500)}`,
        canRetry: true,
      });
    } else {
      log.error('Unexpected improve failure', err);
      modal.show({ kind: 'error', message: 'Unexpected error. See logs.', canRetry: true });
    }
  } finally {
    busy = false;
  }
}

export function start(): void {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on('second-instance', (_evt, argv) => {
    void runImprove(extractText(argv));
  });

  app.whenReady().then(async () => {
    if (process.platform === 'darwin') app.dock?.hide();
    await ensureInstalled();

    registerIpc({
      onCopy: () => modal.close(),
      onClose: () => modal.close(),
      onRetry: () => {
        if (lastInput !== null) void runImprove(lastInput);
      },
    });

    initTray(() => {
      modal.close();
      app.quit();
    });

    // If the app was launched directly with text (cold-start path)
    const cold = extractText(process.argv);
    if (cold) void runImprove(cold);
  });

  // No window-all-closed handler: macOS default is to keep app alive when all windows close,
  // which is exactly what we want (tray-only agent).
}
```

- [ ] **Step 2: Create `src/main/index.ts`**

```ts
import { start } from './app-lifecycle';
start();
```

- [ ] **Step 3: Type-check**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 4: Build full project**

Run: `npm run build`
Expected: `dist/main/index.js`, `dist/preload/preload.js`, `dist/renderer/index.html` all present.

- [ ] **Step 5: Commit**

```bash
git add src/main/app-lifecycle.ts src/main/index.ts
git commit -m "feat(main): wire single-instance lifecycle and orchestration"
```

---

## Task 14: Dev runner + electron-builder config

**Files:**
- Modify: `package.json` (add `electron` field if needed; already main set)
- Create: `electron-builder.yml`

- [ ] **Step 1: Create `electron-builder.yml`**

```yaml
appId: com.alexo.improvetext
productName: Improve Text
directories:
  output: out
files:
  - dist/**/*
  - package.json
extraResources:
  - from: resources/ImproveText.workflow
    to: ImproveText.workflow
  - from: resources/tray-icon.png
    to: tray-icon.png
mac:
  category: public.app-category.productivity
  target:
    - dmg
  icon: resources/icon.icns
  hardenedRuntime: false
  identity: null
  extendInfo:
    LSUIElement: true
```

`LSUIElement: true` makes the app a tray-only "agent" (no Dock icon).

- [ ] **Step 2: Add a placeholder `resources/icon.icns`**

Run: `cp resources/tray-icon.png resources/icon.png && sips -s format icns resources/icon.png --out resources/icon.icns && rm resources/icon.png`
Expected: `resources/icon.icns` exists. (Replace with a real icon later.)

- [ ] **Step 3: Add dev-mode env wiring**

Modify `src/main/modal-window.ts` — already reads `VITE_DEV_SERVER_URL`. Update `package.json` `dev:electron` script to pass it:

```json
"dev:electron": "wait-on tcp:5173 && cross-env VITE_DEV_SERVER_URL=http://localhost:5173 electron ."
```

Add `cross-env` to `devDependencies`:

```bash
npm install -D cross-env
```

- [ ] **Step 4: Commit**

```bash
git add electron-builder.yml resources/icon.icns package.json package-lock.json
git commit -m "chore: configure electron-builder DMG packaging"
```

---

## Task 15: Manual smoke test doc + README

**Files:**
- Create: `tests/MANUAL.md`, `README.md`

- [ ] **Step 1: Create `tests/MANUAL.md`**

```markdown
# Manual smoke test

Run after `npm run package`. The DMG is in `out/`.

1. Open the DMG, drag **Improve Text** to **/Applications**.
2. Launch it once from /Applications. (Right-click → Open if Gatekeeper warns.)
3. Verify:
   - Tray icon appears in the menu bar.
   - `~/Library/Services/ImproveText.workflow` exists.
   - `~/Library/Logs/ImproveText/main.log` shows "Service installed.".
4. Open Notes (or any text editor). Type a sentence with informal phrasing. Select it.
5. Right-click → Services → **Improve Text**. (If not visible: System Settings → Keyboard → Keyboard Shortcuts → Services → Text → enable.)
6. Modal appears, loading spinner, then 3 cards.
7. Click card #2 → modal closes → ⌘V in Notes pastes that variant.
8. Trigger again with no selection: modal shows "No text was selected.".
9. Trigger again, then close laptop / disable network → expect "Claude failed" error with Retry.
10. Tray → Uninstall → confirm → Services menu entry disappears within ~10 seconds (`pbs -update` cycle).
```

- [ ] **Step 2: Create `README.md`**

```markdown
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
```

- [ ] **Step 3: Commit**

```bash
git add tests/MANUAL.md README.md
git commit -m "docs: add manual smoke test and README"
```

---

## Task 16: End-to-end verification

- [ ] **Step 1: Run all tests**

Run: `npm test`
Expected: all tests pass (prompt: 3, claude-client: 9, services-installer: 6).

- [ ] **Step 2: Type-check the whole project**

Run: `npm run lint`
Expected: passes.

- [ ] **Step 3: Build production bundles**

Run: `npm run build`
Expected: `dist/main/index.js`, `dist/preload/preload.js`, `dist/renderer/index.html`.

- [ ] **Step 4: Dev launch sanity check**

Run: `npm run dev`
Expected: Electron starts, tray icon appears, no errors in stdout. The modal won't appear unless you trigger via the workflow (which packaged builds install). For dev, simulate by opening a separate terminal and running:

```sh
node -e "require('child_process').spawn(process.execPath, ['.', 'hello world from dev'], { stdio: 'inherit' })"
```

…or simpler: `electron . "hello world"`. Modal should appear with 3 rewrites.

- [ ] **Step 5: Package**

Run: `npm run package`
Expected: `out/Improve Text-0.1.0.dmg`.

- [ ] **Step 6: Run the manual smoke test from `tests/MANUAL.md`**

Walk through every step. Fix anything broken before declaring done.

- [ ] **Step 7: Final commit (if any tweaks)**

```bash
git status
# if anything changed during smoke testing:
git add -A && git commit -m "chore: smoke-test fixes"
```

---

## Coverage check (spec → tasks)

| Spec section | Task |
|--------------|------|
| Goal / user flow | Tasks 8–13 (modal, lifecycle) |
| Tech stack | Task 1 |
| Architecture (Quick Action → app → claude → modal) | Tasks 7, 13 |
| Components: config, logger | Task 3 |
| Components: prompt | Task 4 |
| Components: claude-client | Task 5 |
| Components: services-installer | Task 6 |
| Components: ipc | Task 8 |
| Components: modal-window | Task 9 |
| Components: tray | Task 12 |
| Components: app-lifecycle | Task 13 |
| Renderer + preload | Tasks 10, 11 |
| Workflow bundle | Task 7 |
| Build/dist | Task 14 |
| Prompt template | Task 4 |
| Error handling matrix | Task 13 (handlers) + Task 11 (UI) |
| Install / first-run heal / uninstall | Tasks 6, 12, 13 |
| Testing (unit + manual) | Tasks 4–6, 15, 16 |
| Folder structure | Whole plan |
| Open risks | Mitigated in error handling (Task 13) and README (Task 15) |
