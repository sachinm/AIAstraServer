/**
 * Gemini cache rule (Sachin, 2026-11-22; docs/gemini-cache/README.md): no cache at sign-up, login, profile save or chart
 * completion. The chat path is the only place that asks for the per-user chat cache, when a question is asked.
 * Static check over the source, so a new call at sign-up fails here before it costs anything.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...tsFiles(p));
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

const CALL = /ensureGeminiCacheForUser\s*\(/;

describe('ensureGeminiCacheForUser callers', () => {
  it('is not called at sign-up, login, profile save or chart completion', () => {
    for (const rel of ['src/services/authService.ts', 'src/services/profileService.ts', 'src/services/kundliQueueService.ts', 'src/services/kundliSyncWorker.ts']) {
      const text = readFileSync(path.join(ROOT, rel), 'utf8');
      expect(CALL.test(text), rel).toBe(false);
    }
  });

  it('is called only by the chat path (and defined in its own service)', () => {
    const callers = tsFiles(SRC)
      .filter((f) => CALL.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'))
      .filter((f) => f !== 'src/services/geminiCacheService.ts')
      .sort();
    expect(callers).toEqual(['src/services/geminiChatService.ts']);
  });
});
