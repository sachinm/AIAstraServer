/**
 * The queue (docs/techniques/11 rev 4 §4.3): jobs written when the chart is ready; one-statement claims (two claimers,
 * one wins); job 0 releases the rest; three attempts then failed; a lapsed lease is requeued by the sweep; a failed job
 * is tried again after 30 minutes and stays settled for the gate. In-memory fakes only: no database, no model.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CHART_FAILED,
  claimChartLease,
  claimNextJob,
  countJobs,
  ensurePrepJobs,
  failJobAttempt,
  finishJob,
  readPrepJobs,
  resetPrepJobs,
  sweepPrepJobs,
} from '../../../../src/reading/prep/queue.js';
import { fakePrepPrisma, type Clock } from './fakes.js';

const T0 = new Date('2026-11-22T12:00:00Z');
const LEASE = 5 * 60_000;
const clockAt = (d = T0): Clock => ({ now: new Date(d) });
const later = (c: Clock, ms: number) => (c.now = new Date(c.now.getTime() + ms));

describe('writing the jobs', () => {
  it('job 0 queued, jobs 1–12 waiting for it; writing again changes nothing', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    expect(await ensurePrepJobs(p, 'k1')).toBe(13);
    expect(await ensurePrepJobs(p, 'k1')).toBe(0);
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs.map((j) => j.status)).toEqual(['queued', ...Array(12).fill('waiting_data')]);
  });
});

describe('the claim', () => {
  it('two claimers at once: one wins the job, the other gets nothing', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const [a, b] = await Promise.all([claimNextJob(p, 'k1', 'inv-a', LEASE), claimNextJob(p, 'k1', 'inv-b', LEASE)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect((a ?? b)!).toMatchObject({ dashboard: 'chart', seq: 0, attempts: 1 });
  });

  it('is ONE statement: an UPDATE of a queued row picked with SKIP LOCKED and re-checked, RETURNING plain columns', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../../src/reading/prep/queue.ts'), 'utf8');
    const body = src.slice(src.indexOf('export async function claimNextJob'), src.indexOf('export async function claimChartLease'));
    expect(body.match(/\$queryRaw/g)).toHaveLength(1);
    expect(body).toMatch(/UPDATE "reading_prep_jobs"/);
    expect(body).toMatch(/FOR UPDATE SKIP LOCKED/);
    expect(body).toMatch(/AND j\."status" = 'queued'/);
    expect(body).toMatch(/RETURNING j\."id", j\."kundli_id", j\."dashboard", j\."seq", j\."attempts"/);
    // never a read followed by a write (check-then-write)
    expect(body).not.toMatch(/findFirst|findUnique|\.update\(/);
  });

  it('job 0 done releases jobs 1–12, claimed in order', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const j0 = (await claimNextJob(p, 'k1', 'inv', LEASE))!;
    expect(await claimNextJob(p, 'k1', 'inv', LEASE)).toBeNull();
    expect(await finishJob(p, j0, 'inv', { requirements: [] }, c.now)).toBe(true);
    const order: string[] = [];
    for (let j = await claimNextJob(p, 'k1', 'inv', LEASE); j; j = await claimNextJob(p, 'k1', 'inv', LEASE)) order.push(j.dashboard);
    expect(order).toEqual(['self', 'love', 'work', 'lucky', 'dating', 'marriage', 'friends', 'allies', 'career_start', 'primary_job', 'hobby', 'business']);
  });

  it('only the claimer of a job still running can finish it', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const j0 = (await claimNextJob(p, 'k1', 'inv', LEASE))!;
    expect(await finishJob(p, j0, 'someone-else', { requirements: [] }, c.now)).toBe(false);
    await resetPrepJobs(p, 'k1', c.now); // a digest rebuild in between
    expect(await finishJob(p, j0, 'inv', { requirements: [] }, c.now)).toBe(false);
  });
});

describe('attempts, leases and retries', () => {
  it('three attempts, then failed and settled; the chart job failing skips its dependents', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    for (let i = 1; i <= 3; i++) {
      const j = (await claimNextJob(p, 'k1', 'inv', LEASE))!;
      expect(j.attempts).toBe(i);
      const out = await failJobAttempt(p, j, 'inv', 'boom', 3, c.now);
      expect(out).toBe(i < 3 ? 'queued' : 'failed');
      later(c, 120_000); // past the back-off
    }
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs[0]).toMatchObject({ status: 'failed', error: 'boom' });
    expect(jobs.slice(1).every((j) => j.status === 'skipped' && j.error === CHART_FAILED && j.settled_at)).toBe(true);
    expect(countJobs(jobs, c.now).allSettled).toBe(true);
  });

  it('a lapsed lease is requeued by the sweep (the attempt counted), and failed once out of tries', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    await claimNextJob(p, 'k1', 'dead-invocation', LEASE);
    later(c, LEASE + 1);
    expect(await sweepPrepJobs(p, c.now, { maxAttempts: 3, retryMin: 30 })).toMatchObject({ requeued: 1, failedLapsed: 0 });
    const again = (await claimNextJob(p, 'k1', 'inv-2', LEASE))!;
    expect(again).toMatchObject({ dashboard: 'chart', attempts: 2 });
    later(c, LEASE + 1);
    await sweepPrepJobs(p, c.now, { maxAttempts: 2, retryMin: 30 });
    expect((await readPrepJobs(p, 'k1'))[0]).toMatchObject({ status: 'failed', error: 'lease lapsed' });
  });

  it('a failed job is tried again after 30 minutes, stays settled for the gate, and job 0 done reopens the skipped', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const j = (await claimNextJob(p, 'k1', 'inv', LEASE))!;
    await failJobAttempt(p, j, 'inv', 'boom', 1, c.now);
    later(c, 29 * 60_000);
    expect((await sweepPrepJobs(p, c.now, { maxAttempts: 3, retryMin: 30 })).retried).toBe(0);
    later(c, 2 * 60_000);
    expect((await sweepPrepJobs(p, c.now, { maxAttempts: 3, retryMin: 30 })).retried).toBe(1);
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs[0]).toMatchObject({ status: 'queued', attempts: 0 });
    expect(countJobs(jobs, c.now).allSettled).toBe(true); // the retry does not re-lock an open chart
    const retry = (await claimNextJob(p, 'k1', 'inv', LEASE))!;
    await finishJob(p, retry, 'inv', { requirements: [] }, c.now);
    expect((await readPrepJobs(p, 'k1')).slice(1).every((x) => x.status === 'queued')).toBe(true);
  });

  it('a digest rebuild resets every job and clears settled', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    await ensurePrepJobs(p, 'k1');
    const j = (await claimNextJob(p, 'k1', 'inv', LEASE))!;
    await finishJob(p, j, 'inv', { requirements: [] }, c.now);
    await resetPrepJobs(p, 'k1', c.now);
    const jobs = await readPrepJobs(p, 'k1');
    expect(jobs.map((x) => x.status)).toEqual(['queued', ...Array(12).fill('waiting_data')]);
    expect(jobs.every((x) => x.settled_at === null && x.attempts === 0)).toBe(true);
  });
});

describe('the chart lease', () => {
  it('one preparation per chart, and at most N charts at a time', async () => {
    const c = clockAt();
    const p = fakePrepPrisma(c);
    expect(await claimChartLease(p, 'k1', 'a', 60_000, 2)).toBe(true);
    expect(await claimChartLease(p, 'k1', 'b', 60_000, 2)).toBe(false);
    expect(await claimChartLease(p, 'k1', 'a', 60_000, 2)).toBe(true); // ours: renewed
    expect(await claimChartLease(p, 'k2', 'c', 60_000, 2)).toBe(true);
    expect(await claimChartLease(p, 'k3', 'd', 60_000, 2)).toBe(false);
    later(c, 60_001);
    expect(await claimChartLease(p, 'k1', 'b', 60_000, 2)).toBe(true); // lapsed
  });
});
