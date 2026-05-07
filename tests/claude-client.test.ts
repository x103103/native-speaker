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

  it('handles concatenated/duplicated JSON objects by taking the first', async () => {
    const spawn = vi.fn(() =>
      makeProc({
        stdout: '{"options":["a","b","c"]}{"options":["x","y","z"]}',
      }),
    ) as any;
    const res = await improveWith(spawn, 'hi');
    expect(res.options).toEqual(['a', 'b', 'c']);
  });

  it('extracts JSON object surrounded by prose', async () => {
    const spawn = vi.fn(() =>
      makeProc({
        stdout: 'Here you go: {"options":["a","b","c"]} hope this helps',
      }),
    ) as any;
    const res = await improveWith(spawn, 'hi');
    expect(res.options).toEqual(['a', 'b', 'c']);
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
    expect(captured!.cmd).toMatch(/(^|\/)claude$/);
    expect(captured!.args).toContain('-p');
    expect(captured!.args).toContain('--model');
    expect(captured!.args).toContain('haiku');
  });
});
