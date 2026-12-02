import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { ImproveError, improveText, type SpawnFn } from '../../src/core/index.ts';
import { parseOptions } from '../../src/core/parse.ts';

describe('parseOptions', () => {
  it('parses clean JSON', () => {
    assert.deepEqual(parseOptions('{"options":["a","b","c"]}'), ['a', 'b', 'c']);
  });

  it('strips ```json fences', () => {
    assert.deepEqual(parseOptions('```json\n{"options":["x","y","z"]}\n```'), ['x', 'y', 'z']);
  });

  it('extracts the first object from surrounding prose and duplicates', () => {
    assert.deepEqual(parseOptions('Here: {"options":["a","b"]}{"options":["x","y"]} done'), ['a', 'b']);
  });

  it('rejects too few or too many options', () => {
    assert.throws(() => parseOptions('{"options":["only"]}'), { kind: 'bad-response' });
    assert.throws(() => parseOptions('{"options":["a","b","c","d"]}'), { kind: 'bad-response' });
  });

  it('rejects garbage', () => {
    assert.throws(() => parseOptions('not json'), { kind: 'bad-response' });
    assert.throws(() => parseOptions('null'), { kind: 'bad-response' });
  });
});

function fakeSpawn(opts: { stdout?: string; stderr?: string; code?: number; error?: NodeJS.ErrnoException }) {
  const calls: { cmd: string; args: string[]; stdin: string }[] = [];
  const spawn = ((cmd: string, args: string[]) => {
    const proc = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
    });
    const call = { cmd, args, stdin: '' };
    calls.push(call);
    proc.stdin.on('data', (c) => (call.stdin += c));
    proc.stdin.on('finish', () => {
      if (opts.error) return void proc.emit('error', opts.error);
      proc.stdout.end(opts.stdout ?? '');
      proc.stderr.end(opts.stderr ?? '');
      setImmediate(() => proc.emit('close', opts.code ?? 0, null));
    });
    return proc;
  }) as unknown as SpawnFn;
  return { spawn, calls };
}

describe('improveText', () => {
  it('sends the prompt on stdin with tools disabled and returns options', async () => {
    const { spawn, calls } = fakeSpawn({ stdout: '{"options":["a","b","c"]}' });
    assert.deepEqual(await improveText('hello world', { spawn }), ['a', 'b', 'c']);
    assert.match(calls[0].stdin, /<text>\nhello world\n<\/text>/);
    assert.deepEqual(calls[0].args.slice(0, 5), ['-p', '--model', 'haiku', '--tools', '']);
  });

  it('rejects blank input without calling Claude', async () => {
    const { spawn, calls } = fakeSpawn({});
    await assert.rejects(improveText('  \n', { spawn }), (err: ImproveError) => {
      assert.equal(err.kind, 'empty-input');
      assert.equal(err.retryable, false);
      return true;
    });
    assert.equal(calls.length, 0);
  });

  it('reports a missing CLI as not retryable', async () => {
    const error = Object.assign(new Error('nope'), { code: 'ENOENT' });
    await assert.rejects(improveText('hi', fakeSpawn({ error })), { kind: 'cli-missing', retryable: false });
  });

  it('reports a non-zero exit with stderr as retryable', async () => {
    await assert.rejects(improveText('hi', fakeSpawn({ code: 1, stderr: 'boom' })), {
      kind: 'cli-failed',
      retryable: true,
      message: /exit 1[\s\S]*boom/,
    });
  });
});
