/**
 * The worker of the preparation queue (docs/techniques/11 rev 4 §4.3): the `reading-prep` event and its token; one
 * invocation runs the chart job, then the other twelve; a failed job does not stop the next dashboard; the requirements
 * are recorded on each job; off with READING_PREP=0; one preparation per chart. Fake processors and fake tables: no
 * database, no model.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseReadingPrepEvent, readingPrepEventPayload, runPreparation, runPrepSweep, type DispatchDeps } from '../../../../src/reading/prep/dispatch.js';
import { claimChartLease, ensurePrepJobs, readPrepJobs } from '../../../../src/reading/prep/queue.js';
import type { Processor } from '../../../../src/reading/prep/processors/types.js';
import { UNITS } from '../../../../src/reading/prep/requirements.js';
import { fakePrepPrisma, type Clock } from './fakes.js';

const T0 = new Date('2026-11-22T12:00:00Z');
let saved: Record<string, string | undefined> = {};
beforeEach(() => {
  saved = { t: process.env.KUNDLI_SYNC_EVENT_TOKEN, l: process.env.AWS_LAMBDA_FUNCTION_NAME };
  process.env.KUNDLI_SYNC_EVENT_TOKEN = 'secret-token';
  delete process.env.AWS_LAMBDA_FUNCTION_NAME;
});
afterEach(() => {
  for (const [k, name] of [['t', 'KUNDLI_SYNC_EVENT_TOKEN'], ['l', 'AWS_LAMBDA_FUNCTION_NAME']] as const) {
    if (saved[k] === undefined) delete process.env[name];
    else process.env[name] = saved[k];
  }
});

/** fake processors: each records one found unit; `fail` names dashboards whose processor throws */
function processors(fail: string[] = []): Record<string, Processor> {
  const p: Processor = async (ctx) => {
    if (fail.includes(ctx.job.dashboard)) throw new Error(`boom in ${ctx.job.dashboard}`);
    ctx.log.missing({ unit: UNITS.lensThread, scope: 'lens', scopeKey: ctx.job.dashboard, phase3: true });
    return { calls: 0, costUsd: 0 };
  };
  return { chart: p, self: p, board: p, lucky: p, lens: p };
}

function deps(c: Clock, prisma: unknown, o: Partial<DispatchDeps> = {}): DispatchDeps {
  return {
    prisma: prisma as never,
    enabled: true,
    now: () => c.now,
    sleep: async (ms) => void (c.now = new Date(c.now.getTime() + ms)),
    invoke: async () => true,
    pipeline: async () => null,
    processors: processors(),
    asOf: '2026-11-22',
    ...o,
  };
}

describe('the event', () => {
  it('is recognised only with the right token and a plain id', () => {
    expect(parseReadingPrepEvent(readingPrepEventPayload('k-1'))).toEqual({ kundliId: 'k-1' });
    expect(parseReadingPrepEvent({ source: 'aiastra', 'detail-type': 'reading-prep', detail: { kundliId: 'k-1', token: 'wrong' } })).toBeNull();
    expect(parseReadingPrepEvent({ source: 'aiastra', 'detail-type': 'reading-prep', detail: { kundliId: 'k 1; drop', token: 'secret-token' } })).toBeNull();
    expect(parseReadingPrepEvent({ source: 'aiastra', 'detail-type': 'kundli-sync', detail: { kundliId: 'k-1', token: 'secret-token' } })).toBeNull();
    delete process.env.KUNDLI_SYNC_EVENT_TOKEN;
    expect(parseReadingPrepEvent({ source: 'aiastra', 'detail-type': 'reading-prep', detail: { kundliId: 'k-1', token: '' } })).toBeNull();
  });
});

describe('one invocation', () => {
  it('runs the chart job, then all twelve, and records each job\'s requirements', async () => {
    const c = { now: new Date(T0) };
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const r = await runPreparation(deps(c, p), 'k1');
    expect(r.status).toBe('ran');
    expect(r.jobs[0]!.dashboard).toBe('chart');
    expect(r.jobs).toHaveLength(13);
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs.every((j) => j.status === 'done' && j.settled_at)).toBe(true);
    expect(jobs.find((j) => j.dashboard === 'dating')!.requirements).toEqual([expect.objectContaining({ unit: UNITS.lensThread, scopeKey: 'dating', state: 'missing' })]);
    expect(p._leases).toHaveLength(0); // the chart lease is given back
  });

  it('a failed job does not stop the next dashboard: three tries, then failed, and the rest are done', async () => {
    const c = { now: new Date(T0) };
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    await runPreparation(deps(c, p, { processors: processors(['love']) }), 'k1');
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs.find((j) => j.dashboard === 'love')).toMatchObject({ status: 'failed', attempts: 3, error: 'boom in love' });
    expect(jobs.filter((j) => j.dashboard !== 'love').every((j) => j.status === 'done')).toBe(true);
  });

  it('a chart job that fails for good settles its dependents as skipped', async () => {
    const c = { now: new Date(T0) };
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    await runPreparation(deps(c, p, { processors: processors(['chart']) }), 'k1');
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs[0]).toMatchObject({ status: 'failed', attempts: 3 });
    expect(jobs.slice(1).every((j) => j.status === 'skipped')).toBe(true);
  });

  it('does nothing with READING_PREP=0, or while another invocation holds the chart', async () => {
    const c = { now: new Date(T0) };
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    expect((await runPreparation(deps(c, p, { enabled: false }), 'k1')).status).toBe('off');
    await claimChartLease(p, 'k1', 'other-invocation', 60_000, 2);
    expect((await runPreparation(deps(c, p), 'k1')).status).toBe('busy');
    expect((await readPrepJobs(p, 'k1'))[0]!.status).toBe('queued');
  });

  it('stops at its budget and sends itself the event again', async () => {
    const c = { now: new Date(T0) };
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    let invoked = 0;
    const slow: Processor = async () => {
      c.now = new Date(c.now.getTime() + 6 * 60_000);
      return { calls: 0, costUsd: 0 };
    };
    const r = await runPreparation(deps(c, p, { budgetMs: 10 * 60_000, processors: { chart: slow, self: slow, board: slow, lucky: slow, lens: slow }, invoke: async () => ((invoked += 1), true) }), 'k1');
    expect(r.stoppedForBudget).toBe(true);
    expect(invoked).toBe(1);
  });
});

describe('the sweep', () => {
  it('starts the charts with runnable jobs', async () => {
    const c = { now: new Date(T0) };
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const started: string[] = [];
    const r = await runPrepSweep({ ...deps(c, p), invoke: async (id) => (started.push(id), true) });
    expect(r).toMatchObject({ status: 'ran', started: ['k1'] });
    expect(started).toEqual(['k1']);
  });
});
