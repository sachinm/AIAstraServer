/**
 * The reading gate, first version (docs/techniques/11 rev 4 §4.8): nothing starts a reading while the chart is being
 * prepared. Every function that queues a reading build asks `readingGate` first (and every door that marks cards,
 * reserves a question or charges a clock asks it before doing so), so a refused call queues nothing and changes nothing.
 *
 * With READING_PREP off (what ships first) there is no preparation queue, and the gate is LOCKED when
 *   - the chart is not ready: its build status is `pending` or `building`, or the digest is not `ready`
 *     (reason `chart`), or
 *   - a reading build is already running for this chart on any board: a `<board>.reading` marker `building` and at most
 *     10 minutes old; an older marker is a dead build and does not lock (reason `building`).
 * It is NEVER locked when the chart's build status is `failed`: that chart shows its own Retry, as today.
 *
 * Read-only and cheap: the chart row, the account row, one count and one marker query; the stored status row (M56) only
 * supplies the stage, the progress and the line. A failed read never locks (the gate is a new restriction; when it
 * cannot tell, today's behaviour stands) and is logged. No engine name and no raw error is ever in the view.
 *
 * With READING_PREP=1 (phase 2, §4.8) the gate also reads the chart's preparation jobs (M57): once the chart is ready it
 * is LOCKED (reason `preparing`) until every job is settled (done, skipped, or failed for good; a failed job being tried
 * again stays settled), and the view's progress is the jobs. After READING_GATE_FALLBACK_MIN (15) minutes of
 * `preparing` it falls back to per dashboard: a door that names its dashboard opens when the chart job is done and that
 * dashboard's own job is settled. A chart whose jobs are not written yet is locked for at most the same 15 minutes after
 * its digest was built. Jobs that cannot be read (M57 not applied) leave the first-version rule in place.
 */
import type { PrismaClient } from '@prisma/client';
import { getKundliSyncLeaseMs, getReadingGateFallbackMin, isReadingPrepEnabled } from '../../config/env.js';
import { queueLogError } from '../../lib/queueLogger.js';
import { chartStatusFrom, type ChartBuildStatus } from '../../services/chartStatusService.js';
import { readPipelineRow, pipelineView, type PipelineRow } from '../pipeline/status.js';
import { withInactive, type PipelineStage, type PipelineView } from '../pipeline/types.js';
import { readRunningBuild } from '../self/buildEvent.js';
import { countJobs, isSettled, readPrepJobs, type PrepJobRow } from './queue.js';

export type GateJob = Pick<PrepJobRow, 'dashboard' | 'status' | 'settled_at' | 'created_at' | 'lease_until'>;

export interface GateDeps {
  now?: () => Date;
  /** the stored status row (default readPipelineRow) */
  readRow?: (prisma: PrismaClient, kundliId: string) => Promise<PipelineRow | null>;
  /** a reading build running now on any board (default readRunningBuild) */
  runningBuild?: (prisma: PrismaClient, kundliId: string, now: Date) => Promise<{ board: string; startedAt: string } | null>;
  /** the dashboard the door opens (the per-dashboard fallback, READING_PREP=1) */
  dashboard?: string;
  /** READING_PREP (default isReadingPrepEnabled) */
  prep?: boolean;
  /** the chart's preparation jobs (default readPrepJobs) */
  readJobs?: (prisma: PrismaClient, kundliId: string) => Promise<GateJob[]>;
  /** READING_GATE_FALLBACK_MIN (default from env) */
  fallbackMin?: number;
}

/** The gate as a function the queue doors take (tests replace it). A door may name its dashboard. */
export type ReadingGateFn = (prisma: PrismaClient, kundliId: string, opts?: { dashboard?: string }) => Promise<PipelineView>;

export interface GateFacts {
  chartStatus: ChartBuildStatus;
  digestStatus: string | null;
  runningBuild: boolean;
  anyRows: boolean;
  /** when the digest was last built (READING_PREP=1: a chart with no jobs yet is locked this long after it) */
  digestBuiltAt?: Date | null;
  /** the account is inactive (`auth.is_active = false`): every sweep skips it, so an unfinished chart shows `inactive` */
  inactive?: boolean;
}

/** PURE. The first-version rule: whether a reading may start, and why not. */
export function gateRule(f: GateFacts): { locked: boolean; reason: PipelineView['reason'] } {
  if (f.chartStatus === 'failed') return { locked: false, reason: null };
  if (f.chartStatus === 'pending' || f.chartStatus === 'building') return { locked: true, reason: 'chart' };
  // `stale` means a full digest exists and newer engine rows arrived: the chart is readable, so it does not lock
  // (dev session, 2026-11-22: otherwise every engine release would lock every existing chart for minutes)
  if (!digestUsable(f.digestStatus)) return { locked: true, reason: 'chart' };
  if (f.runningBuild) return { locked: true, reason: 'building' };
  return { locked: false, reason: null };
}

/** The stage when no status row is stored (M56 not applied, or no run since it was): from the chart status and the digest. */
export function fallbackStage(f: GateFacts): PipelineStage {
  return withInactive(activeFallbackStage(f), f.inactive);
}

function activeFallbackStage(f: GateFacts): PipelineStage {
  if (f.chartStatus === 'failed') return 'blocked';
  if (f.chartStatus === 'pending') return f.anyRows ? 'pulling' : 'registered';
  if (f.chartStatus === 'building') return 'pulling';
  if (f.digestStatus === 'building') return 'chart_ready';
  if (!digestUsable(f.digestStatus)) return 'checking';
  return 'ready';
}

function digestUsable(status: string | null): boolean {
  return status === 'ready' || status === 'stale';
}

/** PURE. The view: the stored row's stage and progress when there is one and it agrees with the lock, else the fallback. */
export function gateView(f: GateFacts, row: PipelineRow | null): PipelineView {
  const lock = gateRule(f);
  // a row from before the chart changed (a rebuild, a new pull) may still say ready: the live facts win
  const useRow = row && !(lock.locked && lock.reason === 'chart' && row.stage === 'ready');
  // a row stored before the account was made inactive may still say `pulling`: the live account wins
  return useRow ? pipelineView(withInactive(row.stage, f.inactive), row.done, row.total, lock) : pipelineView(fallbackStage(f), row?.done ?? 0, row?.total ?? 0, lock);
}

const OPEN: PipelineView = pipelineView('ready', 0, 0, { locked: false, reason: null });

export interface PrepGateInput {
  jobs: readonly GateJob[];
  now: Date;
  fallbackMin: number;
  dashboard?: string;
}

/**
 * PURE. The READING_PREP=1 rule (§4.8 with the job list): the first-version rule while the chart is not ready, then
 * locked until every job is settled, with the per-dashboard fallback after `fallbackMin` minutes of `preparing`.
 */
export function prepGateRule(f: GateFacts, p: PrepGateInput): { stage: PipelineStage; done: number; total: number; lock: { locked: boolean; reason: PipelineView['reason'] } } {
  const base = gateRule(f);
  if (f.chartStatus === 'failed' || (base.locked && base.reason === 'chart')) return { stage: fallbackStage(f), done: 0, total: 0, lock: base };
  const fallbackMs = p.fallbackMin * 60_000;
  const preparing = { locked: true, reason: 'preparing' as const };
  if (!p.jobs.length) {
    // ready, jobs not written yet (the recompute that writes them is moments away): locked for at most the fallback
    const since = f.digestBuiltAt?.getTime();
    const waiting = since != null && p.now.getTime() - since < fallbackMs;
    return { stage: waiting ? 'preparing' : 'ready', done: 0, total: 0, lock: waiting ? preparing : base };
  }
  const c = countJobs(p.jobs, p.now);
  if (c.allSettled) return { stage: 'ready', done: c.settled, total: c.total, lock: base };
  const lapsed = c.startedAt != null && p.now.getTime() - c.startedAt.getTime() >= fallbackMs;
  if (lapsed && p.dashboard) {
    const chart = p.jobs.find((j) => j.dashboard === 'chart');
    const own = p.jobs.find((j) => j.dashboard === p.dashboard);
    if (chart?.status === 'done' && own && isSettled(own)) return { stage: 'preparing', done: c.settled, total: c.total, lock: base };
  }
  return { stage: 'preparing', done: c.settled, total: c.total, lock: preparing };
}

/** The facts the rule reads, and the stored status row. Null when the chart does not exist. Throws on a failed read. */
export async function readGateFacts(prisma: PrismaClient, kundliId: string, now: Date, deps: GateDeps = {}): Promise<{ facts: GateFacts; row: PipelineRow | null } | null> {
  const kundli = await prisma.kundli.findUnique({ where: { id: kundliId }, select: { user_id: true, digest_status: true, digest_built_at: true, queue_started_at: true, last_sync_error: true } });
  if (!kundli) return null;
  const [auth, rowCount, running, row] = await Promise.all([
    prisma.auth.findUnique({ where: { id: kundli.user_id }, select: { profile_complete: true, kundli_added: true, is_active: true } }),
    prisma.kundliData.count({ where: { kundli_id: kundliId } }),
    (deps.runningBuild ?? readRunningBuild)(prisma, kundliId, now),
    (deps.readRow ?? readPipelineRow)(prisma, kundliId),
  ]);
  const leaseAt = kundli.queue_started_at?.getTime();
  // the same rule GET chart status uses (chartStatusFrom); the counts only tell "nothing pulled yet" from "pulling"
  const chart = chartStatusFrom({
    profileComplete: auth?.profile_complete !== false,
    hasKundli: true,
    kundliAdded: Boolean(auth?.kundli_added),
    factsStatus: 'pending',
    leaseHeld: leaseAt != null && now.getTime() - leaseAt <= getKundliSyncLeaseMs(),
    hasSyncError: Boolean(kundli.last_sync_error),
    gateDone: rowCount > 0 ? 1 : 0,
    gateTotal: 1,
    restDone: 0,
    restTotal: 0,
    readingEngine: true,
  });
  return { facts: { chartStatus: chart.status, digestStatus: kundli.digest_status, runningBuild: Boolean(running), anyRows: rowCount > 0, digestBuiltAt: kundli.digest_built_at ?? null, inactive: auth?.is_active === false }, row };
}

/** Whether a reading may start for this chart now, as the view served to the person. Never throws. */
export async function readingGate(prisma: PrismaClient, kundliId: string, deps: GateDeps = {}): Promise<PipelineView> {
  const now = (deps.now ?? (() => new Date()))();
  try {
    const read = await readGateFacts(prisma, kundliId, now, deps);
    if (!read) return pipelineView('registered', 0, 0, { locked: false, reason: null });
    if (deps.prep ?? isReadingPrepEnabled()) {
      const jobs = await (deps.readJobs ?? readPrepJobs)(prisma, kundliId).catch((e: Error) => {
        queueLogError({ event: 'reading_gate_jobs_unreadable', kundli_id: kundliId, error: e.message?.slice(0, 200) });
        return null;
      });
      if (jobs) {
        const r = prepGateRule(read.facts, { jobs, now, fallbackMin: deps.fallbackMin ?? getReadingGateFallbackMin(), ...(deps.dashboard ? { dashboard: deps.dashboard } : {}) });
        return pipelineView(withInactive(r.stage, read.facts.inactive), r.done, r.total, r.lock);
      }
    }
    return gateView(read.facts, read.row);
  } catch (e) {
    queueLogError({ event: 'reading_gate_read_failed', kundli_id: kundliId, error: (e as Error).message?.slice(0, 200) });
    return OPEN;
  }
}

/** The gate for the person's latest chart (GraphQL chart status). Null without a chart. Never throws. */
export async function readingGateForUser(prisma: PrismaClient, userId: string, deps: GateDeps = {}): Promise<PipelineView | null> {
  try {
    const k = await prisma.kundli.findFirst({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, select: { id: true } });
    return k ? await readingGate(prisma, k.id, deps) : null;
  } catch (e) {
    queueLogError({ event: 'reading_gate_read_failed', user_id: userId, error: (e as Error).message?.slice(0, 200) });
    return null;
  }
}
