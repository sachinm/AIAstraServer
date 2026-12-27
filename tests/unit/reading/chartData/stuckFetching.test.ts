/**
 * A row left `fetching` longer than KUNDLI_DATA_STUCK_FETCH_MIN (10 minutes) is reset to `failed` so it is asked again
 * (doc 14 §3). Fake Prisma: checks the one update it sends, and that the reset row is due under the retry schedule.
 */
import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { CHART_TYPE_BY_ID } from '../../../../src/reading/chartData/catalog.js';
import { needsFetch, resetStuckFetching, type StoredRow } from '../../../../src/reading/chartData/store.js';
import { rowState } from '../../../../src/reading/pipeline/manifest.js';

describe('resetStuckFetching', () => {
  it('resets only this kundli\'s rows fetching for more than 10 minutes, without touching the sealed error', async () => {
    const updateMany = vi.fn(async () => ({ count: 2 }));
    const prisma = { kundliData: { updateMany } } as unknown as PrismaClient;
    const now = Date.UTC(2026, 10, 22, 17, 0, 0);
    expect(await resetStuckFetching(prisma, 'k1', now, 10 * 60_000)).toBe(2);
    const arg = (updateMany.mock.calls[0] as unknown as [{ where: Record<string, unknown>; data: Record<string, unknown> }])[0];
    const cutoff = new Date(now - 10 * 60_000);
    expect(arg.where).toEqual({ kundli_id: 'k1', status: 'fetching', OR: [{ fetch_started_at: null }, { fetch_started_at: { lt: cutoff } }] });
    expect(arg.data).toEqual({ status: 'failed', fetched_at: cutoff });
    expect(arg.data).not.toHaveProperty('error');
  });

  it('defaults to KUNDLI_DATA_STUCK_FETCH_MIN', async () => {
    const saved = process.env.KUNDLI_DATA_STUCK_FETCH_MIN;
    process.env.KUNDLI_DATA_STUCK_FETCH_MIN = '30';
    try {
      const updateMany = vi.fn(async () => ({ count: 0 }));
      const now = Date.UTC(2026, 10, 22, 17, 0, 0);
      await resetStuckFetching({ kundliData: { updateMany } } as unknown as PrismaClient, 'k1', now);
      const arg = (updateMany.mock.calls[0] as unknown as [{ data: { fetched_at: Date } }])[0];
      expect(arg.data.fetched_at.getTime()).toBe(now - 30 * 60_000);
    } finally {
      if (saved === undefined) delete process.env.KUNDLI_DATA_STUCK_FETCH_MIN;
      else process.env.KUNDLI_DATA_STUCK_FETCH_MIN = saved;
    }
  });

  it('the reset row is due at once and the manifest names it retrying, not missing', () => {
    const now = Date.UTC(2026, 10, 22, 17, 0, 0);
    const cutoff = new Date(now - 10 * 60_000);
    const row: StoredRow = { dataType: 'dasha.kaala', variant: '', params: {}, calcVersion: null, payload: null, status: 'failed', error: null, fetchStartedAt: new Date(now - 60 * 60_000), fetchedAt: cutoff, validTo: null };
    const type = { ...CHART_TYPE_BY_ID.get('dasha.kaala')!, served: true };
    expect(needsFetch(row, type, now, 90_000)).toBe(true);
    expect(rowState(row, new Date(now))).toMatchObject({ state: 'retrying', code: 'failed', failures: 1 });
  });
});
