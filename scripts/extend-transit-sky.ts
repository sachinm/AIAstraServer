/**
 * Job 1 of 2 (docs/reading-engine/35): extend the SHARED transit sky for a place. Whole calendar years, no person, stored
 * once and read by every user. Replaces the per-user `build-transit-charts.ts`.
 *
 *   npx tsx scripts/extend-transit-sky.ts --place sanjose|india|in-ist|pune|delhi|<lat>,<lon>,<tz> --from 2026-01-01 --to 2028-12-31 [--step month|day] [--planets slow|all] [--dry-run]
 *
 * --step day is limited by the engine to about 2 years per call; the job asks one calendar year at a time.
 * Always run --dry-run first: it reads the cache and calls nothing.
 */
import 'dotenv/config';
import type { AtPlace } from '../src/reading/chartData/place.js';
import { RANGE_PLANETS, type RangePlanet } from '../src/reading/chartData/transitRange.js';
import { extendSharedSky, formatReport, type SkyStep } from '../src/reading/transits/skyJobs.js';
import { resolveSkyPlacePreset } from '../src/reading/transits/timezoneMap.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function placeArg(v: string | undefined): AtPlace {
  if (!v) throw new Error('--place is required (sanjose, india, in-ist, pune, delhi or lat,lon,tz)');
  const resolved = resolveSkyPlacePreset(v);
  if (resolved) return resolved.canonical;
  throw new Error(`--place ${v}: expected a preset (sanjose, india, in-ist, pune, delhi) or lat,lon,tz`);
}

function planetsArg(v: string | undefined): RangePlanet[] | undefined {
  if (!v || v === 'slow') return undefined;
  if (v === 'all') return [...RANGE_PLANETS];
  throw new Error(`--planets ${v}: expected 'slow' or 'all'`);
}

async function main(): Promise<void> {
  const from = arg('from');
  const to = arg('to');
  if (!from || !to) throw new Error('--from and --to are required (YYYY-MM-DD)');
  const step = (arg('step') ?? 'month') as SkyStep;
  if (step !== 'month' && step !== 'day') throw new Error("--step must be 'month' or 'day'");
  const planets = planetsArg(arg('planets'));
  const report = await extendSharedSky(placeArg(arg('place')), { from, to, step, planets, dryRun: process.argv.includes('--dry-run') });
  console.log(formatReport(`shared sky ${arg('place')} ${step}${planets ? ' (all 9)' : ''}`, report));
  const { prisma } = await import('../src/lib/prisma.js');
  await prisma.$disconnect();
  if (report.chunks.some((c) => c.state === 'failed')) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
