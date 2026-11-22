/**
 * The store of prepared answers (docs/techniques/11 rev 4 §4.5): reuse on an input-hash match; a scoped delete that
 * removes only an answer superseded under the same key and dates; a digest rebuild deletes nothing here. Fakes only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { contentHash, findPreparedOn, getOrMakePrepared, NATAL_FROM, NATAL_TO, savePrepared, type PreparedKey } from '../../../../src/reading/prep/store.js';
import { fakePrepPrisma } from './fakes.js';

const clock = { now: new Date('2026-11-22T12:00:00Z') };
const key = (o: Partial<PreparedKey> = {}): PreparedKey => ({ kundliId: 'k1', unit: 'reading.natal.core', scope: 'chart', scopeKey: '', validFrom: NATAL_FROM, validTo: NATAL_TO, inputHash: 'h1', ...o });

describe('reuse on an input-hash match', () => {
  it('a unit stored with the same key is read, not made again', async () => {
    const p = fakePrepPrisma(clock);
    const make = vi.fn(() => ({ answer: { text: 'core' } }));
    const a = await getOrMakePrepared(p, key(), make);
    const b = await getOrMakePrepared(p, key(), make);
    expect(make).toHaveBeenCalledTimes(1);
    expect(a.reused).toBe(false);
    expect(b).toMatchObject({ reused: true, record: { id: a.record.id } });
  });

  it('the content hash is the same for the same content in any key order, and differs when it changes', () => {
    expect(contentHash({ a: 1, b: [1, 2] })).toBe(contentHash({ b: [1, 2], a: 1 }));
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
  });

  it('a requirement resolves to the newest answer whose dates cover the day', async () => {
    const p = fakePrepPrisma(clock);
    await savePrepared(p, key({ unit: 'reading.dated.frame', validFrom: '2025-11-16', validTo: '2028-11-16' }), { answer: { n: 1 } });
    expect(await findPreparedOn(p, { kundliId: 'k1', unit: 'reading.dated.frame', on: '2026-11-22' })).toMatchObject({ answer: { n: 1 } });
    expect(await findPreparedOn(p, { kundliId: 'k1', unit: 'reading.dated.frame', on: '2029-01-01' })).toBeNull();
  });
});

describe('the scoped delete', () => {
  it('keeps an answer whose input hash is unchanged', async () => {
    const p = fakePrepPrisma(clock);
    const first = await savePrepared(p, key(), { answer: { text: 'core' } });
    // the processor runs again after a rebuild and computes the same hash
    const again = await getOrMakePrepared(p, key(), () => ({ answer: { text: 'core' } }));
    expect(again.record.id).toBe(first.id);
    expect(p._prepared).toHaveLength(1);
  });

  it('deletes only what a new hash supersedes under the same key and dates', async () => {
    const p = fakePrepPrisma(clock);
    await savePrepared(p, key({ inputHash: 'old' }), { answer: 1 });
    await savePrepared(p, key({ unit: 'reading.dated.frame', validFrom: '2020-01-01', validTo: '2025-11-15', inputHash: 'x' }), { answer: 2 }); // another period
    await savePrepared(p, key({ scope: 'board', scopeKey: 'love', unit: 'reading.board.slice', inputHash: 'y' }), { answer: 3 }); // another scope
    await savePrepared(p, key({ inputHash: 'new' }), { answer: 4 });
    expect(p._prepared.map((r: { input_hash: string }) => r.input_hash).sort()).toEqual(['new', 'x', 'y']);
  });

  it('a digest rebuild deletes nothing from the store (it resets the jobs instead)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../../src/reading/digest/build.ts'), 'utf8');
    expect(src).not.toMatch(/readingPrepared|reading_prepared"/);
    expect(src).toMatch(/resetPrepJobs/);
  });
});
