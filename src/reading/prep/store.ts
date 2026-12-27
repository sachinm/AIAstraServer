/**
 * The store of prepared answers, `reading_prepared` (M57; docs/techniques/11 rev 4 §4.5). Every answer is keyed by the
 * chart, the unit, its scope (chart | board | lens | card) and scope key, its own dates and the hash of what it read. A
 * stored answer with the same key is read, never made again ("a found result is never run again").
 *
 * Deletes are scoped: an answer is removed only when a new answer with the same chart, unit, scope, scope key and dates
 * but a different input hash is stored (it is superseded). A digest rebuild deletes nothing here (src/reading/digest/
 * build.ts resets the chart's jobs instead, so the processors re-resolve: an unchanged hash is found and kept, a changed
 * one is stored and supersedes the old). Nothing here runs while READING_PREP=0.
 *
 * `answer`, `keys_given` and `keys_cited` are sealed (src/lib/pii/fields.ts); every write goes through the Prisma client.
 */
import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

export type PreparedScope = 'chart' | 'board' | 'lens' | 'card';

/** The dates of a unit with no date (a NULL would let the unique key hold duplicates). */
export const NATAL_FROM = '1900-01-01';
export const NATAL_TO = '9999-12-31';

export interface PreparedKey {
  kundliId: string;
  unit: string;
  scope: PreparedScope;
  /** '' for a chart unit; the board, lens or card id otherwise */
  scopeKey: string;
  validFrom: string;
  validTo: string;
  inputHash: string;
}

export interface PreparedBody {
  answer: unknown;
  promptHash?: string;
  keysGiven?: readonly string[];
  keysCited?: readonly string[];
  board?: string | null;
  lens?: string | null;
  inputTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
  ms?: number;
  costUsd?: number;
  model?: string | null;
  jobId?: string | null;
}

export interface PreparedRecord extends PreparedKey {
  id: string;
  answer: unknown;
  promptHash: string;
  keysGiven: string[];
  keysCited: string[];
  jobId: string | null;
  createdAt: Date;
}

type Row = {
  id: string;
  kundli_id: string;
  unit: string;
  scope: string;
  scope_key: string;
  valid_from: Date;
  valid_to: Date;
  input_hash: string;
  prompt_hash: string;
  answer: unknown;
  keys_given: unknown;
  keys_cited: unknown;
  job_id: string | null;
  created_at: Date;
};

/** The part of the client the store uses (tests pass a fake). */
export interface PreparedStoreClient {
  readingPrepared: {
    findUnique(q: unknown): Promise<Row | null>;
    findFirst(q: unknown): Promise<Row | null>;
    upsert(q: unknown): Promise<Row>;
    deleteMany(q: unknown): Promise<{ count: number }>;
  };
}

const day = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Canonical JSON (sorted keys), so the same content always gives the same hash. */
export function canonical(v: unknown): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(',')}}`;
}

/** sha256 (24 hex) of the canonical content: the input hash of a unit. */
export const contentHash = (v: unknown): string => createHash('sha256').update(canonical(v)).digest('hex').slice(0, 24);

function client(prisma: PrismaClient | PreparedStoreClient): PreparedStoreClient['readingPrepared'] {
  const d = (prisma as unknown as Partial<PreparedStoreClient>).readingPrepared;
  if (!d) throw new Error('reading_prepared: no store in this client (M57 not generated)');
  return d;
}

function toRecord(r: Row): PreparedRecord {
  return {
    id: r.id,
    kundliId: r.kundli_id,
    unit: r.unit,
    scope: r.scope as PreparedScope,
    scopeKey: r.scope_key,
    validFrom: isoDay(r.valid_from),
    validTo: isoDay(r.valid_to),
    inputHash: r.input_hash,
    promptHash: r.prompt_hash,
    answer: r.answer,
    keysGiven: strings(r.keys_given),
    keysCited: strings(r.keys_cited),
    jobId: r.job_id,
    createdAt: r.created_at,
  };
}

const uniqueWhere = (k: PreparedKey) => ({
  reading_prepared_key: {
    kundli_id: k.kundliId,
    unit: k.unit,
    scope: k.scope,
    scope_key: k.scopeKey,
    valid_from: day(k.validFrom),
    valid_to: day(k.validTo),
    input_hash: k.inputHash,
  },
});

/** The answer stored under exactly this key, or null. */
export async function findPrepared(prisma: PrismaClient | PreparedStoreClient, key: PreparedKey): Promise<PreparedRecord | null> {
  const r = await client(prisma).findUnique({ where: uniqueWhere(key) });
  return r ? toRecord(r) : null;
}

/**
 * The newest answer of a unit for this chart and scope key whose dates cover `on` (YYYY-MM-DD), whatever its input
 * hash: what a downstream technique resolves a requirement to. Null when none is stored.
 */
export async function findPreparedOn(
  prisma: PrismaClient | PreparedStoreClient,
  q: { kundliId: string; unit: string; scopeKey?: string; on: string },
): Promise<PreparedRecord | null> {
  const r = await client(prisma).findFirst({
    where: { kundli_id: q.kundliId, unit: q.unit, scope_key: q.scopeKey ?? '', valid_from: { lte: day(q.on) }, valid_to: { gte: day(q.on) } },
    orderBy: { created_at: 'desc' },
  });
  return r ? toRecord(r) : null;
}

const isUniqueViolation = (e: unknown): boolean => (e as { code?: string } | null)?.code === 'P2002';

/**
 * Store an answer. An answer already stored under the same key is kept as it is (the first write wins; the same key
 * means the same inputs). Then every answer with the same chart, unit, scope, scope key and dates but another input hash
 * is deleted: it is superseded. Nothing else is deleted.
 */
export async function savePrepared(prisma: PrismaClient | PreparedStoreClient, key: PreparedKey, body: PreparedBody): Promise<PreparedRecord> {
  const store = client(prisma);
  const data = {
    kundli_id: key.kundliId,
    unit: key.unit,
    scope: key.scope,
    scope_key: key.scopeKey,
    valid_from: day(key.validFrom),
    valid_to: day(key.validTo),
    input_hash: key.inputHash,
    prompt_hash: body.promptHash ?? '',
    answer: (body.answer ?? null) as object,
    keys_given: [...(body.keysGiven ?? [])],
    keys_cited: [...(body.keysCited ?? [])],
    board: body.board ?? null,
    lens: body.lens ?? null,
    input_tokens: body.inputTokens ?? 0,
    cached_tokens: body.cachedTokens ?? 0,
    output_tokens: body.outputTokens ?? 0,
    ms: Math.round(body.ms ?? 0),
    cost_usd: body.costUsd ?? 0,
    model: body.model ?? null,
    job_id: body.jobId ?? null,
  };
  let row: Row;
  try {
    row = await store.upsert({ where: uniqueWhere(key), create: data, update: {} });
  } catch (e) {
    // two jobs storing the same unit at once (a lens job running a board slice now beside the board's own job)
    if (!isUniqueViolation(e)) throw e;
    const found = await store.findUnique({ where: uniqueWhere(key) });
    if (!found) throw e;
    row = found;
  }
  await pruneSuperseded(prisma, key);
  return toRecord(row);
}

/** Delete the answers this key supersedes: same chart, unit, scope, scope key and dates, another input hash. */
export async function pruneSuperseded(prisma: PrismaClient | PreparedStoreClient, key: PreparedKey): Promise<number> {
  const r = await client(prisma).deleteMany({
    where: {
      kundli_id: key.kundliId,
      unit: key.unit,
      scope: key.scope,
      scope_key: key.scopeKey,
      valid_from: day(key.validFrom),
      valid_to: day(key.validTo),
      input_hash: { not: key.inputHash },
    },
  });
  return r.count;
}

export interface Prepared {
  record: PreparedRecord;
  /** true: found under the same key and read, not made */
  reused: boolean;
}

/** The answer under `key` if stored (reused), else made by `make` and stored. */
export async function getOrMakePrepared(prisma: PrismaClient | PreparedStoreClient, key: PreparedKey, make: () => Promise<PreparedBody> | PreparedBody): Promise<Prepared> {
  const found = await findPrepared(prisma, key);
  if (found) return { record: found, reused: true };
  const body = await make();
  return { record: await savePrepared(prisma, key, body), reused: false };
}
