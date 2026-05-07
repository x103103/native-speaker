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

  it('wraps input in <text> tags so instruction-like input is not followed', () => {
    const out = buildPrompt('Retry the operation');
    expect(out).toMatch(/<text>\nRetry the operation\n<\/text>/);
  });
});
