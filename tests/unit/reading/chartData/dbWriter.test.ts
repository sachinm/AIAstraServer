/**
 * Database use during the engine pull (doc 14 §3): one serial writer per repository, passing database errors retried
 * with back-off, and a pool that lets running items finish before it throws. No database: fakes only.
 */
import { describe, expect, it, vi } from 'vitest';
import { createSerialWriter, dbErrorClass, isRetryableDbError, serialRetryRepo, withDbRetry } from '../../../../src/reading/chartData/dbWriter.js';
import { pool, type ChartDataRepo, type FetchResult, type RowKey } from '../../../../src/reading/chartData/store.js';

const prismaError = (code: string, message = 'x') => Object.assign(new Error(message), { code });
const noSleep = async (_ms: number): Promise<void> => undefined;

describe('isRetryableDbError', () => {
  it('retries the pool timeout, unreachable server and dropped connections by code', () => {
    for (const code of ['P2024', 'P1001', 'P1002', 'P1008', 'P1017', 'P2034']) expect(isRetryableDbError(prismaError(code)), code).toBe(true);
  });

  it('retries the staging failures of 2026-11-22 by their text, whatever the code', () => {
    expect(isRetryableDbError(new Error('Timed out fetching a new connection from the connection pool. (Current connection pool timeout: 10, connection limit: 1)'))).toBe(true);
    expect(isRetryableDbError(prismaError('P2010', 'Raw query failed. Code: `XX000`. Message: `FATAL: service temporarily unavailable`'))).toBe(true);
    expect(isRetryableDbError(new Error('server conn crashed?'))).toBe(true);
    expect(isRetryableDbError(new Error("Can't reach database server at host:5432"))).toBe(true);
    expect(isRetryableDbError(new Error('read ECONNRESET'))).toBe(true);
  });

  it('does not retry real failures: a unique violation, a missing table, a bad value', () => {
    expect(isRetryableDbError(prismaError('P2002', 'Unique constraint failed'))).toBe(false);
    expect(isRetryableDbError(prismaError('P2021', 'The table `kundli_data` does not exist'))).toBe(false);
    expect(isRetryableDbError(new Error('Invalid value for argument'))).toBe(false);
    expect(isRetryableDbError(null)).toBe(false);
  });

  it('classifies for logs without the message', () => {
    expect(dbErrorClass(prismaError('P2024'))).toBe('db_pool_timeout');
    expect(dbErrorClass(new Error('FATAL: service temporarily unavailable'))).toBe('db_unavailable');
    expect(dbErrorClass(prismaError('P2034'))).toBe('db_conflict');
    expect(dbErrorClass(new Error('boom'))).toBe('db_other');
  });
});

describe('withDbRetry', () => {
  it('waits and tries again on a passing error, then returns', async () => {
    const sleep = vi.fn(noSleep);
    let n = 0;
    const out = await withDbRetry(async () => {
      n += 1;
      if (n < 3) throw prismaError('P2024');
      return 'ok';
    }, { delaysMs: [10, 20, 30], sleep });
    expect(out).toBe('ok');
    expect(n).toBe(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20]);
  });

  it('gives up after one try more than there are waits', async () => {
    const fn = vi.fn(async () => {
      throw prismaError('P1017');
    });
    await expect(withDbRetry(fn, { delaysMs: [1, 1], sleep: noSleep })).rejects.toMatchObject({ code: 'P1017' });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('throws other errors at once', async () => {
    const fn = vi.fn(async () => {
      throw prismaError('P2002');
    });
    await expect(withDbRetry(fn, { delaysMs: [1, 1], sleep: noSleep })).rejects.toMatchObject({ code: 'P2002' });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('createSerialWriter', () => {
  it('runs one task at a time, in order, and a failure does not stop the next', async () => {
    const w = createSerialWriter();
    let running = 0;
    let most = 0;
    const order: number[] = [];
    const task = (i: number, fail = false) => async () => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      order.push(i);
      running -= 1;
      if (fail) throw new Error(`t${i}`);
      return i;
    };
    const results = await Promise.allSettled([w.run(task(1)), w.run(task(2, true)), w.run(task(3)), w.run(task(4))]);
    expect(most).toBe(1);
    expect(order).toEqual([1, 2, 3, 4]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    expect(w.pending).toBe(0);
  });
});

describe('serialRetryRepo', () => {
  function slowRepo() {
    let inFlight = 0;
    let most = 0;
    let failNext = 0;
    const writes: string[] = [];
    const write = async (label: string) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((r) => setTimeout(r, 3));
      inFlight -= 1;
      if (failNext > 0) {
        failNext -= 1;
        throw prismaError('P2024', 'Timed out fetching a new connection from the connection pool');
      }
      writes.push(label);
    };
    const repo: ChartDataRepo = {
      loadTypes: async () => [],
      readRows: async () => [],
      readLegacy: async () => ({}),
      claim: async (_k: string, key: RowKey) => {
        await write(`claim:${key.dataType}`);
        return true;
      },
      complete: async (_k: string, key: RowKey, _a: string, _r: FetchResult) => write(`complete:${key.dataType}`),
      kundliRequest: async () => null,
    };
    return { repo, writes, most: () => most, failTimes: (n: number) => (failNext = n) };
  }

  it('never has two writes in flight, however many callers write at once', async () => {
    const s = slowRepo();
    const repo = serialRetryRepo(s.repo, { delaysMs: [1], sleep: noSleep, onRetry: () => undefined });
    const keys = ['a', 'b', 'c', 'd'].map((dataType) => ({ dataType, variant: '' }));
    await Promise.all(keys.map(async (k) => {
      await repo.claim('k1', k, {}, 'LAHIRI', 90_000);
      await repo.complete('k1', k, 'LAHIRI', { status: 'ready', payload: {}, calcVersion: null });
    }));
    expect(s.most()).toBe(1);
    expect(s.writes).toHaveLength(8);
  });

  it('retries a pool timeout instead of failing the row', async () => {
    const s = slowRepo();
    const onRetry = vi.fn();
    const repo = serialRetryRepo(s.repo, { delaysMs: [1, 1, 1], sleep: noSleep, onRetry });
    s.failTimes(2);
    await repo.complete('k1', { dataType: 'varga.d9', variant: '' }, 'LAHIRI', { status: 'ready', payload: {}, calcVersion: null });
    expect(s.writes).toEqual(['complete:varga.d9']);
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onRetry.mock.calls[0]![0]).toMatchObject({ errorClass: 'db_pool_timeout' });
  });
});

describe('pool', () => {
  it('lets the items already running finish before it throws the first error, and starts no new item', async () => {
    const started: number[] = [];
    const finished: number[] = [];
    const run = async (i: number) => {
      started.push(i);
      await new Promise((r) => setTimeout(r, i === 1 ? 1 : 10));
      if (i === 1) throw new Error('first');
      finished.push(i);
    };
    await expect(pool([1, 2, 3, 4, 5, 6], 3, run)).rejects.toThrow('first');
    // 1, 2, 3 started together; 1 failed; 2 and 3 were let finish; 4, 5, 6 never started
    expect(started.sort()).toEqual([1, 2, 3]);
    expect(finished.sort()).toEqual([2, 3]);
  });

  it('runs every item when nothing throws', async () => {
    const seen: number[] = [];
    await pool([1, 2, 3, 4, 5], 2, async (i) => {
      seen.push(i);
    });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
