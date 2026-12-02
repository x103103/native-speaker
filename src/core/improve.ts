import { runClaude, type SpawnFn } from './claude-cli.ts';
import { ImproveError } from './errors.ts';
import { parseOptions } from './parse.ts';
import { buildPrompt } from './prompt.ts';

export interface ImproveDeps {
  spawn?: SpawnFn;
}

export async function improveText(text: string, deps: ImproveDeps = {}): Promise<string[]> {
  if (!text.trim()) throw new ImproveError('empty-input', 'No text was selected.');
  const stdout = await runClaude(buildPrompt(text), deps.spawn);
  return parseOptions(stdout);
}
