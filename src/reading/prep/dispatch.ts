/**
 * The wake-up and the worker of the preparation queue (docs/techniques/11 rev 4 §4.3, §5). Only with READING_PREP=1.
 *
 * - The event: `{ source: 'aiastra', 'detail-type': 'reading-prep', detail: { kundliId, token } }` on the existing
 *   `POST /events`, token-checked like `kundli-sync` (KUNDLI_SYNC_EVENT_TOKEN; unset = every event refused). The server
 *   sends it to itself (an async Lambda invoke) when a chart's status is recomputed at `preparing` with a runnable job,
 *   and the 15-minute `kundli-sync-sweep` sends it for charts with runnable jobs.
 * - One invocation holds the chart's preparation lease (one preparation per chart, READING_PREP_CHARTS charts at a time)
 *   and keeps claiming the chart's next job, READING_PREP_JOBS side by side, until none is left or READING_PREP_BUDGET_MIN
 *   (10) of its 15 minutes are used; then it recomputes the chart's status (the last job settling moves it to `ready`)
 *   and, when it stopped for the budget, sends itself the event again.
 * - Every answer is stored as it lands, so a rerun resumes at the first missing unit. Three attempts per job, then
 *   `failed`, and the queue moves on; the sweep tries a failed job again after 30 minutes.
 * - The chart's model calls go through one limiter (READING_PREP_PARALLEL, src/reading/llm/limiter.ts).
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import {
  getKundliSyncEventToken,
  getReadingPrepAttempts,
  getReadingPrepBudgetMin,
  getReadingPrepCharts,
  getReadingPrepFailedRetryMin,
  getReadingPrepJobs,
  getReadingPrepLeaseMin,
  getReadingPrepParallel,
  isReadingPrepEnabled,
} from '../../config/env.js';
import { queueLog, queueLogError } from '../../lib/queueLogger.js';
import { chartLimiter, releaseChartLimiter } from '../llm/limiter.js';
import { jobSpec } from './order.js';
import { PROCESSORS } from './processors/index.js';
import type { Processor, ProcessorDeps } from './processors/types.js';
import {
  claimChartLease,
  claimNextJob,
  ensurePrepJobs,
  failJobAttempt,
  finishJob,
  jobError,
  leasedCharts,
  readPrepJobs,
  releaseChartLease,
  runnableCharts,
  sweepPrepJobs,
  type ClaimedJob,
  type SweepCounts,
} from './queue.js';
import { RequirementLog, type RequirementState } from './requirements.js';

export const READING_PREP_SOURCE = 'aiastra';
export const READING_PREP_DETAIL_TYPE = 'reading-prep';
const KUNDLI_ID_RE = /^[A-Za-z0-9-]{1,64}$/;
/** the longest one wait for a job in back-off (its retry lease) inside one invocation */
const BACKOFF_WAIT_MAX_MS = 90_000;

export interface ReadingPrepEvent {
  kundliId: string;
}

function tokenOk(given: unknown): boolean {
  const want = getKundliSyncEventToken();
  if (!want || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The event, or null (anything else, a bad id, a wrong or missing token, or the token unset). */
export function parseReadingPrepEvent(body: unknown): ReadingPrepEvent | null {
  const b = body as { source?: unknown; 'detail-type'?: unknown; detail?: { kundliId?: unknown; token?: unknown } } | null;
  if (!b || typeof b !== 'object' || b.source !== READING_PREP_SOURCE || b['detail-type'] !== READING_PREP_DETAIL_TYPE) return null;
  if (!b.detail || typeof b.detail !== 'object') return null;
  const id = b.detail.kundliId;
  if (typeof id !== 'string' || !KUNDLI_ID_RE.test(id) || !tokenOk(b.detail.token)) return null;
  return { kundliId: id };
}

export function readingPrepEventPayload(kundliId: string): Record<string, unknown> {
  return { source: READING_PREP_SOURCE, 'detail-type': READING_PREP_DETAIL_TYPE, detail: { kundliId, token: getKundliSyncEventToken() ?? '' } };
}

let lambdaClient: LambdaClient | null = null;

/** Send this Lambda the event (async). False off Lambda, without the token, or when the call fails; never throws. */
export async function invokeReadingPrepAsync(kundliId: string): Promise<boolean> {
  const fn = process.env.AWS_LAMBDA_FUNCTION_NAME?.trim();
  if (!fn) return false;
  if (!getKundliSyncEventToken()) {
    queueLogError({ event: 'reading_prep_token_missing', kundli_id: kundliId });
    return false;
  }
  try {
    lambdaClient ??= new LambdaClient({});
    const out = await lambdaClient.send(new InvokeCommand({ FunctionName: fn, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify(readingPrepEventPayload(kundliId))) }), {
      abortSignal: AbortSignal.timeout(2_000),
    });
    if (out.StatusCode !== undefined && out.StatusCode !== 202) throw new Error(`unexpected StatusCode ${out.StatusCode}`);
    queueLog({ event: 'reading_prep_invoked', kundli_id: kundliId });
    return true;
  } catch (e) {
    queueLogError({ event: 'reading_prep_invoke_failed', kundli_id: kundliId, error: (e as Error).message?.slice(0, 200) });
    return false;
  }
}

export interface DispatchDeps {
  prisma: PrismaClient;
  now?: () => Date;
  /** READING_PREP (tests set it) */
  enabled?: boolean;
  /** the self-invoke (default invokeReadingPrepAsync) */
  invoke?: (kundliId: string) => Promise<boolean>;
  processors?: Partial<typeof PROCESSORS>;
  processorDeps?: ProcessorDeps;
  /** the chart's status recompute after the run (default recomputePipeline, trigger `prep`) */
  pipeline?: (prisma: PrismaClient, kundliId: string) => Promise<unknown>;
  budgetMs?: number;
  /** waiting for a job in back-off (tests replace it) */
  sleep?: (ms: number) => Promise<void>;
  asOf?: string;
}

/**
 * Start a chart's preparation: the async self-invoke on Lambda; off Lambda, in process and not awaited. On Lambda, a
 * failed invoke is left to the sweep. Never throws.
 */
export async function scheduleReadingPrep(prisma: PrismaClient, kundliId: string, deps: Omit<DispatchDeps, 'prisma'> = {}): Promise<'invoked' | 'in_process' | 'left_to_sweep' | 'off'> {
  if (!(deps.enabled ?? isReadingPrepEnabled())) return 'off';
  if (await (deps.invoke ?? invokeReadingPrepAsync)(kundliId)) return 'invoked';
  if (process.env.AWS_LAMBDA_FUNCTION_NAME?.trim()) return 'left_to_sweep';
  void runPreparation({ prisma, ...deps }, kundliId).catch(() => undefined);
  return 'in_process';
}

export interface JobOutcome {
  dashboard: string;
  status: 'done' | 'queued' | 'failed' | 'lost';
  requirements: Record<RequirementState, number>;
  ms: number;
}

export interface PreparationResult {
  status: 'off' | 'busy' | 'no_kundli' | 'ran';
  jobs: JobOutcome[];
  stoppedForBudget: boolean;
  reinvoked: boolean;
}

const defaultPipeline = async (prisma: PrismaClient, kundliId: string) => {
  const { recomputePipeline } = await import('../pipeline/status.js');
  return recomputePipeline(prisma, kundliId, { trigger: 'prep' });
};
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Run one claimed job through its processor and settle it. Never throws. */
async function runJob(deps: DispatchDeps, owner: string, job: ClaimedJob, base: { userId: string; asOf: string }, maxAttempts: number): Promise<JobOutcome> {
  const now = deps.now ?? (() => new Date());
  const t0 = Date.now();
  const log = new RequirementLog();
  const spec = jobSpec(job.dashboard);
  const processor: Processor | undefined = spec ? (deps.processors?.[spec.kind] ?? PROCESSORS[spec.kind]) : undefined;
  let status: JobOutcome['status'];
  try {
    if (!spec || !processor) throw new Error(`no processor for dashboard ${job.dashboard}`);
    const r = await processor({
      prisma: deps.prisma,
      kundliId: job.kundliId,
      userId: base.userId,
      asOf: base.asOf,
      job: { id: job.id, dashboard: job.dashboard, seq: job.seq },
      spec,
      log,
      limiter: chartLimiter(job.kundliId, getReadingPrepParallel()),
      deps: deps.processorDeps ?? {},
    });
    status = (await finishJob(deps.prisma, job, owner, { requirements: log.list(), calls: r.calls, costUsd: r.costUsd }, now())) ? 'done' : 'lost';
  } catch (e) {
    status = await failJobAttempt(deps.prisma, job, owner, jobError(e), maxAttempts, now(), log.list()).catch(() => 'lost' as const);
  }
  const out: JobOutcome = { dashboard: job.dashboard, status, requirements: log.counts(), ms: Date.now() - t0 };
  queueLog({ event: 'reading_prep_job', kundli_id: job.kundliId, dashboard: job.dashboard, attempt: job.attempts, status, ...out.requirements, ms: out.ms });
  return out;
}

/** How long to wait for the chart's next job in back-off, or 0 when none is due before the deadline. */
async function backoffWait(deps: DispatchDeps, kundliId: string, deadline: number): Promise<number> {
  const now = (deps.now ?? (() => new Date()))().getTime();
  const next = (await readPrepJobs(deps.prisma, kundliId))
    .filter((j) => j.status === 'queued' && j.lease_until && j.lease_until.getTime() > now)
    .reduce((m, j) => Math.min(m, j.lease_until!.getTime()), Infinity);
  if (!Number.isFinite(next) || next >= deadline) return 0;
  return Math.min(BACKOFF_WAIT_MAX_MS, Math.max(0, next - now) + 50);
}

/**
 * One invocation's preparation of one chart: the lease, then the jobs in order, READING_PREP_JOBS side by side, until
 * none is left or the budget is used. Never throws.
 */
export async function runPreparation(deps: DispatchDeps, kundliId: string): Promise<PreparationResult> {
  const result: PreparationResult = { status: 'ran', jobs: [], stoppedForBudget: false, reinvoked: false };
  if (!(deps.enabled ?? isReadingPrepEnabled())) return { ...result, status: 'off' };
  const now = deps.now ?? (() => new Date());
  const start = now().getTime();
  const budgetMs = deps.budgetMs ?? getReadingPrepBudgetMin() * 60_000;
  const deadline = start + budgetMs;
  const leaseMs = getReadingPrepLeaseMin() * 60_000;
  const maxAttempts = getReadingPrepAttempts();
  const owner = randomUUID();
  try {
    if (!(await claimChartLease(deps.prisma, kundliId, owner, budgetMs + leaseMs, getReadingPrepCharts()))) return { ...result, status: 'busy' };
  } catch (e) {
    queueLogError({ event: 'reading_prep_lease_failed', kundli_id: kundliId, error: jobError(e) });
    return { ...result, status: 'busy' };
  }
  try {
    const kundli = await deps.prisma.kundli.findUnique({ where: { id: kundliId }, select: { user_id: true } });
    if (!kundli) return { ...result, status: 'no_kundli' };
    const base = { userId: kundli.user_id, asOf: deps.asOf ?? now().toISOString().slice(0, 10) };
    const maxJobs = getReadingPrepJobs();
    const inFlight = new Set<Promise<void>>();
    for (;;) {
      if (now().getTime() >= deadline) {
        result.stoppedForBudget = true;
        break;
      }
      if (inFlight.size >= maxJobs) {
        await Promise.race(inFlight);
        continue;
      }
      const job = await claimNextJob(deps.prisma, kundliId, owner, leaseMs);
      if (job) {
        const p: Promise<void> = runJob(deps, owner, job, base, maxAttempts).then((o) => {
          result.jobs.push(o);
          inFlight.delete(p);
        });
        inFlight.add(p);
        continue;
      }
      if (inFlight.size) {
        // the next jobs wait on one that is running (jobs 1–12 on job 0): wait for it, then claim again
        await Promise.race(inFlight);
        continue;
      }
      const wait = await backoffWait(deps, kundliId, deadline);
      if (!wait) break;
      await (deps.sleep ?? realSleep)(wait);
    }
    await Promise.allSettled([...inFlight]);
  } catch (e) {
    queueLogError({ event: 'reading_prep_failed', kundli_id: kundliId, error: jobError(e) });
  } finally {
    await releaseChartLease(deps.prisma, kundliId, owner).catch(() => undefined);
    releaseChartLimiter(kundliId);
  }
  // the last job settling moves the chart to `ready`; no sync, digest or clock run follows to do it
  await (deps.pipeline ?? defaultPipeline)(deps.prisma, kundliId).catch(() => undefined);
  if (result.stoppedForBudget) result.reinvoked = await (deps.invoke ?? invokeReadingPrepAsync)(kundliId).catch(() => false);
  queueLog({ event: 'reading_prep_run', kundli_id: kundliId, jobs: result.jobs.length, stopped_for_budget: result.stoppedForBudget, reinvoked: result.reinvoked, ms: now().getTime() - start });
  return result;
}

export interface PrepSweepResult {
  status: 'off' | 'ran' | 'failed';
  counts?: SweepCounts;
  recomputed: number;
  started: string[];
}

/**
 * The queue's part of the 15-minute sweep: lapsed leases requeued, failed jobs retried after 30 minutes, charts at
 * `preparing` recomputed (their jobs written if missing; a chart whose jobs all settled moves to `ready`), and the event
 * sent for charts with runnable jobs, up to READING_PREP_CHARTS at a time. Never throws.
 */
export async function runPrepSweep(deps: DispatchDeps & { batch?: number }): Promise<PrepSweepResult> {
  if (!(deps.enabled ?? isReadingPrepEnabled())) return { status: 'off', recomputed: 0, started: [] };
  const now = (deps.now ?? (() => new Date()))();
  try {
    const counts = await sweepPrepJobs(deps.prisma, now, { maxAttempts: getReadingPrepAttempts(), retryMin: getReadingPrepFailedRetryMin() });
    const preparing = await (deps.prisma as unknown as { kundliPipeline: { findMany(q: unknown): Promise<Array<{ kundli_id: string }>> } }).kundliPipeline.findMany({
      where: { stage: 'preparing' },
      select: { kundli_id: true },
      orderBy: { updated_at: 'asc' },
      take: deps.batch ?? 20,
    });
    let recomputed = 0;
    for (const p of preparing) {
      await ensurePrepJobs(deps.prisma, p.kundli_id).catch(() => 0);
      await (deps.pipeline ?? defaultPipeline)(deps.prisma, p.kundli_id).catch(() => undefined);
      recomputed += 1;
    }
    const free = Math.max(0, getReadingPrepCharts() - (await leasedCharts(deps.prisma, now)).length);
    const ids = await runnableCharts(deps.prisma, now, free);
    const started: string[] = [];
    for (const id of ids) {
      const how = await scheduleReadingPrep(deps.prisma, id, deps);
      if (how === 'invoked' || how === 'in_process') started.push(id);
    }
    queueLog({ event: 'reading_prep_sweep', ...counts, recomputed, started: started.length });
    return { status: 'ran', counts, recomputed, started };
  } catch (e) {
    queueLogError({ event: 'reading_prep_sweep_failed', error: jobError(e) });
    return { status: 'failed', recomputed: 0, started: [] };
  }
}

/** POST /events entry: runs the chart's preparation to the end of its budget (the invocation lives until it answers). */
export async function handleReadingPrepEvent(event: ReadingPrepEvent, deps: DispatchDeps): Promise<PreparationResult> {
  return runPreparation(deps, event.kundliId);
}
