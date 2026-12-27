/**
 * Shared moment-level Panchang store (`panchang_instants`, M62).
 *
 * Invariant: Panchang depends ONLY on (day/time, lat, lon, ayanamsa) — NEVER on a specific person.
 * - Full-day Panchang (sunrise-to-next-sunrise with all intra-day transitions) lives in `day_tables`,
 *   keyed by `(place_key, date, ayanamsa)`.
 * - Instant / moment Panchang (exact date + time at lat/lon, e.g. Prashna moment or point-in-time
 *   Panchang lookup) lives in `panchang_instants`, keyed by `(place_key, at_utc, source_type, ayanamsa)`.
 *
 * Every payload passes through `stripPersonalPanchang()` before storage so no `user_id`, `kundli_id`,
 * `natal_*`, `tara`, `chandra_bala`, or person-relative house can ever enter a shared Panchang table.
 * Nothing here computes astrology; keys are clock and coordinate rounding only.
 */
import type { PrismaClient } from '@prisma/client';
import { roundPlace, type AtPlace } from '../chartData/place.js';
import { isMissingTable } from '../chartData/store.js';
import { DEFAULT_AYANAMSA, instantOf, placeKey, sourceHash } from '../transits/ephemerisCache.js';

export type PanchangSourceType = 'panchanga' | 'prashna';

const PERSONAL_KEYS = new Set([
  'natal',
  'tara',
  'chandra_bala',
  'grade',
  'user_id',
  'userId',
  'kundli_id',
  'kundliId',
  'house_from_moon',
  'house_from_sun',
  'sade_sati',
  'dhaiya',
  'birth_date',
  'birth_time',
  'birth_place',
]);

const isPersonalKey = (k: string): boolean => PERSONAL_KEYS.has(k) || k.startsWith('natal_');

/** Recursively strips every person/natal-specific field from a Panchang payload. Pure; never mutates input. */
export function stripPersonalPanchang<T>(payload: T): T {
  if (Array.isArray(payload)) return payload.map((x) => stripPersonalPanchang(x)) as unknown as T;
  if (payload && typeof payload === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
      if (!isPersonalKey(k)) out[k] = stripPersonalPanchang(v);
    }
    return out as T;
  }
  return payload;
}

/** Normalizes a moment to UTC minute precision (`:00.000Z`) so identical (day, HH:MM, lat, lon) lookups share one row. */
export function normalizePanchangInstant(at: Date | string): Date {
  const d = instantOf(at);
  return new Date(Math.floor(d.getTime() / 60_000) * 60_000);
}

export interface PanchangInstantKey {
  placeKey: string;
  atUtc: Date;
  sourceType: PanchangSourceType;
  ayanamsa: string;
}

export function panchangInstantKey(
  at: Date | string,
  place: AtPlace,
  sourceType: PanchangSourceType = 'panchanga',
  ayanamsa = DEFAULT_AYANAMSA,
): PanchangInstantKey {
  return {
    placeKey: placeKey(place),
    atUtc: normalizePanchangInstant(at),
    sourceType,
    ayanamsa,
  };
}

export interface CachedPanchangInstant<T = unknown> {
  payload: T;
  calcVersion: string | null;
  sourceHash: string;
  fetchedAt: Date;
}

export interface PanchangInstantRepo {
  getInstant(key: PanchangInstantKey): Promise<CachedPanchangInstant | null>;
  putInstant(
    key: PanchangInstantKey,
    place: AtPlace,
    row: { payload: unknown; calcVersion: string | null; engineCommit?: string | null },
  ): Promise<void>;
}

function calcVersionOf(payload: unknown): string | null {
  const p = payload as { calc_version?: unknown; meta?: { calc_version?: unknown } } | null;
  const v = p?.calc_version ?? p?.meta?.calc_version;
  return v == null ? null : String(v);
}

function engineCommitOf(payload: unknown): string | null {
  const p = payload as { engine_commit?: unknown; meta?: { engine_commit?: unknown } } | null;
  const v = p?.engine_commit ?? p?.meta?.engine_commit;
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Raw-SQL repository (zero dependency on regenerated Prisma client; gracefully degrades if M62 is not applied yet). */
export function prismaPanchangInstantRepo(prisma: PrismaClient): PanchangInstantRepo {
  type Row = { payload: unknown; calc_version: string | null; source_hash: string; fetched_at: Date };
  const toRow = (r: Row | undefined): CachedPanchangInstant | null =>
    r ? { payload: r.payload, calcVersion: r.calc_version, sourceHash: r.source_hash, fetchedAt: r.fetched_at } : null;

  return {
    async getInstant(k) {
      const rows = await prisma.$queryRaw<Row[]>`
        SELECT "payload", "calc_version", "source_hash", "fetched_at"
        FROM "panchang_instants"
        WHERE "place_key" = ${k.placeKey}
          AND "at_utc" = ${k.atUtc}
          AND "source_type" = ${k.sourceType}
          AND "ayanamsa" = ${k.ayanamsa}
        LIMIT 1`;
      return toRow(rows[0]);
    },
    async putInstant(k, place, row) {
      const r = roundPlace(place);
      const clean = stripPersonalPanchang(row.payload ?? null);
      await prisma.$executeRaw`
        INSERT INTO "panchang_instants"
          ("place_key", "lat", "lon", "tz", "at_utc", "source_type", "ayanamsa", "calc_version", "engine_commit", "source_hash", "payload")
        VALUES
          (${k.placeKey}, ${r.lat}, ${r.lon}, ${r.tz}, ${k.atUtc}, ${k.sourceType}, ${k.ayanamsa}, ${row.calcVersion}, ${row.engineCommit ?? null}, ${sourceHash(clean)}, ${JSON.stringify(clean)}::jsonb)
        ON CONFLICT ("place_key", "at_utc", "source_type", "ayanamsa") DO NOTHING`;
    },
  };
}

let warnedMissing = false;
export function resetPanchangInstantWarning(): void {
  warnedMissing = false;
}

function warnStore(err: unknown, op: string): void {
  if (isMissingTable(err)) {
    if (!warnedMissing) {
      warnedMissing = true;
      console.warn(JSON.stringify({ msg: 'panchang_instants missing; continuing without instant panchang cache (migration M62 applied?)', op }));
    }
  } else {
    console.warn(JSON.stringify({ msg: 'panchang_instants store error; continuing', op, error: String((err as Error)?.message ?? err).slice(0, 200) }));
  }
}

async function defaultRepo(): Promise<PanchangInstantRepo> {
  const { prisma } = await import('../../lib/prisma.js');
  return prismaPanchangInstantRepo(prisma);
}

const inflight = new Map<string, Promise<unknown>>();
function coalesce<T>(key: string, run: () => Promise<T>): Promise<T> {
  const hit = inflight.get(key) as Promise<T> | undefined;
  if (hit) return hit;
  const p = run().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/**
 * Reads or fetches a shared moment Panchang keyed strictly by `(place_key, at_utc, source_type, ayanamsa)`.
 * Strips all personal/natal fields before storing.
 */
export async function getOrFetchPanchangInstant(
  args: {
    at: Date | string;
    place: AtPlace;
    sourceType?: PanchangSourceType;
    ayanamsa?: string;
    fetch: () => Promise<unknown>;
  },
  deps: { repo?: PanchangInstantRepo } = {},
): Promise<{ payload: unknown; source: 'cache' | 'engine' }> {
  const key = panchangInstantKey(args.at, args.place, args.sourceType ?? 'panchanga', args.ayanamsa ?? DEFAULT_AYANAMSA);
  const repo = deps.repo ?? (await defaultRepo());
  let storeAvailable = true;
  try {
    const hit = await repo.getInstant(key);
    if (hit) return { payload: hit.payload, source: 'cache' };
  } catch (err) {
    storeAvailable = false;
    warnStore(err, 'read');
  }

  const inflightKey = `${key.placeKey}|${key.atUtc.toISOString()}|${key.sourceType}|${key.ayanamsa}`;
  const clean = await coalesce(inflightKey, async () => {
    const raw = await args.fetch();
    return stripPersonalPanchang(raw);
  });

  if (storeAvailable) {
    await repo
      .putInstant(key, args.place, {
        payload: clean,
        calcVersion: calcVersionOf(clean),
        engineCommit: engineCommitOf(clean),
      })
      .catch((err) => warnStore(err, 'write'));
  }
  return { payload: clean, source: 'engine' };
}

/**
 * Best-effort write of the universal astronomical Panchang extracted from a payload (e.g. a natal-augmented
 * Prashna or birth response) into `panchang_instants`, strictly stripped of any person/natal data.
 */
export async function cachePanchangFromPayload(
  at: Date | string,
  place: AtPlace,
  payload: unknown,
  sourceType: PanchangSourceType = 'panchanga',
  deps: { repo?: PanchangInstantRepo } = {},
): Promise<boolean> {
  if (!payload || typeof payload !== 'object') return false;
  const key = panchangInstantKey(at, place, sourceType);
  const clean = stripPersonalPanchang(payload);
  const repo = deps.repo ?? (await defaultRepo());
  try {
    await repo.putInstant(key, place, {
      payload: clean,
      calcVersion: calcVersionOf(clean),
      engineCommit: engineCommitOf(clean),
    });
    return true;
  } catch (err) {
    warnStore(err, 'write');
    return false;
  }
}
