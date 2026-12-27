/**
 * The preparation queue (docs/techniques/11 rev 4 §4.3): `reading_prep_jobs` (M57), one row per chart × dashboard ×
 * pass, written when the chart is ready (src/reading/pipeline/status.ts), claimed in ONE statement, leased, tried three
 * times, then `failed` and tried again after 30 minutes. One preparation at a time per chart (`reading_prep_leases`,
 * claimed in one statement too), READING_PREP_CHARTS charts at a time (a soft cap: two invocations starting in the same
 * instant can briefly hold one more).
 *
 * Job states: `waiting_data` (jobs 1–12 until job 0 is done) → `queued` → `running` → `done` | `failed` | `skipped`.
 * A job's `settled_at` is set the first time it is done, skipped or failed and is cleared only when a digest rebuild
 * resets the jobs: a retry of a failed job does not re-lock the gate (§4.8).
 *
 * Nothing here runs while READING_PREP=0. Raw SQL (the two claims) reads and writes plain columns only.
 */
import type { PrismaClient } from '@prisma/client';
import { CHART_JOB, PREP_JOBS, PREP_PASS, type PrepPass } from './order.js';
import type { Requirement } from './requirements.js';

export type PrepJobStatus = 'waiting_data' | 'queued' | 'running' | 'done' | 'failed' | 'skipped';

export interface PrepJobRow {
  id: string;
  kundli_id: string;
  dashboard: string;
  pass: string;
  seq: number;
  priority: number;
  status: PrepJobStatus;
  attempts: number;
  lease_until: Date | null;
  started_at: Date | null;
  finished_at: Date | null;
  settled_at: Date | null;
  calls: number;
  cost_usd: number;
  error: string | null;
  requirements: unknown;
  created_at: Date;
}

/** A job as the claim returns it. */
export interface ClaimedJob {
  id: string;
  kundliId: string;
  dashboard: string;
  seq: number;
  attempts: number;
}

/** The error a dependent job is skipped with when the chart job failed for good; released when it is done. */
export const CHART_FAILED = 'chart job failed';

const SETTLED: ReadonlySet<string> = new Set(['done', 'skipped', 'failed']);

/** PURE. Whether a job counts as settled for the gate: done, skipped, failed, or settled once before (a retry). */
export const isSettled = (j: Pick<PrepJobRow, 'status' | 'settled_at'>): boolean => SETTLED.has(j.status) || j.settled_at != null;

export interface PrepJobCounts {
  total: number;
  settled: number;
  done: number;
  failed: number;
  /** queued and not held back by a lease */
  runnable: number;
  running: number;
  allSettled: boolean;
  /** when the first job was written (the start of `preparing`, for the gate's fallback) */
  startedAt: Date | null;
}

/** PURE. The counts the status row and the gate read. */
export function countJobs(jobs: readonly Pick<PrepJobRow, 'status' | 'settled_at' | 'lease_until' | 'created_at'>[], now: Date): PrepJobCounts {
  const settled = jobs.filter(isSettled).length;
  const started = jobs.reduce<Date | null>((m, j) => (!m || j.created_at < m ? j.created_at : m), null);
  return {
    total: jobs.length,
    settled,
    done: jobs.filter((j) => j.status === 'done').length,
    failed: jobs.filter((j) => j.status === 'failed').length,
    runnable: jobs.filter((j) => j.status === 'queued' && (!j.lease_until || j.lease_until < now)).length,
    running: jobs.filter((j) => j.status === 'running').length,
    allSettled: jobs.length > 0 && settled === jobs.length,
    startedAt: started,
  };
}

type JobDelegate = {
  createMany(q: unknown): Promise<{ count: number }>;
  findMany(q: unknown): Promise<PrepJobRow[]>;
  updateMany(q: unknown): Promise<{ count: number }>;
  findFirst(q: unknown): Promise<PrepJobRow | null>;
};
type LeaseDelegate = { deleteMany(q: unknown): Promise<{ count: number }>; findMany(q: unknown): Promise<Array<{ kundli_id: string; owner: string; lease_until: Date }>> };

function jobs(prisma: PrismaClient): JobDelegate {
  const d = (prisma as unknown as { readingPrepJob?: JobDelegate }).readingPrepJob;
  if (!d) throw new Error('reading_prep_jobs: no store in this client (M57 not generated)');
  return d;
}
function leases(prisma: PrismaClient): LeaseDelegate {
  const d = (prisma as unknown as { readingPrepLease?: LeaseDelegate }).readingPrepLease;
  if (!d) throw new Error('reading_prep_leases: no store in this client (M57 not generated)');
  return d;
}

const JOB_SELECT = {
  id: true,
  kundli_id: true,
  dashboard: true,
  pass: true,
  seq: true,
  priority: true,
  status: true,
  attempts: true,
  lease_until: true,
  started_at: true,
  finished_at: true,
  settled_at: true,
  calls: true,
  cost_usd: true,
  error: true,
  requirements: true,
  created_at: true,
} as const;

/** Every job of a chart's pass, in order. Throws on a failed read (a missing table included). */
export async function readPrepJobs(prisma: PrismaClient, kundliId: string, pass: PrepPass = PREP_PASS): Promise<PrepJobRow[]> {
  return jobs(prisma).findMany({ where: { kundli_id: kundliId, pass }, orderBy: { seq: 'asc' }, select: JOB_SELECT });
}

/**
 * Write the pass's jobs for a chart that is ready (§4.3 "All jobs are written when the chart becomes ready"): job 0
 * `queued`, jobs 1–12 `waiting_data`. Jobs already written are left as they are. Returns how many were written.
 */
export async function ensurePrepJobs(prisma: PrismaClient, kundliId: string, pass: PrepPass = PREP_PASS): Promise<number> {
  const r = await jobs(prisma).createMany({
    data: PREP_JOBS.map((j) => ({ kundli_id: kundliId, dashboard: j.dashboard, pass, seq: j.seq, priority: j.priority, status: j.seq === 0 ? 'queued' : 'waiting_data' })),
    skipDuplicates: true,
  });
  return r.count;
}

/**
 * A digest rebuild (src/reading/digest/build.ts): every job of the chart runs again so its processor re-resolves what it
 * read. A unit with the same inputs is found and kept; a changed one is stored and supersedes the old. Clears
 * `settled_at`: the gate locks until the chart is prepared again (§4.8 "Existing charts").
 */
export async function resetPrepJobs(prisma: PrismaClient, kundliId: string, now: Date, pass: PrepPass = PREP_PASS): Promise<number> {
  const clear = { attempts: 0, lease_until: null, claimed_by: null, error: null, settled_at: null, finished_at: null, updated_at: now };
  const [a, b] = await Promise.all([
    jobs(prisma).updateMany({ where: { kundli_id: kundliId, pass, seq: 0 }, data: { status: 'queued', ...clear } }),
    jobs(prisma).updateMany({ where: { kundli_id: kundliId, pass, seq: { gt: 0 } }, data: { status: 'waiting_data', ...clear } }),
  ]);
  return a.count + b.count;
}

/**
 * Claim the next runnable job of a chart in ONE statement (§4.3, §4.5 fault 8): the lowest priority, then seq, among
 * `queued` jobs whose lease is free; locked with SKIP LOCKED and re-checked in the outer WHERE, so two claimers can never
 * take one job. Counts the attempt at the claim, so a job that kills its invocation still uses up its tries.
 */
export async function claimNextJob(prisma: PrismaClient, kundliId: string, owner: string, leaseMs: number, pass: PrepPass = PREP_PASS): Promise<ClaimedJob | null> {
  const rows = await prisma.$queryRaw<Array<{ id: string; kundli_id: string; dashboard: string; seq: number; attempts: number }>>`
    UPDATE "reading_prep_jobs" AS j
    SET "status" = 'running',
        "attempts" = j."attempts" + 1,
        "lease_until" = now() + (${leaseMs}::double precision * interval '1 millisecond'),
        "claimed_by" = ${owner},
        "started_at" = now(),
        "updated_at" = now()
    WHERE j."id" = (
        SELECT c."id" FROM "reading_prep_jobs" AS c
        WHERE c."kundli_id" = ${kundliId} AND c."pass" = ${pass} AND c."status" = 'queued'
          AND (c."lease_until" IS NULL OR c."lease_until" < now())
        ORDER BY c."priority" ASC, c."seq" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED)
      AND j."status" = 'queued'
    RETURNING j."id", j."kundli_id", j."dashboard", j."seq", j."attempts"`;
  const r = rows[0];
  return r ? { id: r.id, kundliId: r.kundli_id, dashboard: r.dashboard, seq: Number(r.seq), attempts: Number(r.attempts) } : null;
}

/**
 * Claim the chart's preparation lease in ONE statement: free, lapsed or already ours, and fewer than `maxCharts` other
 * charts leased now. True when held.
 */
export async function claimChartLease(prisma: PrismaClient, kundliId: string, owner: string, leaseMs: number, maxCharts: number): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ kundli_id: string }>>`
    INSERT INTO "reading_prep_leases" ("kundli_id", "owner", "lease_until", "updated_at")
    SELECT ${kundliId}, ${owner}, now() + (${leaseMs}::double precision * interval '1 millisecond'), now()
    WHERE (SELECT count(*) FROM "reading_prep_leases" AS l WHERE l."lease_until" > now() AND l."kundli_id" <> ${kundliId}) < ${maxCharts}
    ON CONFLICT ("kundli_id") DO UPDATE
      SET "owner" = EXCLUDED."owner", "lease_until" = EXCLUDED."lease_until", "updated_at" = now()
      WHERE "reading_prep_leases"."lease_until" < now() OR "reading_prep_leases"."owner" = EXCLUDED."owner"
    RETURNING "kundli_id"`;
  return rows.length > 0;
}

export async function releaseChartLease(prisma: PrismaClient, kundliId: string, owner: string): Promise<void> {
  await leases(prisma).deleteMany({ where: { kundli_id: kundliId, owner } });
}

/** Charts whose preparation lease is held now. */
export async function leasedCharts(prisma: PrismaClient, now: Date): Promise<string[]> {
  const rows = await leases(prisma).findMany({ where: { lease_until: { gt: now } }, select: { kundli_id: true, owner: true, lease_until: true } });
  return rows.map((r) => r.kundli_id);
}

export interface FinishInput {
  requirements: readonly Requirement[];
  calls?: number;
  costUsd?: number;
}

/**
 * Mark a claimed job done. Only the claimer of a job still `running` can (a digest reset or a sweep requeue in between
 * wins). When the chart job is done its dependents become runnable, the ones skipped after an earlier failure too.
 */
export async function finishJob(prisma: PrismaClient, job: ClaimedJob, owner: string, out: FinishInput, now: Date): Promise<boolean> {
  const r = await jobs(prisma).updateMany({
    where: { id: job.id, claimed_by: owner, status: 'running' },
    data: {
      status: 'done',
      finished_at: now,
      settled_at: now,
      lease_until: null,
      error: null,
      calls: out.calls ?? 0,
      cost_usd: out.costUsd ?? 0,
      requirements: out.requirements as unknown as object,
      updated_at: now,
    },
  });
  if (r.count && job.dashboard === CHART_JOB) await releaseDependents(prisma, job.kundliId, now);
  return r.count > 0;
}

/** Jobs 1–12 of a chart become runnable (job 0 done). */
export async function releaseDependents(prisma: PrismaClient, kundliId: string, now: Date, pass: PrepPass = PREP_PASS): Promise<number> {
  const r = await jobs(prisma).updateMany({
    where: { kundli_id: kundliId, pass, seq: { gt: 0 }, OR: [{ status: 'waiting_data' }, { status: 'skipped', error: CHART_FAILED }] },
    data: { status: 'queued', error: null, lease_until: null, updated_at: now },
  });
  return r.count;
}

/** A short error for the job row: the message's first line, no stack, at most 200 characters. */
export const jobError = (e: unknown): string => String((e as Error)?.message ?? e).split('\n')[0]!.slice(0, 200);

/**
 * A claimed job's attempt failed. Below `maxAttempts` it is queued again behind a short back-off (30 s per attempt, via
 * its lease); at `maxAttempts` it is `failed` and settled, and when it is the chart job its waiting dependents are
 * skipped and settled (nothing can run without it; §5: a board then builds on open as today).
 */
export async function failJobAttempt(prisma: PrismaClient, job: ClaimedJob, owner: string, error: string, maxAttempts: number, now: Date, requirements: readonly Requirement[] = []): Promise<'queued' | 'failed' | 'lost'> {
  const forGood = job.attempts >= maxAttempts;
  const r = await jobs(prisma).updateMany({
    where: { id: job.id, claimed_by: owner, status: 'running' },
    data: forGood
      ? { status: 'failed', finished_at: now, settled_at: now, lease_until: null, error, requirements: requirements as unknown as object, updated_at: now }
      : { status: 'queued', lease_until: new Date(now.getTime() + 30_000 * job.attempts), error, requirements: requirements as unknown as object, updated_at: now },
  });
  if (!r.count) return 'lost';
  if (forGood && job.dashboard === CHART_JOB) await skipDependents(prisma, job.kundliId, now);
  return forGood ? 'failed' : 'queued';
}

/** The chart job failed for good: its waiting dependents are skipped and settled. */
export async function skipDependents(prisma: PrismaClient, kundliId: string, now: Date, pass: PrepPass = PREP_PASS): Promise<number> {
  const r = await jobs(prisma).updateMany({
    where: { kundli_id: kundliId, pass, seq: { gt: 0 }, status: 'waiting_data' },
    data: { status: 'skipped', error: CHART_FAILED, settled_at: now, updated_at: now },
  });
  return r.count;
}

export interface SweepCounts {
  requeued: number;
  failedLapsed: number;
  retried: number;
  skipped: number;
}

/**
 * The 15-minute sweep's part (§4.3): a running job whose lease lapsed is queued again (its attempt was counted at the
 * claim) or, out of tries, `failed`; a `failed` job older than `retryMin` is tried again from attempt 0 (it stays
 * settled for the gate); the dependents of a chart job that failed for good are skipped.
 */
export async function sweepPrepJobs(prisma: PrismaClient, now: Date, o: { maxAttempts: number; retryMin: number }): Promise<SweepCounts> {
  const d = jobs(prisma);
  const lapsed = { status: 'running', lease_until: { lt: now } };
  const requeued = await d.updateMany({ where: { ...lapsed, attempts: { lt: o.maxAttempts } }, data: { status: 'queued', lease_until: null, claimed_by: null, error: 'lease lapsed', updated_at: now } });
  const failedLapsed = await d.updateMany({
    where: { ...lapsed, attempts: { gte: o.maxAttempts } },
    data: { status: 'failed', lease_until: null, claimed_by: null, finished_at: now, settled_at: now, error: 'lease lapsed', updated_at: now },
  });
  const retried = await d.updateMany({
    where: { status: 'failed', finished_at: { lt: new Date(now.getTime() - o.retryMin * 60_000) } },
    data: { status: 'queued', attempts: 0, lease_until: null, claimed_by: null, updated_at: now },
  });
  // a chart job that failed for good (here or in an invocation that died before skipping): skip what waits on it
  const failedCharts = await d.findMany({ where: { dashboard: CHART_JOB, status: 'failed' }, select: { kundli_id: true, pass: true } as unknown as typeof JOB_SELECT });
  let skipped = 0;
  for (const c of failedCharts) skipped += await skipDependents(prisma, c.kundli_id, now, c.pass as PrepPass);
  return { requeued: requeued.count, failedLapsed: failedLapsed.count, retried: retried.count, skipped };
}

/** Charts with a runnable job and no preparation running, oldest job first, at most `limit`. */
export async function runnableCharts(prisma: PrismaClient, now: Date, limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const rows = await jobs(prisma).findMany({
    where: { status: 'queued', OR: [{ lease_until: null }, { lease_until: { lt: now } }] },
    distinct: ['kundli_id'],
    orderBy: { created_at: 'asc' },
    select: { kundli_id: true } as unknown as typeof JOB_SELECT,
    take: 50,
  });
  const held = new Set(await leasedCharts(prisma, now));
  return rows.map((r) => r.kundli_id).filter((k) => !held.has(k)).slice(0, limit);
}
