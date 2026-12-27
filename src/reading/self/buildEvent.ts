/**
 * The reading build as a background event (docs/reading-engine/64 §4). A page open never waits on a model: the route
 * reads the store (`oracleMode: 'cached_only'`) and, when the Oracle has nothing stored for today, queues one build:
 *
 *   { source: 'self-reading-build', userId, board, token }   handled by POST /events like kundli-digest
 *
 * On Lambda the function invokes itself asynchronously (its own invocation, up to the function's timeout, never a frozen
 * container); off Lambda the build runs detached in process. One build at a time per kundli and board: the marker is an
 * `area_builds` row (area `<board>.reading`, today) whose status is `building` while it runs, `ready` or `failed` after.
 * A build still `building` after BUILD_STUCK_MS is taken as dead and run again; a build that `failed` within
 * FAILED_COOLDOWN_MS is not run again, so a Gemini outage costs one attempt per half hour, not one per poll.
 * The token (KUNDLI_DIGEST_EVENT_TOKEN, the Lambda's self-invoke secret) is mandatory: without it every event is refused.
 */
import { timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { getCardsReadMin, getKundliDigestEventToken, isCardsReadEnabled } from '../../config/env.js';
import { readCardsState } from '../cards/state.js';
import { readLayout } from './v3/layout.js';
import { queueLog, queueLogError } from '../../lib/queueLogger.js';
import { questionGate, type QuestionGate } from '../../billing/questionGate.js';
import { settleLensRefreshes, type LensSettleGate } from '../boards/lensRefreshSettle.js';
import { getBoardReading, type SelfDeps, type SelfReadingResult } from './service.js';
import { selfV2OwnsBoard } from './synthesisValidity.js';
import type { ReadingBoardId } from './types.js';

export const SELF_READING_BUILD_SOURCE = 'self-reading-build';
/** A build still `building` after this long is taken as dead and run again */
export const BUILD_STUCK_MS = 10 * 60_000;
/** A build that failed this recently is served without its Oracle lines instead of being run again */
export const FAILED_COOLDOWN_MS = 30 * 60_000;
const BOARDS: readonly ReadingBoardId[] = ['self', 'love', 'work'];
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export interface SelfReadingBuildEvent {
  userId: string;
  board: ReadingBoardId;
  /** a fresh reading the person asked for (docs/billing/03): the day its question was held on, settled by this build */
  refreshDay?: string;
  /** the clock the build was queued for (doc 66 §4.4): the marker carries it so a clock switch is not blocked */
  clock?: string;
}

/** A fresh reading the person asked for, and the UTC day its question was held on; the clock the build is queued for. */
export interface BuildOptions {
  refreshDay?: string;
  /**
   * The reading clock the build is queued for (the kundli's resolved primary clock). The marker stores it: a build
   * running on another clock does not block this one (a clock switch during a build, doc 66 §4.4), and a build whose
   * clock was superseded leaves the newer marker alone when it lands.
   */
  clock?: string;
  /**
   * Set by runSelfReadingBuild when the v2 build owns the You board (SELF_V2_BUILD=1): the v1 build makes its code
   * panels only (`oracleMode: 'cached_only'`, never `refresh`), so no v1 model call runs. Not carried in the event.
   */
  codeOnly?: boolean;
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_RE = /^[a-z0-9_]{1,40}$/;

function tokenOk(given: unknown): boolean {
  const want = getKundliDigestEventToken();
  if (!want || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The build event, or null (anything else, a wrong or missing token, or the token unset). */
export function parseSelfReadingBuildEvent(body: unknown): SelfReadingBuildEvent | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { source?: unknown; userId?: unknown; board?: unknown; token?: unknown; refreshDay?: unknown; clock?: unknown; 'detail-type'?: unknown; detail?: Record<string, unknown> };
  const d = b.detail && typeof b.detail === 'object' ? b.detail : null;
  let userId: unknown;
  let board: unknown;
  let token: unknown;
  let refreshDay: unknown;
  let clock: unknown;
  if (b.source === SELF_READING_BUILD_SOURCE) [userId, board, token, refreshDay, clock] = [b.userId, b.board, b.token, b.refreshDay, b.clock];
  else if (d && b['detail-type'] === SELF_READING_BUILD_SOURCE) [userId, board, token, refreshDay, clock] = [d.userId, d.board, d.token, d.refreshDay, d.clock];
  else return null;
  if (!tokenOk(token)) return null;
  if (typeof userId !== 'string' || !ID_RE.test(userId)) return null;
  if (typeof board !== 'string' || !BOARDS.includes(board as ReadingBoardId)) return null;
  return {
    userId,
    board: board as ReadingBoardId,
    ...(typeof refreshDay === 'string' && DAY_RE.test(refreshDay) ? { refreshDay } : {}),
    ...(typeof clock === 'string' && CLOCK_RE.test(clock) ? { clock } : {}),
  };
}

/** The event this Lambda sends itself. */
export function selfReadingBuildEventPayload(userId: string, board: ReadingBoardId, opts: BuildOptions = {}): Record<string, unknown> {
  return { source: SELF_READING_BUILD_SOURCE, userId, board, ...(opts.refreshDay ? { refreshDay: opts.refreshDay } : {}), ...(opts.clock ? { clock: opts.clock } : {}), token: getKundliDigestEventToken() ?? '' };
}

export const markerArea = (board: ReadingBoardId): string => `${board}.reading`;

export type BuildMarkerState = 'none' | 'building' | 'stuck' | 'ready' | 'failed_recently' | 'failed';

interface MarkerRow {
  status: string;
  result: unknown;
  error?: string | null;
}

type MarkerPrisma = {
  areaBuild?: {
    findUnique?: (q: { where: { kundli_id_area_as_of: { kundli_id: string; area: string; as_of: Date } } }) => Promise<MarkerRow | null>;
    upsert?: (q: { where: { kundli_id_area_as_of: { kundli_id: string; area: string; as_of: Date } }; create: Record<string, unknown>; update: Record<string, unknown> }) => Promise<unknown>;
  };
};

const dayOf = (now: Date): Date => new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);

function startedAtOf(row: MarkerRow | null): number {
  const r = row?.result as { started_at?: unknown } | null | undefined;
  const t = typeof r?.started_at === 'string' ? Date.parse(r.started_at) : NaN;
  return Number.isFinite(t) ? t : 0;
}

function clockOf(row: MarkerRow | null): string | null {
  const r = row?.result as { clock?: unknown } | null | undefined;
  return typeof r?.clock === 'string' ? r.clock : null;
}

function stateOf(row: MarkerRow | null, now: Date): BuildMarkerState {
  if (!row) return 'none';
  const age = now.getTime() - startedAtOf(row);
  if (row.status === 'building') return age > BUILD_STUCK_MS ? 'stuck' : 'building';
  if (row.status === 'failed') return age < FAILED_COOLDOWN_MS ? 'failed_recently' : 'failed';
  return 'ready';
}

/** What the marker says about today's build of this board for this kundli. Never throws. */
export async function readBuildMarker(prisma: PrismaClient, kundliId: string, board: ReadingBoardId, now: Date): Promise<BuildMarkerState> {
  return (await readBuildMarkerDetail(prisma, kundliId, board, now)).state;
}

/** The marker's state and the clock its build was queued for (null when the marker names none). Never throws. */
export async function readBuildMarkerDetail(prisma: PrismaClient, kundliId: string, board: ReadingBoardId, now: Date): Promise<{ state: BuildMarkerState; clock: string | null; startedAt: string | null }> {
  try {
    const row = (await (prisma as unknown as MarkerPrisma).areaBuild?.findUnique?.({ where: { kundli_id_area_as_of: { kundli_id: kundliId, area: markerArea(board), as_of: dayOf(now) } } })) ?? null;
    const t = startedAtOf(row);
    return { state: stateOf(row, now), clock: clockOf(row), startedAt: t ? new Date(t).toISOString() : null };
  } catch (e) {
    queueLogError({ event: 'reading_build_marker_read_failed', kundli_id: kundliId, board, error: (e as Error).message?.slice(0, 300) });
    return { state: 'none', clock: null, startedAt: null };
  }
}

type MarkerListPrisma = {
  areaBuild?: {
    findMany?: (q: { where: Record<string, unknown>; select: { area: true; as_of: true; status: true; result: true } }) => Promise<Array<{ area: string; as_of: Date; status: string; result: unknown }>>;
  };
};

/**
 * A reading build running now for this chart on any board (doc 11 §4.8): a `<board>.reading` marker still `building`
 * and started at most BUILD_STUCK_MS ago (an older one is taken as dead and does not count). Today's and, near UTC
 * midnight, yesterday's markers are read, so a build started just before midnight is still seen. One query. Throws on a
 * failed read (the gate decides what that means).
 */
export async function readRunningBuild(prisma: PrismaClient, kundliId: string, now: Date): Promise<{ board: ReadingBoardId; startedAt: string } | null> {
  const days = [...new Set([dayOf(now).getTime(), dayOf(new Date(now.getTime() - BUILD_STUCK_MS)).getTime()])].map((t) => new Date(t));
  const find = (prisma as unknown as MarkerListPrisma).areaBuild?.findMany;
  if (!find) throw new Error('area_builds not readable');
  const rows = await find({
    where: { kundli_id: kundliId, area: { in: BOARDS.map(markerArea) }, as_of: { in: days }, status: 'building' },
    select: { area: true, as_of: true, status: true, result: true },
  });
  let best: { board: ReadingBoardId; startedAt: string; t: number } | null = null;
  for (const r of rows) {
    if (stateOf(r, now) !== 'building') continue;
    const t = startedAtOf(r);
    const board = r.area.replace(/\.reading$/, '') as ReadingBoardId;
    if (!best || t > best.t) best = { board, startedAt: new Date(t).toISOString(), t };
  }
  return best ? { board: best.board, startedAt: best.startedAt } : null;
}

async function writeBuildMarker(prisma: PrismaClient, userId: string, kundliId: string, board: ReadingBoardId, now: Date, status: 'building' | 'ready' | 'failed', error?: string, clock?: string): Promise<void> {
  try {
    const where = { kundli_id_area_as_of: { kundli_id: kundliId, area: markerArea(board), as_of: dayOf(now) } };
    const result = { started_at: now.toISOString(), ...(clock ? { clock } : {}) };
    await (prisma as unknown as MarkerPrisma).areaBuild?.upsert?.({
      where,
      create: { user_id: userId, kundli_id: kundliId, area: markerArea(board), as_of: dayOf(now), status, result, error: error ?? null },
      update: { status, ...(status === 'building' ? { result } : {}), error: error ?? null },
    });
  } catch (e) {
    queueLogError({ event: 'reading_build_marker_write_failed', kundli_id: kundliId, board, error: (e as Error).message?.slice(0, 300) });
  }
}

export interface QueueDeps {
  prisma: PrismaClient;
  /** the build that runs off Lambda (tests replace it) */
  build?: (deps: SelfDeps, userId: string, board: ReadingBoardId, opts: BuildOptions) => Promise<SelfReadingResult>;
  /** the async self-invoke on Lambda (tests replace it) */
  invoke?: (payload: Record<string, unknown>) => Promise<void>;
  self?: Omit<SelfDeps, 'prisma'>;
  now?: () => Date;
  /** settles the question held for a fresh reading the person asked for (docs/billing/03; tests replace it) */
  gate?: Pick<QuestionGate, 'settleBoardRefresh'>;
  /** settles the questions held for paid Love/Work lens refreshes whose cards this build read (tests replace it) */
  lensGate?: LensSettleGate;
  /**
   * the Self v2 build run after the self build when SELF_V2_BUILD=1 (docs/reading-engine/66 §4.8; tests replace it).
   * `refreshDay`: a fresh reading the person asked for; the build is forced and stored under a new key for that day.
   * `refreshRetry`: set when today's v2 build already failed, so a second fresh reading the same day gets its own key.
   */
  v2Build?: (prisma: PrismaClient, userId: string, kundliId: string, asOf: string, opts?: V2BuildOpts) => Promise<{ status: string; ms?: Record<string, number> }>;
  /** the reading gate (docs/techniques/11 §4.8; default src/reading/prep/gate.ts readingGate; tests replace it) */
  readingGate?: (prisma: PrismaClient, kundliId: string, opts?: { dashboard?: string }) => Promise<{ locked: boolean }>;
}

export interface V2BuildOpts {
  refreshDay?: string;
  refreshRetry?: string;
}

let lambdaClient: LambdaClient | null = null;

async function defaultInvoke(payload: Record<string, unknown>): Promise<void> {
  const fn = process.env.AWS_LAMBDA_FUNCTION_NAME?.trim();
  if (!fn) throw new Error('not on Lambda');
  lambdaClient ??= new LambdaClient({});
  await lambdaClient.send(new InvokeCommand({ FunctionName: fn, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify(payload)) }), { abortSignal: AbortSignal.timeout(2_000) });
}

const defaultBuild = (deps: SelfDeps, userId: string, board: ReadingBoardId, opts: BuildOptions) =>
  opts.codeOnly
    ? getBoardReading(deps, userId, board, { trigger: 'request', oracleMode: 'cached_only' })
    : getBoardReading(deps, userId, board, { trigger: 'request', ...(opts.refreshDay ? { refresh: true } : {}) });

/** The Self v2 build, loaded only when the flag is on (the v2 modules stay out of the event path otherwise). */
async function defaultV2Build(prisma: PrismaClient, userId: string, kundliId: string, asOf: string, opts: V2BuildOpts = {}): Promise<{ status: string; ms?: Record<string, number> }> {
  const { runSelfV2Build } = await import('./v2/build.js');
  return runSelfV2Build(
    { prisma, ...(opts.refreshDay ? { force: true } : {}) },
    { userId, kundliId, asOf, ...(opts.refreshDay ? { refreshDay: opts.refreshDay } : {}), ...(opts.refreshDay && opts.refreshRetry ? { refreshRetry: opts.refreshRetry } : {}) },
  );
}

/** the v2 build's own marker area (src/reading/self/v2/store.ts SELF_V2_MARKER_AREA; not imported, to keep v2 out of this path) */
const SELF_V2_MARKER_AREA = 'self.v2';

/**
 * A retry tag when today's v2 build already failed (a fresh reading given back earlier today), so the retry is stored
 * under its own key and its row's `created_at` (the page's `builtAt`) is new. Undefined otherwise. Never throws.
 */
async function v2RetryTag(prisma: PrismaClient, kundliId: string, now: Date): Promise<string | undefined> {
  try {
    const row = await (prisma as unknown as MarkerPrisma).areaBuild?.findUnique?.({ where: { kundli_id_area_as_of: { kundli_id: kundliId, area: SELF_V2_MARKER_AREA, as_of: dayOf(now) } } });
    return row?.status === 'failed' ? `r${now.toISOString().slice(11, 19).replace(/:/g, '')}` : undefined;
  } catch {
    return undefined;
  }
}

/**
 * SELF_V2_BUILD=1: after the self build, the v2 build runs in the same invocation (docs/reading-engine/66 §4.8). It never
 * charges by itself and never fails the build event. On a fresh reading the person asked for (`refreshDay`) it is
 * forced and stored under a new key, so the v2 page shows a new reading; the caller then settles the question on both
 * builds (the v2 page is served by this build). The current lineman path is untouched. Returns the v2 build's status,
 * or null when the v2 build does not run for this board.
 */
async function maybeRunSelfV2(deps: QueueDeps, userId: string, kundliId: string, board: ReadingBoardId, asOf: string, now: Date, refreshDay?: string): Promise<string | null> {
  if (board !== 'self' || !selfV2OwnsBoard()) return null;
  const t0 = Date.now();
  try {
    const retry = refreshDay ? await v2RetryTag(deps.prisma, kundliId, now) : undefined;
    const v2 = await (deps.v2Build ?? defaultV2Build)(deps.prisma, userId, kundliId, asOf, refreshDay ? { refreshDay, ...(retry ? { refreshRetry: retry } : {}) } : {});
    queueLog({ event: 'self_v2_build_done', kundli_id: kundliId, status: v2.status, refresh: Boolean(refreshDay), ms: Date.now() - t0 });
    return v2.status;
  } catch (e) {
    queueLogError({ event: 'self_v2_build_failed', kundli_id: kundliId, error: (e as Error).message?.slice(0, 300), ms: Date.now() - t0 });
    return 'failed';
  }
}

/**
 * False when the marker now belongs to a build queued on another clock (a clock switch while this build ran): this
 * build then leaves the marker alone, so the newer build stays `building`. A build queued without a clock always owns it.
 */
async function stillOurs(prisma: PrismaClient, kundliId: string, board: ReadingBoardId, now: Date, opts: BuildOptions): Promise<boolean> {
  if (!opts.clock) return true;
  const { clock } = await readBuildMarkerDetail(prisma, kundliId, board, now);
  return clock === null || clock === opts.clock;
}

/**
 * Runs one build to the end, marking the marker `ready` or `failed`. Never throws. A build with no `refreshDay` is the
 * board's first reading and costs nothing; one the person asked for commits the question held for it when the synthesis
 * is made, and gives it back when it is not (docs/billing/03).
 *
 * With the v2 build owning the You board (SELF_V2_BUILD=1, selfV2OwnsBoard) the self build makes no v1 model call: the v1
 * build makes its code panels only (the floor the old page and the v2 API read), then the v2 build runs and is the
 * reading. The marker is marked after the v2 build (so `building` covers it), `ready` when it is ok, and the question is
 * committed on a v2 `ok` and given back otherwise. Love and Work, and the flag off, are unchanged.
 */
export async function runSelfReadingBuild(deps: QueueDeps, userId: string, kundliId: string, board: ReadingBoardId, opts: BuildOptions = {}): Promise<SelfReadingResult | null> {
  const now = (deps.now ?? (() => new Date()))();
  const selfDeps: SelfDeps = { prisma: deps.prisma, ...(deps.self ?? {}) };
  const t0 = Date.now();
  try {
    if (board === 'self' && selfV2OwnsBoard()) return await runV2OwnedBuild(deps, selfDeps, userId, kundliId, now, opts, t0);
    const r = await (deps.build ?? defaultBuild)(selfDeps, userId, board, opts);
    const oracle = r.status === 'ok' ? r.reading.oracle : undefined;
    const failed = oracle !== undefined && (oracle.status === 'failed' || oracle.status === 'pending');
    if (await stillOurs(deps.prisma, kundliId, board, now, opts)) await writeBuildMarker(deps.prisma, userId, kundliId, board, now, failed ? 'failed' : 'ready', failed ? `oracle ${oracle.status}` : undefined, opts.clock);
    const made = r.status === 'ok' && oracle?.status === 'ok';
    if (opts.refreshDay) await (deps.gate ?? questionGate(deps.prisma)).settleBoardRefresh(userId, board, opts.refreshDay, made);
    queueLog({ event: 'reading_build_done', kundli_id: kundliId, board, status: r.status, oracle: oracle?.status ?? 'off', v2: 'off', refresh: opts.refreshDay ? (made ? 'charged' : 'given_back') : 'none', ms: Date.now() - t0 });
    return r;
  } catch (e) {
    if (await stillOurs(deps.prisma, kundliId, board, now, opts)) await writeBuildMarker(deps.prisma, userId, kundliId, board, now, 'failed', (e as Error).message?.slice(0, 300), opts.clock);
    if (opts.refreshDay) await (deps.gate ?? questionGate(deps.prisma)).settleBoardRefresh(userId, board, opts.refreshDay, false);
    queueLogError({ event: 'reading_build_failed', kundli_id: kundliId, board, error: (e as Error).message?.slice(0, 300), ms: Date.now() - t0 });
    return null;
  } finally {
    // docs/billing/03 per-lens refresh: the Love/Work lens cards are read by this (the Self) build; settle their questions
    if (board === 'self') await settleLensRefreshes(deps.prisma, userId, kundliId, (deps.now ?? (() => new Date()))(), deps.lensGate);
  }
}

/**
 * The You board's build when the v2 build owns it: the v1 code panels (no model call), then the v2 build, which is the
 * reading. Throws only what the caller's catch handles (marker failed, question given back).
 */
async function runV2OwnedBuild(deps: QueueDeps, selfDeps: SelfDeps, userId: string, kundliId: string, now: Date, opts: BuildOptions, t0: number): Promise<SelfReadingResult | null> {
  const board: ReadingBoardId = 'self';
  const r = await (deps.build ?? defaultBuild)(selfDeps, userId, board, { ...opts, codeOnly: true });
  const v2 = (await maybeRunSelfV2(deps, userId, kundliId, board, r.status === 'ok' ? r.reading.asOf : now.toISOString().slice(0, 10), now, opts.refreshDay)) ?? 'off';
  const made = v2 === 'ok';
  // a first build on a chart still being prepared is not a failure (the page asks again); a fresh reading not made is
  const failed = !made && (v2 !== 'preparing' || Boolean(opts.refreshDay));
  if (await stillOurs(deps.prisma, kundliId, board, now, opts)) await writeBuildMarker(deps.prisma, userId, kundliId, board, now, failed ? 'failed' : 'ready', failed ? `v2 ${v2}` : undefined, opts.clock);
  if (opts.refreshDay) await (deps.gate ?? questionGate(deps.prisma)).settleBoardRefresh(userId, board, opts.refreshDay, made);
  queueLog({ event: 'reading_build_done', kundli_id: kundliId, board, status: r.status, oracle: 'v2', v2, refresh: opts.refreshDay ? (made ? 'charged' : 'given_back') : 'none', ms: Date.now() - t0 });
  return r;
}

/**
 * `preparing`: the reading gate is locked (docs/techniques/11 §4.8: the chart is not ready, or a build runs on another
 * board or clock); nothing was queued or marked.
 */
export type QueueOutcome = 'invoked' | 'in_process' | 'already_building' | 'failed_recently' | 'skipped' | 'preparing';

/** The gate, loaded when asked (the gate reads this module's markers; a static import would be a cycle). */
async function defaultReadingGate(prisma: PrismaClient, kundliId: string, opts: { dashboard?: string } = {}): Promise<{ locked: boolean }> {
  const { readingGate } = await import('../prep/gate.js');
  return readingGate(prisma, kundliId, opts);
}

/**
 * True while the You board's first reading must wait: it was never built, the person has not saved at least
 * CARDS_READ_MIN cards, and no card is waiting to be read (Sachin, 2026-12-26). A failed read says false.
 */
export async function awaitingFirstCards(prisma: PrismaClient, kundliId: string, board: ReadingBoardId, now: Date): Promise<boolean> {
  if (board !== 'self' || !isCardsReadEnabled()) return false;
  try {
    const built = await prisma.areaBuild.findFirst({ where: { kundli_id: kundliId, area: { in: [markerArea(board), 'self.v2'] }, status: 'ready' }, select: { kundli_id: true } });
    if (built) return false;
    const layout = await readLayout(prisma, kundliId);
    if (layout.chosen && layout.cards.length >= getCardsReadMin()) return false;
    const state = await readCardsState(prisma, kundliId, now);
    return !Object.values(state.cards ?? {}).some((c) => c?.state === 'queued');
  } catch (e) {
    queueLogError({ event: 'reading_build_cards_check_failed', kundli_id: kundliId, board, error: (e as Error).message?.slice(0, 300) });
    return false;
  }
}

/**
 * Queue one board's reading build for a person unless one is running or failed in the last half hour, or the reading
 * gate is locked. Marks the marker `building` first, so the next poll sees it even before the invocation starts. Never
 * throws, never waits for the build.
 */
export async function queueSelfReadingBuild(deps: QueueDeps, userId: string, kundliId: string, board: ReadingBoardId, opts: BuildOptions = {}): Promise<QueueOutcome> {
  const now = (deps.now ?? (() => new Date()))();
  const marker = await readBuildMarkerDetail(deps.prisma, kundliId, board, now);
  // a build marked on another clock (the person switched clocks since) does not hold this one back (doc 66 §4.4)
  const otherClock = Boolean(opts.clock && marker.clock && marker.clock !== opts.clock);
  if (marker.state === 'building' && !otherClock) return 'already_building';
  if (await awaitingFirstCards(deps.prisma, kundliId, board, now)) {
    queueLog({ event: 'reading_build_awaiting_cards', kundli_id: kundliId, board });
    return 'skipped';
  }
  // the one gate every queue door asks (doc 11 §4.8): a chart not ready, or a build running elsewhere, queues nothing
  // the door names its board: with READING_PREP=1 the gate's per-dashboard fallback reads it (READING_PREP=0: ignored)
  const gate = await (deps.readingGate ?? defaultReadingGate)(deps.prisma, kundliId, { dashboard: board }).catch(() => ({ locked: false }));
  if (gate.locked) {
    queueLog({ event: 'reading_build_gated', kundli_id: kundliId, board });
    return 'preparing';
  }
  // a fresh reading the person asked for (a held question) is not held back by a recent failure when the v2 build owns
  // the You board: that failure gave its question back and the page offers Try again
  const retryAllowed = Boolean(opts.refreshDay) && board === 'self' && selfV2OwnsBoard();
  if (marker.state === 'failed_recently' && !otherClock && !retryAllowed) return 'failed_recently';
  await writeBuildMarker(deps.prisma, userId, kundliId, board, now, 'building', undefined, opts.clock);
  const onLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME?.trim());
  if (onLambda || deps.invoke) {
    if (!getKundliDigestEventToken() && !deps.invoke) {
      queueLogError({ event: 'reading_build_queue_failed', kundli_id: kundliId, board, error: 'KUNDLI_DIGEST_EVENT_TOKEN unset' });
      await writeBuildMarker(deps.prisma, userId, kundliId, board, now, 'failed', 'no event token', opts.clock);
      return 'skipped';
    }
    try {
      await (deps.invoke ?? defaultInvoke)(selfReadingBuildEventPayload(userId, board, opts));
      return 'invoked';
    } catch (e) {
      queueLogError({ event: 'reading_build_queue_failed', kundli_id: kundliId, board, error: (e as Error).message?.slice(0, 300) });
      await writeBuildMarker(deps.prisma, userId, kundliId, board, now, 'failed', 'invoke failed', opts.clock);
      return 'skipped';
    }
  }
  void runSelfReadingBuild(deps, userId, kundliId, board, opts);
  return 'in_process';
}

/** POST /events entry: runs the build to the end (the invocation lives until the response is sent). */
export async function handleSelfReadingBuildEvent(event: SelfReadingBuildEvent, deps: QueueDeps): Promise<{ status: string; oracle: string }> {
  const kundli = await deps.prisma.kundli.findFirst({ where: { user_id: event.userId }, orderBy: { created_at: 'desc' }, select: { id: true } });
  if (!kundli) return { status: 'no_kundli', oracle: 'off' };
  const r = await runSelfReadingBuild(deps, event.userId, kundli.id, event.board, { ...(event.refreshDay ? { refreshDay: event.refreshDay } : {}), ...(event.clock ? { clock: event.clock } : {}) });
  return { status: r?.status ?? 'failed', oracle: (r?.status === 'ok' ? r.reading.oracle?.status : undefined) ?? 'off' };
}
