import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { CLAUDE_BIN, CLAUDE_MODEL, CLAUDE_TIMEOUT_MS } from './config.ts';
import { ImproveError } from './errors.ts';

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

export function runClaude(prompt: string, spawnFn: SpawnFn = spawn): Promise<string> {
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
          ? new ImproveError('cli-missing', `Claude Code CLI not found at "${CLAUDE_BIN}". Re-run scripts/install.sh.`)
          : err,
      );
    });

    proc.on('close', (code, signal) => {
      if (signal === 'SIGTERM') {
        reject(new ImproveError('timeout', 'Claude took too long to answer.'));
      } else if (code !== 0) {
        reject(new ImproveError('cli-failed', `Claude failed (exit ${code}):\n${(stderr || stdout).trim().slice(-500)}`));
      } else {
        resolve(stdout);
      }
    });

    proc.stdin?.end(prompt);
  });
}
