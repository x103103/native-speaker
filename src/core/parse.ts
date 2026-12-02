import { ImproveError } from './errors.ts';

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
    throw new ImproveError('bad-response', `Couldn't parse Claude's response:\n${stdout.slice(-500)}`);
  }
  const options = (parsed as { options?: unknown } | null)?.options;
  if (!isOptionList(options)) {
    throw new ImproveError('bad-response', `Claude's response had no usable options:\n${stdout.slice(-500)}`);
  }
  return options;
}
