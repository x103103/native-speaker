import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { CLAUDE_BIN, CLAUDE_MODEL, CLAUDE_TIMEOUT_MS } from './config.ts';
import { buildPrompt } from './prompt.ts';

export class ImproveError extends Error {}

export type SpawnFn = typeof spawn;

// No tools, no MCP, no session file and a neutral cwd keep the CLI start-up short and stop the
// selected text from steering Claude into doing anything but rewriting.
const CLAUDE_ARGS = [
  '-p',
  '--model', CLAUDE_MODEL,
  '--tools', '',
  '--strict-mcp-config',
  '--no-session-persistence',
];

function stripFences(s: string): string {
  const trimmed = s.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1].trim() : trimmed;
}

function extractFirstJsonObject(s: string): string | null {
  const start = s.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let escape = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

function isOptionList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.length <= 3 &&
    value.every((v) => typeof v === 'string' && v.trim().length > 0)
  );
}

export function parseOptions(stdout: string): string[] {
  const cleaned = stripFences(stdout);
  const candidate = extractFirstJsonObject(cleaned) ?? cleaned;
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    throw new ImproveError(`Couldn't parse Claude's response:\n${stdout.slice(-500)}`);
  }
  const options = (parsed as { options?: unknown } | null)?.options;
  if (!isOptionList(options)) {
    throw new ImproveError(`Claude's response had no usable options:\n${stdout.slice(-500)}`);
  }
  return options;
}

export function improve(text: string, spawnFn: SpawnFn = spawn): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const proc = spawnFn(CLAUDE_BIN, CLAUDE_ARGS, {
      cwd: tmpdir(),
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: CLAUDE_TIMEOUT_MS,
    });

    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (chunk) => (stdout += chunk));
    proc.stderr?.on('data', (chunk) => (stderr += chunk));

    proc.on('error', (err: NodeJS.ErrnoException) => {
      reject(
        err.code === 'ENOENT'
          ? new ImproveError(`Claude Code CLI not found at "${CLAUDE_BIN}". Re-run scripts/install.sh.`)
          : err,
      );
    });

    proc.on('close', (code, signal) => {
      if (signal === 'SIGTERM') {
        reject(new ImproveError('Claude took too long to answer.'));
      } else if (code !== 0) {
        reject(new ImproveError(`Claude failed (exit ${code}):\n${(stderr || stdout).trim().slice(-500)}`));
      } else {
        try {
          resolve(parseOptions(stdout));
        } catch (err) {
          reject(err);
        }
      }
    });

    proc.stdin?.end(buildPrompt(text));
  });
}
