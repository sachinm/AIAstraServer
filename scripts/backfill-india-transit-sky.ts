/**
 * Crash-safe, resumable, serial backfill for the shared India IST (`Asia/Kolkata`, +5.5) daily transit sky
 * (`transit_range_skies`, 1999–2035) and Pune/Delhi timezone association (`transit_timezone_places`).
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/backfill-india-transit-sky.ts \
 *     --from-year=1999 --to-year=2035 --sets=9,4 [--dry-run] [--pause-ms=1500]
 *
 * Anti-crash guardrails (tuned for 64 MB shared_buffers / 103 max_connections RDS):
 * - Dedicated Prisma connection pool capped at `connection_limit=2&pool_timeout=30`
 * - Strict serial execution (`concurrency = 1`)
 * - Pre-year active connection check (`active_conns < TRANSIT_BACKFILL_MAX_ACTIVE_CONNS`, default 70)
 * - Pre-flight & per-5-write DB size guard (`db_mb < TRANSIT_BACKFILL_MAX_DB_MB`, default 600 MB)
 * - Single atomic `INSERT ... ON CONFLICT DO NOTHING` per year (zero multi-year transactions, zero DELETE bloat)
 * - Recursive zero-natal-key assertion before insert
 * - Cooldown pause (`pauseMs`, default 1500 ms) per write + 5000 ms breather every 5 writes
 * - Exponential retry (5s -> 15s -> 45s) per Radha call; failed year logged without reverting committed years
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  getTransitBackfillMaxActiveConns,
  getTransitBackfillMaxDbMb,
  getTransitBackfillPauseMs,
} from '../src/config/env.js';
import {
  fetchSharedSkyRange,
  RANGE_PLANETS,
  type RangePlanet,
  type TransitRangeOptions,
} from '../src/reading/chartData/transitRange.js';
import {
  prismaEphemerisRepo,
  rangeKey,
  stripRangeToSky,
} from '../src/reading/transits/ephemerisCache.js';
import {
  getDefaultTimezonePlaceSeeds,
  resolveSkyPlacePreset,
} from '../src/reading/transits/timezoneMap.js';

type PlanetSetId = '9' | '4';

const PLANET_SETS: Record<PlanetSetId, RangePlanet[]> = {
  '9': [...RANGE_PLANETS],
  '4': ['Sa', 'Ju', 'Ra', 'Ke'],
};

const RETRY_DELAYS_MS = [5_000, 15_000, 45_000];
const EVERY_FIVE_BREATHER_MS = 5_000;

function readFlag(name: string): string | undefined {
  const eqPrefix = `--${name}=`;
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i]!;
    if (a.startsWith(eqPrefix)) return a.slice(eqPrefix.length);
    if (a === `--${name}` && i + 1 < process.argv.length) return process.argv[i + 1];
  }
  return undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withConnectionLimit(rawUrl: string | undefined): string {
  if (!rawUrl?.trim()) throw new Error('DATABASE_URL is not set');
  const u = new URL(rawUrl.trim());
  u.searchParams.set('connection_limit', '2');
  u.searchParams.set('pool_timeout', '30');
  return u.toString();
}

const FORBIDDEN_NATAL_KEY = (k: string): boolean =>
  k === 'natal' ||
  k.startsWith('natal_') ||
  k === 'house_from_lagna' ||
  k === 'house_from_moon' ||
  k === 'sade_sati' ||
  k === 'dhaiya' ||
  k.endsWith('_houses');

function assertZeroNatalKeys(value: unknown, path = '$'): void {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) assertZeroNatalKeys(value[i], `${path}[${i}]`);
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_NATAL_KEY(k)) {
        throw new Error(`natal/person key survived stripRangeToSky at ${path}.${k}`);
      }
      assertZeroNatalKeys(v, `${path}.${k}`);
    }
  }
}

interface DbHealth {
  activeConns: number;
  dbSizeMb: number;
}

async function readDbHealth(prisma: PrismaClient): Promise<DbHealth> {
  const rows = await prisma.$queryRaw<Array<{ active_conns: number; db_bytes: bigint }>>`
    SELECT
      (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS active_conns,
      pg_database_size(current_database()) AS db_bytes
  `;
  const row = rows[0];
  return {
    activeConns: Number(row?.active_conns ?? 0),
    dbSizeMb: Number(((Number(row?.db_bytes ?? 0n)) / (1024 * 1024)).toFixed(2)),
  };
}

async function seedTimezonePlaces(prisma: PrismaClient): Promise<number> {
  const seeds = getDefaultTimezonePlaceSeeds();
  for (const s of seeds) {
    await prisma.$executeRaw`
      INSERT INTO "transit_timezone_places" (
        "place_key", "city_slug", "city_label", "lat", "lon",
        "iana_tz", "tz_id", "utc_offset_hours", "canonical_sky_place_key"
      )
      VALUES (
        ${s.place_key}, ${s.city_slug}, ${s.city_label}, ${s.lat}, ${s.lon},
        ${s.iana_tz}, ${s.tz_id}, ${s.utc_offset_hours}, ${s.canonical_sky_place_key}
      )
      ON CONFLICT ("place_key") DO UPDATE SET
        "city_slug" = EXCLUDED."city_slug",
        "city_label" = EXCLUDED."city_label",
        "lat" = EXCLUDED."lat",
        "lon" = EXCLUDED."lon",
        "iana_tz" = EXCLUDED."iana_tz",
        "tz_id" = EXCLUDED."tz_id",
        "utc_offset_hours" = EXCLUDED."utc_offset_hours",
        "canonical_sky_place_key" = EXCLUDED."canonical_sky_place_key"
    `;
  }
  return seeds.length;
}

async function fetchWithRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === RETRY_DELAYS_MS.length) break;
      const waitMs = RETRY_DELAYS_MS[attempt]!;
      console.warn(
        JSON.stringify({
          event: 'retry',
          label,
          attempt: attempt + 1,
          waitMs,
          error: String((err as Error)?.message ?? err).slice(0, 200),
        }),
      );
      await sleep(waitMs);
    }
  }
  throw lastErr;
}

function calcVersionOf(payload: unknown): string | null {
  const p = payload as { calc_version?: unknown; meta?: { calc_version?: unknown } } | null;
  const v = p?.calc_version ?? p?.meta?.calc_version;
  return v == null ? null : String(v);
}

async function main(): Promise<void> {
  const fromYear = Number(readFlag('from-year') ?? '1999');
  const toYear = Number(readFlag('to-year') ?? '2035');
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < 1900 || toYear > 2100 || toYear < fromYear) {
    throw new Error(`Invalid year range: --from-year=${fromYear} --to-year=${toYear}`);
  }

  const rawSets = (readFlag('sets') ?? '9,4')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const sets: PlanetSetId[] = [];
  for (const s of rawSets) {
    if (s !== '9' && s !== '4') throw new Error(`Invalid --sets entry '${s}' (expected 9, 4, or 9,4)`);
    if (!sets.includes(s)) sets.push(s);
  }
  if (!sets.length) throw new Error('--sets must specify at least one of 9 or 4');

  const dryRun = hasFlag('dry-run');
  const pauseMs = readFlag('pause-ms') != null ? Number(readFlag('pause-ms')) : getTransitBackfillPauseMs();
  const maxActiveConns = readFlag('max-active-conns') != null ? Number(readFlag('max-active-conns')) : getTransitBackfillMaxActiveConns();
  const maxDbMb = readFlag('max-db-mb') != null ? Number(readFlag('max-db-mb')) : getTransitBackfillMaxDbMb();

  const resolvedIndia = resolveSkyPlacePreset('india');
  if (!resolvedIndia) throw new Error('Failed to resolve canonical India timezone preset');
  const canonicalPlace = resolvedIndia.canonical;

  const prisma = new PrismaClient({
    datasources: { db: { url: withConnectionLimit(process.env.DATABASE_URL) } },
  });

  const summary = {
    place: canonicalPlace,
    tzId: resolvedIndia.tzId,
    fromYear,
    toYear,
    sets,
    dryRun,
    cached: 0,
    missing: 0,
    fetched: 0,
    failed: 0,
    abortedReason: null as string | null,
  };

  try {
    const startHealth = await readDbHealth(prisma);
    console.log(
      JSON.stringify({
        event: 'start',
        fromYear,
        toYear,
        sets,
        dryRun,
        pauseMs,
        maxActiveConns,
        maxDbMb,
        canonicalPlace,
        startHealth,
      }),
    );

    if (startHealth.activeConns >= maxActiveConns) {
      summary.abortedReason = `active_conns ${startHealth.activeConns} >= ${maxActiveConns}`;
      console.error(JSON.stringify({ event: 'abort', reason: summary.abortedReason }));
      process.exitCode = 2;
      return;
    }
    if (startHealth.dbSizeMb >= maxDbMb) {
      summary.abortedReason = `db_size_mb ${startHealth.dbSizeMb} >= ${maxDbMb}`;
      console.error(JSON.stringify({ event: 'abort', reason: summary.abortedReason }));
      process.exitCode = 2;
      return;
    }

    if (!dryRun) {
      const seeded = await seedTimezonePlaces(prisma);
      console.log(JSON.stringify({ event: 'seeded_timezone_places', count: seeded }));
    }

    const repo = prismaEphemerisRepo(prisma);
    let writesSinceCheck = 0;

    for (let year = fromYear; year <= toYear; year++) {
      for (const setId of sets) {
        const opts: TransitRangeOptions = {
          from: `${year}-01-01`,
          to: `${year}-12-31`,
          step: 'day',
          planets: PLANET_SETS[setId],
          lunations: true,
          eclipses: true,
        };
        const key = rangeKey(opts, canonicalPlace);
        const existing = await repo.getRange(key);
        if (existing) {
          summary.cached++;
          console.log(JSON.stringify({ event: 'year', year, set: setId, state: 'cached', placeKey: key.placeKey, planetsKey: key.planetsKey }));
          continue;
        }

        if (dryRun) {
          summary.missing++;
          console.log(JSON.stringify({ event: 'year', year, set: setId, state: 'missing', placeKey: key.placeKey, planetsKey: key.planetsKey }));
          continue;
        }

        const health = await readDbHealth(prisma);
        if (health.activeConns >= maxActiveConns) {
          summary.abortedReason = `active_conns ${health.activeConns} >= ${maxActiveConns} before ${year}/${setId}`;
          console.error(JSON.stringify({ event: 'abort', reason: summary.abortedReason }));
          process.exitCode = 2;
          return;
        }
        if (health.dbSizeMb >= maxDbMb) {
          summary.abortedReason = `db_size_mb ${health.dbSizeMb} >= ${maxDbMb} before ${year}/${setId}`;
          console.error(JSON.stringify({ event: 'abort', reason: summary.abortedReason }));
          process.exitCode = 2;
          return;
        }

        const t0 = Date.now();
        try {
          const raw = await fetchWithRetry(`${year}/set-${setId}`, () => fetchSharedSkyRange(canonicalPlace, opts));
          const clean = stripRangeToSky(raw);
          assertZeroNatalKeys(clean);
          const rowsArr = (clean as unknown as { rows?: unknown[] }).rows;
          const dayCount = Array.isArray(rowsArr) ? rowsArr.length : 0;
          if (dayCount < 365) {
            throw new Error(`unexpected daily row count ${dayCount} for ${year}/set-${setId}`);
          }
          const rawBytes = Buffer.byteLength(JSON.stringify(clean), 'utf8');
          await repo.putRange(key, canonicalPlace, { payload: clean, calcVersion: calcVersionOf(clean) });
          summary.fetched++;
          writesSinceCheck++;

          const ms = Date.now() - t0;
          console.log(
            JSON.stringify({
              event: 'year',
              year,
              set: setId,
              state: 'fetched',
              placeKey: key.placeKey,
              days: dayCount,
              rawBytes,
              ms,
              activeConns: health.activeConns,
              dbSizeMb: health.dbSizeMb,
            }),
          );

          await sleep(pauseMs);
          if (writesSinceCheck % 5 === 0) {
            const postHealth = await readDbHealth(prisma);
            console.log(JSON.stringify({ event: 'breather', writesSinceCheck, waitMs: EVERY_FIVE_BREATHER_MS, postHealth }));
            await sleep(EVERY_FIVE_BREATHER_MS);
          }
        } catch (err) {
          summary.failed++;
          console.error(
            JSON.stringify({
              event: 'year',
              year,
              set: setId,
              state: 'failed',
              ms: Date.now() - t0,
              error: String((err as Error)?.message ?? err).slice(0, 300),
            }),
          );
        }
      }
    }

    const endHealth = await readDbHealth(prisma);
    console.log(JSON.stringify({ event: 'done', summary, endHealth }));
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
