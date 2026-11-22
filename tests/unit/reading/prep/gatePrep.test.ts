/**
 * The gate with READING_PREP=1 (docs/techniques/11 rev 4 §4.8, phase 2): locked until every job is done, skipped or
 * failed for good; progress is the jobs; after 15 minutes of preparing it falls back to per dashboard (that dashboard's
 * job and the chart job done). And the status row's stage follows the jobs. Fakes only.
 */
import { describe, expect, it } from 'vitest';
import { prepGateRule, readingGate, type GateFacts, type GateJob } from '../../../../src/reading/prep/gate.js';
import { PREP_JOBS } from '../../../../src/reading/prep/order.js';
import { countJobs } from '../../../../src/reading/prep/queue.js';
import { stageOf, type PipelineContext } from '../../../../src/reading/pipeline/status.js';

const NOW = new Date('2026-11-22T12:00:00Z');
const facts = (o: Partial<GateFacts> = {}): GateFacts => ({ chartStatus: 'ready', digestStatus: 'ready', runningBuild: false, anyRows: true, digestBuiltAt: new Date(NOW.getTime() - 60_000), ...o });
const minsAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

function jobs(status: (dashboard: string) => GateJob['status'], startedMinsAgo = 2, settled: string[] = []): GateJob[] {
  return PREP_JOBS.map((j) => ({ dashboard: j.dashboard, status: status(j.dashboard), settled_at: settled.includes(j.dashboard) ? minsAgo(1) : null, created_at: minsAgo(startedMinsAgo), lease_until: null }));
}
const rule = (f: GateFacts, js: GateJob[], dashboard?: string) => prepGateRule(f, { jobs: js, now: NOW, fallbackMin: 15, ...(dashboard ? { dashboard } : {}) });

describe('prepGateRule', () => {
  it('while the chart is not ready: the first-version rule', () => {
    expect(rule(facts({ digestStatus: 'building' }), [])).toMatchObject({ lock: { locked: true, reason: 'chart' } });
    expect(rule(facts({ chartStatus: 'failed' }), jobs(() => 'running'))).toMatchObject({ lock: { locked: false } });
  });

  it('locked until every job is settled; the progress is the jobs', () => {
    const r = rule(facts(), jobs((d) => (d === 'chart' || d === 'self' ? 'done' : 'queued')));
    expect(r).toMatchObject({ stage: 'preparing', done: 2, total: 13, lock: { locked: true, reason: 'preparing' } });
  });

  it('open when every job is done, skipped or failed for good', () => {
    const r = rule(facts(), jobs((d) => (d === 'love' ? 'failed' : d === 'work' ? 'skipped' : 'done')));
    expect(r).toMatchObject({ stage: 'ready', done: 13, total: 13, lock: { locked: false, reason: null } });
  });

  it('a failed job being tried again stays settled: an open chart is not locked again', () => {
    const r = rule(facts(), jobs((d) => (d === 'love' ? 'queued' : 'done'), 40, ['love']));
    expect(r.lock.locked).toBe(false);
  });

  it('a running build still locks a prepared chart (the first-version rule)', () => {
    expect(rule(facts({ runningBuild: true }), jobs(() => 'done')).lock).toEqual({ locked: true, reason: 'building' });
  });

  it('after 15 minutes: per dashboard, when the chart job and that dashboard\'s own job are done', () => {
    const js = jobs((d) => (d === 'chart' || d === 'love' ? 'done' : 'running'), 16);
    expect(rule(facts(), js, 'love').lock.locked).toBe(false);
    expect(rule(facts(), js, 'work').lock.locked).toBe(true);
    expect(rule(facts(), js).lock.locked).toBe(true); // a door that names no dashboard
    expect(rule(facts(), jobs((d) => (d === 'chart' || d === 'love' ? 'done' : 'running'), 10), 'love').lock.locked).toBe(true); // before 15
  });

  it('jobs not written yet: locked for at most 15 minutes after the digest was built', () => {
    expect(rule(facts(), []).lock).toEqual({ locked: true, reason: 'preparing' });
    expect(rule(facts({ digestBuiltAt: minsAgo(16) }), []).lock).toEqual({ locked: false, reason: null });
  });
});

describe('readingGate with READING_PREP=1', () => {
  const prisma = {
    kundli: { findUnique: async () => ({ user_id: 'u1', digest_status: 'ready', digest_built_at: minsAgo(3), queue_started_at: null, last_sync_error: null }) },
    auth: { findUnique: async () => ({ profile_complete: true, kundli_added: true }) },
    kundliData: { count: async () => 900 },
    areaBuild: { findMany: async () => [] },
    kundliPipeline: { findUnique: async () => null },
  } as never;

  it('reads the jobs and locks with the jobs as progress', async () => {
    const v = await readingGate(prisma, 'k1', { now: () => NOW, prep: true, fallbackMin: 15, readJobs: async () => jobs((d) => (d === 'chart' ? 'done' : 'queued')) });
    expect(v).toMatchObject({ stage: 'preparing', done: 1, total: 13, locked: true, reason: 'preparing', line: 'Reading your chart' });
  });

  it('jobs that cannot be read (M57 not applied) leave the first-version rule: open', async () => {
    const v = await readingGate(prisma, 'k1', { now: () => NOW, prep: true, readJobs: async () => Promise.reject(new Error('relation "reading_prep_jobs" does not exist')) });
    expect(v.locked).toBe(false);
  });

  it('READING_PREP=0: the jobs are not read', async () => {
    let read = false;
    await readingGate(prisma, 'k1', { now: () => NOW, prep: false, readJobs: async () => ((read = true), []) });
    expect(read).toBe(false);
  });
});

describe('the status row follows the jobs', () => {
  const base: PipelineContext = { digestStatus: 'ready', leaseHeld: false, anyRows: true, syncFailed: false };
  it('READING_PREP=0: ready; =1: preparing until every job is settled, then ready', () => {
    expect(stageOf([], base)).toBe('ready');
    expect(stageOf([], { ...base, prep: true })).toBe('preparing');
    const open = jobs(() => 'queued');
    expect(stageOf([], { ...base, prep: true, prepJobs: countJobs(open, NOW) })).toBe('preparing');
    expect(stageOf([], { ...base, prep: true, prepJobs: countJobs(jobs(() => 'done'), NOW) })).toBe('ready');
  });
});
