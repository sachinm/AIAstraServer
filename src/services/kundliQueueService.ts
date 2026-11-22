import type { Prisma, PrismaClient } from '@prisma/client';
import { KUNDLI_JSON_FIELDS, authToAstroKundliParams, fetchFullKundliBatch } from '../lib/astroKundliClient.js';
import {
  getNodeEnv,
  getAstroKundliEndpointLabel,
  getAstroKundliTransport,
  getKundliQueueBatchSize,
  getKundliQueueMaxFetchesPerUser,
  getKundliQueueRowStaggerMs,
  getKundliSyncLeaseMs,
} from '../config/env.js';
import { readingBuildFactsEnabled } from '../reading/config.js';
import { buildFactsForKundli, scheduleFactsBuild } from '../reading/data/factsBuilder.js';
import { markDigestInputsChanged } from '../reading/digest/status.js';
import { queueDigestBuild } from '../reading/digest/event.js';
import { queueLog, queueLogError } from '../lib/queueLogger.js';
import { chartDataDeps } from '../reading/chartData/tool.js';
import { fetchRegistrationItemsUntil, firstTierReady, loadRegistrationPlan, type RegistrationPlan } from '../reading/chartData/registration.js';
import { safeErrorText } from '../reading/chartData/dbWriter.js';
import { loadRegistrationRowsVerdict } from '../reading/pipeline/status.js';
import { SYNC_RETRYING_PREFIX } from '../reading/pipeline/types.js';
import type { Verdict } from '../reading/pipeline/manifest.js';
import type { ChartDataType } from '../reading/chartData/catalog.js';
import type { ChartItem, EnsureDeps, EnsureOptions } from '../reading/chartData/store.js';

const QUEUE_STATUS_PENDING = 'pending';
const QUEUE_STATUS_IN_PROGRESS = 'in_progress';
const QUEUE_STATUS_COMPLETED = 'completed';

/** DB columns synced via AstroKundli `KUNDLI_JSON_FIELDS` (used after status → in_progress for a fresh snapshot). */
const KUNDLI_JSON_COLUMNS_SELECT = {
  biodata: true,
  d1: true,
  d2: true,
  d4: true,
  d7: true,
  d9: true,
  d10: true,
  charakaraka: true,
  vimsottari_dasa: true,
  narayana_dasa: true,
} as const;

export type KundliStatus = 'pending' | 'building' | 'ready';

/** The web-facing progress word for a kundli queue_status (null = no kundli row yet = pending). */
export function kundliStatusFromQueue(queueStatus: string | null | undefined): KundliStatus {
  if (queueStatus === QUEUE_STATUS_COMPLETED) return 'ready';
  if (queueStatus === QUEUE_STATUS_IN_PROGRESS) return 'building';
  return 'pending';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


/**
 * Report whether the chat gate is open, repairing the flags when every legacy column is already filled. It never pulls
 * chart data: the worker invocation owns the build (docs/reading-engine/38). To restart a stalled build, call
 * resumeChartBuild in kundliSyncWorker.ts.
 */
export async function ensureUserGateReady(
  prisma: PrismaClient,
  userId: string
): Promise<{ kundli_added: boolean; queue_status: string | null }> {
  const user = await prisma.auth.findUnique({
    where: { id: userId },
    select: { id: true, kundli_added: true },
  });
  const latest = await prisma.kundli.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    select: { id: true, queue_status: true, ...KUNDLI_JSON_COLUMNS_SELECT },
  });
  if (!latest) return { kundli_added: Boolean(user?.kundli_added), queue_status: null };
  const allFilled = KUNDLI_JSON_FIELDS.every((f) => isJsonFieldFilled((latest as Record<string, unknown>)[f]));
  if (allFilled || latest.queue_status === QUEUE_STATUS_COMPLETED) {
    if (!user?.kundli_added) {
      await prisma.auth.update({ where: { id: userId }, data: { kundli_added: true } }).catch(() => undefined);
    }
    if (latest.queue_status !== QUEUE_STATUS_COMPLETED) {
      await prisma.kundli.update({ where: { id: latest.id }, data: { queue_status: QUEUE_STATUS_COMPLETED, queue_completed_at: new Date() } }).catch(() => undefined);
    }
    return { kundli_added: true, queue_status: QUEUE_STATUS_COMPLETED };
  }
  return { kundli_added: Boolean(user?.kundli_added), queue_status: latest.queue_status ?? QUEUE_STATUS_PENDING };
}

export async function enqueueKundliSync(prisma: PrismaClient, userId: string): Promise<string | undefined> {
  const latest = await prisma.kundli.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
  });
  if (latest) {
    const allFilled = KUNDLI_JSON_FIELDS.every((f) => isJsonFieldFilled((latest as Record<string, unknown>)[f]));
    if (latest.queue_status === QUEUE_STATUS_COMPLETED || allFilled) {
      if (latest.queue_status !== QUEUE_STATUS_COMPLETED) {
        await prisma.kundli.update({ where: { id: latest.id }, data: { queue_status: QUEUE_STATUS_COMPLETED, queue_completed_at: new Date() } }).catch(() => undefined);
      }
      await prisma.auth.update({ where: { id: userId }, data: { kundli_added: true } }).catch(() => undefined);
      return latest.id;
    }
    const activelyRunning =
      latest.queue_status === QUEUE_STATUS_IN_PROGRESS &&
      latest.queue_started_at &&
      Date.now() - latest.queue_started_at.getTime() <= getKundliSyncLeaseMs();
    if (!activelyRunning) {
      await prisma.kundli.update({
        where: { id: latest.id },
        data: { queue_status: QUEUE_STATUS_PENDING },
      });
    }
    return latest.id;
  }
  const created = await prisma.kundli.create({
    data: {
      user_id: userId,
      queue_status: QUEUE_STATUS_PENDING,
    },
  });
  return (created as { id?: string } | undefined)?.id;
}

type Outcome = 'passed' | 'failed' | 'error';

/**
 * Returns true if the value is considered "filled" for a Kundli JSON column
 * (non-null and, for objects, non-empty and not an engine error payload).
 */
export function isJsonFieldFilled(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    if ('error' in obj) return false;
    return Object.keys(obj).length > 0;
  }
  return true;
}

function logAstroKundliCall(
  userId: string,
  kundliId: string,
  field: string,
  outcome: Outcome,
  durationMs: number,
  errMessage?: string
): void {
  const env = getNodeEnv();
  const payload: Record<string, unknown> = {
    event: 'astrokundli_call',
    user_id: userId,
    kundli_id: kundliId,
    field,
    outcome,
    duration_ms: durationMs,
    timestamp: new Date().toISOString(),
    env,
    transport: getAstroKundliTransport(),
    base_url: getAstroKundliEndpointLabel(),
  };
  if (errMessage) payload.error_message = errMessage;
  queueLog(payload);
}

/** One `astrokundli_call` line per item that went to Radha (items read from a row or legacy column made no call). */
function logRadhaCalls(userId: string, kundliId: string, types: readonly ChartDataType[], items: Record<string, ChartItem>, durationMs: number): void {
  for (const t of types) {
    const item = items[t.id];
    if (!item || (item.status === 'ready' && item.source !== 'radha')) continue;
    if (item.status === 'ready') logAstroKundliCall(userId, kundliId, t.id, 'passed', durationMs);
    else {
      const errMessage = item.error ?? item.status;
      logAstroKundliCall(userId, kundliId, t.id, errMessage.includes('HTTP') ? 'failed' : 'error', durationMs, errMessage);
    }
  }
}

/**
 * Kundlis whose post-gate pull is running in this process. A second login while it runs completes the gate (all rows
 * ready, no Radha call) and leaves the rest to the run already going, so one user never has two pulls in one process.
 * Across Lambda instances the kundli_data row lock keeps any item from being fetched twice.
 */
const restPullInFlight = new Set<string>();

async function pullRest(
  chartDeps: EnsureDeps,
  userId: string,
  kundliId: string,
  plan: RegistrationPlan,
  gateItems: Record<string, ChartItem>,
  opts: EnsureOptions,
  startAll: number,
  gateMs: number,
  deadline: number
): Promise<RestPullResult> {
  if (restPullInFlight.has(kundliId)) {
    queueLog({ event: 'kundli_full_pull_already_running', user_id: userId, kundli_id: kundliId });
    // the run already going owns the rest and the digest queue: this one queues nothing
    return { more: false, fetched: 0, inFlight: true };
  }
  restPullInFlight.add(kundliId);
  let restItems: Record<string, ChartItem> = {};
  let remaining: ChartDataType[] = [];
  let error: string | undefined;
  try {
    ({ items: restItems, remaining } = await fetchRegistrationItemsUntil(chartDeps, kundliId, plan.rest, deadline, opts));
  } catch (err) {
    // doc 14 §3: a thrown pull is NOT "nothing left". The caller records it and the worker re-invokes itself. The raw
    // text of a database error can name the host, so a passing one is logged by its class only.
    error = safeErrorText(err, 500);
    queueLogError({ event: 'kundli_full_pull_failed', user_id: userId, kundli_id: kundliId, error });
  } finally {
    restPullInFlight.delete(kundliId);
  }
  const wallMs = Date.now() - startAll;
  logRadhaCalls(userId, kundliId, plan.rest, restItems, wallMs - gateMs);

  // Per-user summary: how many items, how many went to Radha, and the wall time (about 1 s per Radha call).
  const all = { ...gateItems, ...restItems };
  const count = (pred: (i: ChartItem) => boolean) => plan.requested.filter((t) => all[t.id] && pred(all[t.id]!)).length;
  queueLog({
    event: 'kundli_full_pull',
    user_id: userId,
    kundli_id: kundliId,
    total_items: plan.requested.length,
    gate_items: plan.gate.length,
    rest_items: plan.rest.length,
    fetched_from_radha: count((i) => i.source === 'radha'),
    ready: count((i) => i.status === 'ready'),
    failed: count((i) => i.status === 'failed'),
    unsupported: count((i) => i.status === 'unsupported'),
    missing: plan.requested.length - count((i) => i.status === 'ready' || i.status === 'failed' || i.status === 'unsupported'),
    skipped_unserved: plan.skipped.length,
    not_started_budget: remaining.length,
    gate_ms: gateMs,
    wall_ms: wallMs,
    ...(error ? { error } : {}),
  });
  return { more: remaining.length > 0, fetched: count((i) => i.source === 'radha'), ...(error ? { error } : {}) };
}

/** What the rest of the pull did: types left for a later run (`more`), engine rows stored, and the error that stopped it. */
export interface RestPullResult {
  /** the deadline stopped it with types not started */
  more: boolean;
  /** rows the engine returned in this run */
  fetched: number;
  /** the pull threw: rows after the failure were not asked; never "nothing left" */
  error?: string;
  /** another run in this process owns the rest pull */
  inFlight?: boolean;
}

/**
 * Process Kundli rows (users) per run. Each row’s missing slices are fetched in chunks
 * (see KUNDLI_QUEUE_MAX_FETCHES_PER_USER). Rows are staggered by KUNDLI_QUEUE_ROW_STAGGER_MS
 * (default 2s per index) so multiple pending rows in one tick do not hammer the upstream API.
 * Rows with queue_status 'pending' are eligible. After a row is moved to 'in_progress',
 * any processing failure resets it to 'pending' so the worker can retry.
 */
export async function processKundliSyncQueue(prisma: PrismaClient, deps: KundliQueueDeps = {}): Promise<void> {
  const batchSize = getKundliQueueBatchSize();
  const rows = await prisma.kundli.findMany({
    where: {
      queue_status: QUEUE_STATUS_PENDING,
    },
    orderBy: { created_at: 'desc' },
    take: batchSize,
    include: { user: true },
  });

  queueLog({ event: 'kundli_queue_tick_start', pending_count: rows.length });

  const staggerMs = getKundliQueueRowStaggerMs();
  await Promise.all(
    rows.map((row, index) =>
      (async () => {
        if (staggerMs > 0 && index > 0) {
          await sleep(index * staggerMs);
        }
        await processOneKundliRow(prisma, row, deps);
      })()
    )
  );
}

/** Test seam: chart-data repo and Radha fetcher. Production uses Prisma and the throttled Radha client. */
export interface KundliQueueDeps {
  chart?: EnsureDeps;
  /**
   * The verdict of the chart's registration rows (doc 14 §3): the digest is queued only when it is `complete` or
   * `complete_with_gaps`. Default loadRegistrationRowsVerdict; null (a failed read) never queues.
   */
  rowsVerdict?: (prisma: PrismaClient, kundliId: string) => Promise<Verdict | null>;
}

export type KundliRowWithUser = Prisma.KundliGetPayload<{ include: { user: true } }>;

/** Options for one row run from the background worker (docs/reading-engine/31). The login/signup path passes none. */
export interface RowRunOptions {
  /** No new Radha chunk starts at or after this time (ms epoch). Default: no deadline. */
  deadline?: number;
  /** The worker's lease timestamp: written as queue_started_at so the lease can be released by compare-and-set. */
  leaseAt?: Date;
  gateOnly?: boolean;
  concurrency?: number;
}

export interface RowRunResult {
  /** The gate (everything chat needs) is ready and the row was marked completed */
  gateComplete: boolean;
  /** The deadline stopped the run with items not started: the caller should continue in a new invocation */
  more: boolean;
  /**
   * The engine pull threw (gate or rest; doc 14 §3). Not "nothing left": the worker re-invokes itself with a back-off.
   * Safe text (a database error is named by its class).
   */
  pullError?: string;
}

const FACTS_RETRY_DELAY_MS = 5_000;

/** In a worker run the dossier lands before chat opens. Its failure never blocks chat: the sweep tries again. */
async function buildFactsBeforeChat(prisma: PrismaClient, kundliId: string): Promise<void> {
  try {
    let built = await buildFactsForKundli(prisma, kundliId);
    if (built.status === 'failed' && !built.unsupported) {
      await sleep(FACTS_RETRY_DELAY_MS);
      built = await buildFactsForKundli(prisma, kundliId);
    }
    queueLog({ event: 'chart_build', kundli_id: kundliId, phase: 'facts', status: built.status });
  } catch (err) {
    queueLogError({ event: 'chart_build', kundli_id: kundliId, phase: 'facts', status: 'failed', error: (err as Error).message?.slice(0, 300) });
  }
}

/** Runs one kundli row: gate, dossier, completion, then the rest. Exported for the background worker (kundliSyncWorker.ts). */
export async function processOneKundliRow(prisma: PrismaClient, row: KundliRowWithUser, deps: KundliQueueDeps, run: RowRunOptions = {}): Promise<RowRunResult> {
  const userId = row.user_id;
  const kundliId = row.id;
  const deadline = run.deadline ?? Number.POSITIVE_INFINITY;
  // a resumed or swept worker run of an already completed row does not repeat the completion side effects
  const wasCompleted = run.leaseAt !== undefined && row.queue_status === QUEUE_STATUS_COMPLETED;
  const none: RowRunResult = { gateComplete: false, more: false };

  try {
    await prisma.kundli.update({
      where: { id: kundliId },
      data: {
        queue_status: QUEUE_STATUS_IN_PROGRESS,
        queue_started_at: run.leaseAt ?? new Date(),
        last_sync_error: null,
      },
    });
  } catch (err) {
    queueLogError({
      event: 'kundli_queue_update_failed',
      kundli_id: kundliId,
      user_id: userId,
      error: (err as Error).message,
    });
    return none;
  }

  const auth = row.user;
  try {
    // birth details must parse before we call Radha (ensureChartData builds its own request from the same fields)
    authToAstroKundliParams({
      date_of_birth: auth.date_of_birth,
      place_of_birth: auth.place_of_birth,
      time_of_birth: auth.time_of_birth,
    });
  } catch (err) {
    const msg = (err as Error).message;
    await prisma.kundli.update({
      where: { id: kundliId },
      data: {
        queue_status: QUEUE_STATUS_PENDING,
        queue_completed_at: null,
        last_sync_error: msg,
      },
    });
    logAstroKundliCall(userId, kundliId, 'biodata', 'error', 0, msg);
    return none;
  }

  const freshKundli = await prisma.kundli.findUnique({
    where: { id: kundliId },
    select: KUNDLI_JSON_COLUMNS_SELECT,
  });
  if (!freshKundli) {
    queueLogError({
      event: 'kundli_queue_row_missing_after_in_progress',
      kundli_id: kundliId,
      user_id: userId,
      error: 'Kundli row not found after status update',
    });
    return none;
  }

  try {
    // S-5 / doc 23 §4: the registration set is every served natal and annual type (never `moving`), first tier, then
    // registration, then the rest, through ensureChartData / ensureAnnualCurrent so each item is stored once in
    // kundli_data and shared with the agents. The gate (up to the last item the completion rule needs) runs first; chat
    // opens after it and the rest follows in this same run. Concurrency is the per-user cap (default 1); the Radha
    // one-request-per-second spacing lives in the default fetcher and stays on.
    const chartDeps = deps.chart ?? chartDataDeps(prisma);
    const fetchOpts = { concurrency: run.concurrency ?? getKundliQueueMaxFetchesPerUser() };
    const startAll = Date.now();
    const plan = await loadRegistrationPlan(chartDeps);
    const { items: gateItems, remaining: gateRemaining } = await fetchRegistrationItemsUntil(chartDeps, kundliId, plan.gate, deadline, fetchOpts);
    const gateMs = Date.now() - startAll;
    logRadhaCalls(userId, kundliId, plan.gate, gateItems, gateMs);
    const reg = { ...plan, items: gateItems, firstTierReady: firstTierReady(plan.firstTier, gateItems) };
    if (reg.skipped.length > 0) {
      queueLog({ event: 'kundli_registration_skipped_unserved', kundli_id: kundliId, count: reg.skipped.length, types: reg.skipped.map((t) => t.id) });
    }

    // Legacy columns: the old readers still read the ten kundlis columns, so fill the missing ones from what was just
    // fetched or read (a filled column is never overwritten). The matching kundli_data rows were already stored by
    // ensureChartData with the catalog's calc_version, so this does not write through again (that would stamp the
    // built-in 'legacy' calc_version on a new-shape dasha payload and make it look stale on the next login).
    const legacyType = new Map(reg.requested.filter((t) => t.legacyColumn).map((t) => [t.legacyColumn!, t]));
    const dataUpdate: Record<string, object> = {};
    for (const field of KUNDLI_JSON_FIELDS) {
      if (isJsonFieldFilled((freshKundli as Record<string, unknown>)[field])) continue;
      const t = legacyType.get(field);
      const item = t ? reg.items[t.id] : undefined;
      if (item?.status === 'ready' && isJsonFieldFilled(item.payload)) dataUpdate[field] = item.payload as object;
    }

    // Single-trip batched calculation fallback: if any legacy columns remain unfilled from registration items,
    // fetch all missing legacy fields in one single round trip via fetchFullKundliBatch, eliminating 9 round trips.
    const missingLegacyFields = KUNDLI_JSON_FIELDS.filter(
      (field) => !isJsonFieldFilled((freshKundli as Record<string, unknown>)[field]) && !dataUpdate[field]
    );
    if (missingLegacyFields.length > 0) {
      try {
        const authParams = authToAstroKundliParams({
          date_of_birth: auth.date_of_birth,
          place_of_birth: auth.place_of_birth,
          time_of_birth: auth.time_of_birth,
        });
        const coords = row.lat != null && row.lon != null && row.tz != null
          ? { lat: row.lat, lon: row.lon, tz: row.tz }
          : null;
        const batchCharts = await fetchFullKundliBatch(authParams, coords);
        for (const field of missingLegacyFields) {
          if (isJsonFieldFilled(batchCharts[field])) {
            dataUpdate[field] = batchCharts[field] as object;
          }
        }
      } catch (batchErr) {
        queueLogError({
          event: 'kundli_batch_fetch_failed',
          kundli_id: kundliId,
          user_id: userId,
          error: (batchErr as Error).message,
        });
      }
    }
    if (Object.keys(dataUpdate).length > 0) {
      try {
        await prisma.kundli.update({
          where: { id: kundliId },
          data: dataUpdate,
        });
      } catch (updateErr) {
        const persistMsg = (updateErr as Error).message;
        for (const field of Object.keys(dataUpdate)) {
          logAstroKundliCall(userId, kundliId, field, 'error', Date.now() - startAll, persistMsg);
        }
        await prisma.kundli.update({
          where: { id: kundliId },
          data: {
            queue_status: QUEUE_STATUS_PENDING,
            queue_completed_at: null,
            last_sync_error: `Kundli persist failed: ${persistMsg}`,
          },
        });
        return none;
      }
    }

    const updatedRow = await prisma.kundli.findUnique({
      where: { id: kundliId },
      select: KUNDLI_JSON_COLUMNS_SELECT,
    });
    const allFieldsFilled = Boolean(updatedRow) && KUNDLI_JSON_FIELDS.every(
      (field) => isJsonFieldFilled((updatedRow as Record<string, unknown>)[field])
    );

    // Completed when every legacy column is filled (existing rule) and every served first-tier type is ready.
    if (allFieldsFilled) {
      // Only a worker run (it holds a lease) can wait: on any other path the wait would hold up the user's request.
      const inWorker = run.leaseAt !== undefined;
      if (inWorker && readingBuildFactsEnabled()) await buildFactsBeforeChat(prisma, kundliId);
      await prisma.auth.update({
        where: { id: userId },
        data: { kundli_added: true },
      });
      await prisma.kundli.update({
        where: { id: kundliId },
        data: {
          queue_status: QUEUE_STATUS_COMPLETED,
          queue_completed_at: new Date(),
        },
      });
      // No Gemini cache at chart completion (Sachin, 2026-11-22; docs/gemini-cache/README.md): a cache is made only for
      // the post-registration preparation run, a card reading or a chat answer, never because a chart finished.
      if (!wasCompleted && !inWorker && readingBuildFactsEnabled()) scheduleFactsBuild(prisma, kundliId);

      // Chat is open; pull everything else Radha serves. A failure here is logged, never undoes the completion: rows
      // that did not land stay missing/failed and the next run (worker re-invoke, sweep or login) resumes from them.
      if (run.gateOnly) return { gateComplete: true, more: false };
      const rest = await pullRest(chartDeps, userId, kundliId, plan, gateItems, fetchOpts, startAll, gateMs, deadline);
      // the registration pull stored new engine rows: the digest is behind them (ready -> stale, failed -> pending; a new
      // kundli is pending already), and the digest sweep rebuilds it (docs/reading-engine/53 §4.1 Status)
      if (rest.fetched > 0) await markDigestInputsChanged(prisma, kundliId).catch(() => undefined);
      if (rest.error) {
        // doc 14 §3: the error is recorded and the chart stays `pulling` (the prefix tells the status it is being
        // retried); the worker re-invokes itself with a back-off. No digest from a partial set.
        await prisma.kundli
          .update({ where: { id: kundliId }, data: { last_sync_error: `${SYNC_RETRYING_PREFIX}${rest.error}`.slice(0, 600) } })
          .catch(() => undefined);
        return { gateComplete: true, more: false, pullError: rest.error };
      }
      // start the digest now rather than at the next sweep (docs/reading-engine/53 §4.1), and only when the manifest says
      // every REQUIRED registration row is present (doc 14 §3), not because the pull reported nothing left: a required
      // row that failed waits for its retry (the sweep asks it again 1, 5, 15 minutes on) and the run that lands it
      // queues the digest. queueDigestBuild self-invokes on Lambda and never throws.
      if (!rest.more && !rest.inFlight) {
        const verdict = await (deps.rowsVerdict ?? defaultRowsVerdict)(prisma, kundliId).catch(() => null);
        if (verdict === 'complete' || verdict === 'complete_with_gaps') {
          const d = await prisma.kundli.findUnique({ where: { id: kundliId }, select: { digest_status: true } }).catch(() => null);
          if (d && d.digest_status !== 'ready' && d.digest_status !== 'building') await queueDigestBuild(prisma, kundliId).catch(() => undefined);
        } else {
          queueLog({ event: 'kundli_digest_waiting', kundli_id: kundliId, rows_verdict: verdict ?? 'unknown' });
        }
      }
      return { gateComplete: true, more: rest.more };
    } else {
      queueLog({
        event: 'kundli_partial_sync',
        user_id: userId,
        kundli_id: kundliId,
        legacy_columns_filled: allFieldsFilled,
        first_tier_ready: reg.firstTierReady,
        gate_not_started_budget: gateRemaining.length,
        message: 'Not all data points filled; queue_status reset to pending for retry.',
      });
      await prisma.kundli.update({
        where: { id: kundliId },
        data: {
          queue_status: QUEUE_STATUS_PENDING,
          queue_completed_at: null,
          last_sync_error: 'Partial sync; missing data points will be retried on next run.',
        },
      });
      return { gateComplete: false, more: gateRemaining.length > 0 };
    }
  } catch (err) {
    // doc 14 §3: the worker re-invokes itself for this too (pullError); the stored and logged text is safe
    const msg = safeErrorText(err, 500);
    queueLogError({
      event: 'kundli_queue_row_processing_failed',
      kundli_id: kundliId,
      user_id: userId,
      error: msg,
    });
    try {
      await prisma.kundli.update({
        where: { id: kundliId },
        data: {
          queue_status: QUEUE_STATUS_PENDING,
          queue_completed_at: null,
          last_sync_error: msg,
        },
      });
    } catch (revertErr) {
      queueLogError({
        event: 'kundli_queue_revert_to_pending_failed',
        kundli_id: kundliId,
        user_id: userId,
        error: safeErrorText(revertErr),
      });
    }
    return { ...none, pullError: msg };
  }
}

const defaultRowsVerdict = (prisma: PrismaClient, kundliId: string) => loadRegistrationRowsVerdict(prisma, kundliId);
