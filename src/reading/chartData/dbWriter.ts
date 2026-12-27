/**
 * Database use during the engine pull (doc 14 §3 "Fixes found by today's test"). The Lambda's Prisma client has
 * `connection_limit=1` while the registration pull keeps KUNDLI_QUEUE_MAX_FETCHES_PER_USER (4) engine calls in flight.
 * Each call claims its row before and writes it after, so up to four writes queued on Prisma's one-connection pool, and
 * a write that waited past the pool timeout failed the whole pull (176 "Timed out fetching a new connection" lines in 7
 * days; staging also dropped twice on 2026-11-22: "service temporarily unavailable", "server conn crashed?").
 *
 *   - `createSerialWriter`: one write at a time per repository. The wait moves from Prisma's pool (which times out)
 *     into this queue (which does not); the engine calls still run in parallel.
 *   - `isRetryableDbError` / `withDbRetry`: a passing database error (pool timeout, unreachable, dropped connection,
 *     temporarily unavailable) is tried again after CHART_DATA_DB_RETRY_MS waits instead of failing the row.
 *   - `dbErrorClass`: a short class name for logs. A raw Prisma message can hold the database host, so it is never
 *     logged from here.
 *
 * Nothing here computes astrology.
 */
import { getChartDataDbRetryDelaysMs } from '../../config/env.js';
import type { ChartDataRepo } from './store.js';

/**
 * Prisma codes of a passing failure: P1001 can't reach the server, P1002 server timed out, P1008 operation timed out,
 * P1017 server closed the connection, P2024 timed out fetching a connection from the pool, P2034 write conflict or
 * deadlock (retry the transaction).
 */
export const RETRYABLE_PRISMA_CODES: ReadonlySet<string> = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2034']);

/**
 * The same failures by their text, for errors that arrive with no code or another one (`$queryRaw` wraps a driver error
 * as P2010 or as an unknown request error; pgbouncer's FATALs come through as plain text).
 */
const RETRYABLE_TEXT = [
  /timed out fetching a new connection/i,
  /connection pool/i,
  /service temporarily unavailable/i,
  /server conn crashed/i,
  /can'?t reach database server/i,
  /server has closed the connection/i,
  /connection (?:terminated|reset|refused|closed)/i,
  /terminating connection/i,
  /\bECONNRESET\b|\bECONNREFUSED\b|\bETIMEDOUT\b|\bEPIPE\b/,
  /too many (?:clients|connections)/i,
  /could not serialize access|deadlock detected/i,
];

function codeOf(err: unknown): string | undefined {
  const c = (err as { code?: unknown } | null)?.code;
  return typeof c === 'string' ? c : undefined;
}

function messageOf(err: unknown): string {
  const m = (err as { message?: unknown } | null)?.message;
  return typeof m === 'string' ? m : String(err ?? '');
}

/** True for a database failure that passes: the same write may succeed a moment later. */
export function isRetryableDbError(err: unknown): boolean {
  const code = codeOf(err);
  if (code && RETRYABLE_PRISMA_CODES.has(code)) return true;
  const msg = messageOf(err);
  return RETRYABLE_TEXT.some((re) => re.test(msg));
}

export type DbErrorClass = 'db_pool_timeout' | 'db_unavailable' | 'db_conflict' | 'db_other';

/** The doc 14 error class of a database failure (the taxonomy's `db_pool_timeout` / `db_unavailable`), for logs. */
export function dbErrorClass(err: unknown): DbErrorClass {
  const code = codeOf(err);
  const msg = messageOf(err);
  if (code === 'P2024' || /timed out fetching a new connection|connection pool/i.test(msg)) return 'db_pool_timeout';
  if (code === 'P2034' || /could not serialize access|deadlock detected/i.test(msg)) return 'db_conflict';
  if (isRetryableDbError(err)) return 'db_unavailable';
  return 'db_other';
}

/**
 * Text of an error that is safe to log or store: a passing database error becomes its class (its raw text can name the
 * database host), anything else its message, cut to `max` characters.
 */
export function safeErrorText(err: unknown, max = 300): string {
  if (isRetryableDbError(err)) return `database ${dbErrorClass(err)}`;
  return messageOf(err).slice(0, max);
}

export interface DbRetryOptions {
  /** waits between tries (default CHART_DATA_DB_RETRY_MS) */
  delaysMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  /** called before each wait; never given the raw message */
  onRetry?: (info: { attempt: number; waitMs: number; errorClass: DbErrorClass }) => void;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Run `fn`; on a passing database error wait and try again, up to one try more than there are waits. Other errors throw at once. */
export async function withDbRetry<T>(fn: () => Promise<T>, opts: DbRetryOptions = {}): Promise<T> {
  const delays = opts.delaysMs ?? getChartDataDbRetryDelaysMs();
  const sleep = opts.sleep ?? realSleep;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= delays.length || !isRetryableDbError(err)) throw err;
      const waitMs = delays[attempt]!;
      opts.onRetry?.({ attempt: attempt + 1, waitMs, errorClass: dbErrorClass(err) });
      await sleep(waitMs);
    }
  }
}

/** A queue that runs one task at a time, in the order given. A failed task does not stop the ones after it. */
export interface SerialWriter {
  run<T>(task: () => Promise<T>): Promise<T>;
  /** tasks queued or running */
  readonly pending: number;
}

export function createSerialWriter(): SerialWriter {
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;
  return {
    run<T>(task: () => Promise<T>): Promise<T> {
      pending += 1;
      const next = tail.then(task, task);
      tail = next.then(
        () => undefined,
        () => undefined,
      );
      return next.finally(() => {
        pending -= 1;
      });
    },
    get pending() {
      return pending;
    },
  };
}

function logRetry(op: string): (info: { attempt: number; waitMs: number; errorClass: DbErrorClass }) => void {
  return (info) => console.warn(JSON.stringify({ msg: 'chart_data_db_retry', op, attempt: info.attempt, wait_ms: info.waitMs, error_class: info.errorClass }));
}

/**
 * The repository with its writes (`claim`, `complete`) put through one serial writer and every call retried on a passing
 * database error. Reads are retried but not queued (they are few and happen before or after the pool of engine calls).
 */
export function serialRetryRepo(repo: ChartDataRepo, opts: DbRetryOptions & { writer?: SerialWriter } = {}): ChartDataRepo {
  const writer = opts.writer ?? createSerialWriter();
  const retry = <T>(op: string, fn: () => Promise<T>) => withDbRetry(fn, { ...opts, onRetry: opts.onRetry ?? logRetry(op) });
  return {
    loadTypes: () => retry('loadTypes', () => repo.loadTypes()),
    readRows: (kundliId, keys, ayanamsa) => retry('readRows', () => repo.readRows(kundliId, keys, ayanamsa)),
    ...(repo.readRowStatus ? { readRowStatus: (kundliId: string, keys: Parameters<NonNullable<ChartDataRepo['readRowStatus']>>[1], ayanamsa: string) => retry('readRowStatus', () => repo.readRowStatus!(kundliId, keys, ayanamsa)) } : {}),
    readLegacy: (kundliId, columns) => retry('readLegacy', () => repo.readLegacy(kundliId, columns)),
    claim: (kundliId, key, params, ayanamsa, leaseMs) => writer.run(() => retry('claim', () => repo.claim(kundliId, key, params, ayanamsa, leaseMs))),
    complete: (kundliId, key, ayanamsa, result) => writer.run(() => retry('complete', () => repo.complete(kundliId, key, ayanamsa, result))),
    kundliRequest: (kundliId) => retry('kundliRequest', () => repo.kundliRequest(kundliId)),
  };
}
