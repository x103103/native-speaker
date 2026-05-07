import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { log } from './logger';

const CANDIDATES = [
  '/opt/homebrew/bin/claude',
  '/usr/local/bin/claude',
  join(homedir(), '.claude', 'local', 'claude'),
  join(homedir(), '.claude', 'local', 'bin', 'claude'),
  join(homedir(), '.npm-global', 'bin', 'claude'),
  join(homedir(), '.local', 'bin', 'claude'),
  join(homedir(), '.bun', 'bin', 'claude'),
  join(homedir(), '.volta', 'bin', 'claude'),
  join(homedir(), '.nvm', 'versions', 'node'),
];

let cached: string | null = null;

function viaLoginShell(): string | null {
  const shell = process.env.SHELL || '/bin/zsh';
  try {
    const out = execFileSync(shell, ['-ilc', 'command -v claude'], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (out && existsSync(out)) return out;
  } catch (err) {
    log.warn(`login-shell claude lookup failed: ${(err as Error).message}`);
  }
  return null;
}

function viaCandidates(): string | null {
  for (const p of CANDIDATES) {
    if (existsSync(p)) return p;
  }
  return null;
}

export function resolveClaudeBin(): string {
  if (cached) return cached;
  const found = viaLoginShell() ?? viaCandidates();
  cached = found ?? 'claude';
  log.info(`resolved claude bin: ${cached}`);
  return cached;
}
