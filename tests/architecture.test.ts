import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(import.meta.dirname, '..', 'src');
const CORE_ALLOWED_BUILTINS = new Set(['node:child_process', 'node:os']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|js)$/.test(f))
    .map((f) => join(dir, f));
}

function importsOf(file: string): string[] {
  const src = readFileSync(file, 'utf8');
  return [...src.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
}

describe('architecture', () => {
  it('keeps core independent of any interface', () => {
    for (const file of sourceFiles(join(SRC, 'core'))) {
      for (const spec of importsOf(file)) {
        const ok = spec.startsWith('./') || CORE_ALLOWED_BUILTINS.has(spec);
        assert.ok(ok, `${relative(SRC, file)} imports "${spec}"`);
      }
    }
  });

  it('lets adapters reach core only through core/index.ts', () => {
    const adapters = readdirSync(SRC).filter((d) => d !== 'core');
    for (const adapter of adapters) {
      for (const file of sourceFiles(join(SRC, adapter))) {
        for (const spec of importsOf(file).filter((s) => s.includes('/core/'))) {
          assert.match(spec, /\/core\/index\.ts$/, `${relative(SRC, file)} imports "${spec}"`);
        }
      }
    }
  });
});
