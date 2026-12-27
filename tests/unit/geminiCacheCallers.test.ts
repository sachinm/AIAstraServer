/**
 * Gemini cache rule (Sachin, 2026-11-22 and 2026-12-25; docs/gemini-cache/README.md): the login-time chart cache, kept at
 * Gemini for 7 days, is gone and must not come back. Static check over the source, so it fails here before it costs.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return tsFiles(p);
    return name.endsWith('.ts') ? [p] : [];
  });
}

describe('the removed login-time Gemini cache', () => {
  it('has no service and no caller', () => {
    expect(existsSync(path.join(ROOT, 'src/services/geminiCacheService.ts'))).toBe(false);
    const callers = tsFiles(path.join(ROOT, 'src')).filter((f) => /ensureGeminiCacheForUser\s*\(/.test(readFileSync(f, 'utf8')));
    expect(callers).toEqual([]);
  });
});
