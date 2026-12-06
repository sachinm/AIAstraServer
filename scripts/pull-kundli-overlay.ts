/**
 * Job 2 of 2 (docs/reading-engine/35): pull ONE kundli's own transit answer (`kind=range`: houses from lagna and Moon;
 * `kind=contacts`: exact natal-degree contacts including GL/SL) over whole calendar years and store it once per kundli
 * and span. Run it for a new kundli, or when a span is needed that is not stored. It is never run for every user.
 *
 *   npx tsx scripts/pull-kundli-overlay.ts --kundli <kundliId> --from 2028-01-01 --to 2031-12-31 [--kind range|contacts] [--step month|day] [--planets all|Su,Mo,...] [--orb 2] [--special-points GL,SL] [--chunk-years 2] [--refresh] [--dry-run]
 */
import 'dotenv/config';
import { CONTACT_PLANETS, CONTACT_SPECIAL_POINTS, type ContactPlanet, type ContactSpecialPoint } from '../src/reading/chartData/transitContacts.js';
import { RANGE_PLANETS, type RangePlanet } from '../src/reading/chartData/transitRange.js';
import { formatReport, pullKundliContacts, pullKundliOverlay } from '../src/reading/transits/skyJobs.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function parsePlanets<T extends string>(raw: string | undefined, allowed: readonly T[]): T[] | undefined {
  if (!raw) return undefined;
  if (raw.trim().toLowerCase() === 'all') return [...allowed];
  const allowSet = new Set<string>(allowed);
  const out = raw.split(',').map((s) => s.trim()).filter(Boolean);
  for (const p of out) {
    if (!allowSet.has(p)) throw new Error(`Unknown planet code '${p}'; allowed: ${allowed.join(',')}`);
  }
  return out as T[];
}

function parseSpecialPoints(raw: string | undefined): ContactSpecialPoint[] | undefined {
  if (raw === undefined) return undefined;
  if (raw.trim() === '' || raw.trim().toLowerCase() === 'none') return [];
  const allowSet = new Set<string>(CONTACT_SPECIAL_POINTS);
  const out = raw.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  for (const sp of out) {
    if (!allowSet.has(sp)) throw new Error(`Unknown special point '${sp}'; allowed: ${CONTACT_SPECIAL_POINTS.join(',')}`);
  }
  return out as ContactSpecialPoint[];
}

async function main(): Promise<void> {
  const kundli = arg('kundli');
  const from = arg('from');
  const to = arg('to');
  if (!kundli || !from || !to) throw new Error('--kundli, --from and --to are required');
  const kind = (arg('kind') ?? 'range') as 'range' | 'contacts';
  if (kind !== 'range' && kind !== 'contacts') throw new Error("--kind must be 'range' or 'contacts'");
  const dryRun = process.argv.includes('--dry-run');
  const forceRefresh = process.argv.includes('--refresh');

  let report;
  if (kind === 'contacts') {
    const planets = parsePlanets<ContactPlanet>(arg('planets'), CONTACT_PLANETS);
    const orbRaw = arg('orb');
    const orb = orbRaw !== undefined ? Number(orbRaw) : undefined;
    const specialPoints = parseSpecialPoints(arg('special-points'));
    const chunkRaw = arg('chunk-years');
    const chunkYears = chunkRaw !== undefined ? Number(chunkRaw) : undefined;
    report = await pullKundliContacts(kundli, { from, to, planets, orb, specialPoints, chunkYears, dryRun, forceRefresh });
    console.log(formatReport(`contacts ${kundli.slice(0, 8)}`, report));
  } else {
    const step = (arg('step') ?? 'month') as 'month' | 'day';
    if (step !== 'month' && step !== 'day') throw new Error("--step must be 'month' or 'day'");
    const planets = parsePlanets<RangePlanet>(arg('planets'), RANGE_PLANETS);
    report = await pullKundliOverlay(kundli, { from, to, step, planets, dryRun, forceRefresh });
    console.log(formatReport(`overlay ${kundli.slice(0, 8)} ${step}`, report));
  }
  const { prisma } = await import('../src/lib/prisma.js');
  await prisma.$disconnect();
  if (report.chunks.some((c) => c.state === 'failed')) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
