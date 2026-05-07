import type { spawn as nodeSpawn } from 'node:child_process';
import { spawn as realSpawn } from 'node:child_process';
import { z } from 'zod';
import { CLAUDE_MODEL } from './config';
import { buildPrompt } from './prompt';
import { resolveClaudeBin } from './resolve-claude';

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
    super(
      `Could not parse claude output: ${cause instanceof Error ? cause.message : String(cause ?? '')}`,
    );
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

export async function improveWith(
  spawnFn: SpawnFn,
  text: string,
): Promise<ImproveResult> {
  const prompt = buildPrompt(text);
  return new Promise((resolve, reject) => {
    let proc;
    try {
      proc = spawnFn(resolveClaudeBin(), ['-p', '--model', CLAUDE_MODEL, prompt]);
    } catch (err) {
      reject(err);
      return;
    }

    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });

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
      const candidate = extractFirstJsonObject(cleaned) ?? cleaned;
      let parsed: unknown;
      try {
        parsed = JSON.parse(candidate);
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
