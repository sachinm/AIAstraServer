/**
 * PersonalTimingPack builder & cross-Lambda cache (`lucky.personal_pack`).
 * Strips ALL PII (no names, emails, exact DOB/TOB, birth place, or raw coordinates),
 * sanitizes Lagna/houses when birthTimeCertainty !== 'exact', and deterministically
 * pads `stablePrefix` (`parts[0]`) to >= 1,024 tokens for Gemini explicit prefix caching.
 */
import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { informIndividualCacheUsed } from '../llm/cacheSweep.js';
import { NOT_A_READING_FACT } from '../../profile/facts.js';
import { abhijitHolds, beginnings, RESTRAINT, restraints, ruling } from '../luckyTimes/rules.js';
import { scenarioById } from '../luckyTimes/scenarios.js';
import { sanitizePersonalDay } from '../luckyTimes/service.js';
import { HOUSE_OF_LIFE, karanaMeaning, rashiFull, starMeaning, starName, tithiMeaning, yogaMeaning } from '../luckyTimes/significance.js';
import { rangeOf, toMin, unwrapParts, type DayRow, type PersonalDay } from '../luckyTimes/windows.js';
import {
  HAPPY_HOURS_PACK_TECHNIQUE,
  type BirthTimeCertainty,
  type DashaSummary,
  type PersonalTimingPack,
} from './types.js';

const PACK_VERSION = 'happy-pack.v1';
const MIN_PREFIX_TOKENS = 1024;

export const approxTokens = (s: string): number => Math.ceil(s.length / 3.6);

const clock12 = (min: number): string => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

const addDaysIso = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Scrubs raw coordinates or email-like strings from placeLabel if ever accidentally passed. */
function safePlaceLabel(raw: string): string {
  const cleaned = raw
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '')
    .replace(/-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g, '')
    .trim();
  return cleaned || 'Local area';
}

const SAFE_FACT_KEYS = new Set([
  'work.status',
  'work.level',
  'love.status',
  'family.children',
  'self.focus',
  'birth.time_certainty',
  'happy.week_focus',
  'happy.followup_opt_out',
]);

const CLASSICAL_RULE_LEDGER: readonly string[] = [
  'RULE 1 (Absolute): Rahu Kaal forbids all new beginnings. Never offer or recommend a start inside Rahu Kaal (by custom across India).',
  'RULE 2 (New Moon): Amavasya forbids all auspicious beginnings; it suits offerings to ancestors, charity, worship, and quiet reflection (Muhurta Chintamani, ch. 1, v. 34).',
  'RULE 3 (Full Moon & Vishti): On Purnima, auspicious beginnings wait until Bhadra (Vishti Karana) has ended. Yamaganda, Gulika Kaal, Dur Muhurta, and Varjyam are avoided inside their spans.',
  'RULE 4 (Tithi & Yoga Gates): Rikta Tithis (4, 9, 14), Vyatipata Yoga, and Vaidhriti Yoga forbid new beginnings while they run (Muhurta Chintamani, ch. 1, vv. 4, 34-35).',
  'RULE 5 (Personal Moon & Star): Chandrashtama (Chandra 8th from natal Rashi) and Adverse Tara (Vipat, Pratyak, Naidhana) restrain new beginnings in strict mode (B.V. Raman, Muhurta).',
  'RULE 6 (Favourable Openings): Abhijit Muhurta (8th of 15 day muhurtas, not taken on Wednesday), Amrit Kalam, Brahma Muhurta (pre-dawn study/worship), and Shubh/Labh/Amrit Choghadiya are cut strictly by every active restraint.',
  'RULE 7 (Presentation): Traditional names lead (Abhijit Muhurta, Rahu Kaal, Gulika Kaal). Never invent clocks or dates outside tool outputs. Never state percentage scores, weather metaphors, or internal engine names.',
];

function renderDayLine(
  entry: { date: string; row: DayRow; personal?: PersonalDay },
  certainty: BirthTimeCertainty,
): string {
  const { date, row } = entry;
  const personal = sanitizePersonalDay(entry.personal, certainty);
  const at = row.at_sunrise ?? row.panchanga_at_noon ?? {};
  const tithi = at.tithi?.number ? tithiMeaning(at.tithi.number).name : 'Unknown';
  const star = at.nakshatra?.number ? starName(at.nakshatra.number) : 'Unknown';
  const yoga = at.yoga?.number ? yogaMeaning(at.yoga.number).name : (at.yoga?.name ?? 'Unknown');
  const karana = at.karana?.number ? karanaMeaning(at.karana.number).name : (at.karana?.name ?? 'Unknown');
  const sr = Number.isFinite(toMin(row.sunrise)) ? clock12(toMin(row.sunrise)) : '?';
  const ss = Number.isFinite(toMin(row.sunset)) ? clock12(toMin(row.sunset)) : '?';
  const rk = rangeOf(row.rahu_kalam);
  const rkTxt = rk ? `${clock12(rk.from)}-${clock12(rk.to)}` : 'none';
  const abh = abhijitHolds(row) ? rangeOf(row.abhijit) : null;
  const abhTxt = abh ? `${clock12(abh.from)}-${clock12(abh.to)}` : 'not taken';
  const r = ruling(row, personal, clock12);
  const heldNames = [...new Set(restraints(row, personal).map((x) => RESTRAINT[x.kind].name))].join(', ') || 'none';
  const openWindows = beginnings(row, personal)
    .slice(0, 4)
    .map((b) => `${b.name} ${clock12(b.from)}-${clock12(b.to)}`)
    .join('; ') || 'none';

  let personalTxt = 'personal=none';
  if (personal) {
    const parts: string[] = [];
    if (personal.chandra_bala?.house_from_moon) {
      parts.push(`ChandraH=${personal.chandra_bala.house_from_moon}(good=${String(personal.chandra_bala.good ?? null)})`);
    }
    if (personal.tara?.name) {
      parts.push(`Tara=${personal.tara.name}(good=${String(personal.tara.good ?? null)})`);
    }
    if (certainty === 'exact' && personal.houses?.Mo?.lagna) {
      parts.push(`MoonFromLagna=H${personal.houses.Mo.lagna}`);
    }
    if (parts.length) personalTxt = parts.join(' ');
  }

  return `${date} (${row.weekday ?? ''}): SR=${sr} SS=${ss} | Tithi=${tithi} Star=${star} Yoga=${yoga} Karana=${karana} | RK=${rkTxt} Abhijit=${abhTxt} | Restraints=[${heldNames}] | Open=[${openWindows}] | Ruling=${r.verdict}:${r.line} | ${personalTxt}`;
}

function renderDetailedDaySpans(entry: { date: string; row: DayRow }): string[] {
  const lines: string[] = [];
  const chog = unwrapParts(entry.row.choghadiya)
    .map(({ from, to, part }) => `${part.name ?? 'Choghadiya'} ${clock12(from)}-${clock12(to)}`)
    .join(', ');
  if (chog) lines.push(`${entry.date} Choghadiya: ${chog}`);
  const horas = unwrapParts(entry.row.horas)
    .map(({ from, to, part }) => `${part.lord ?? 'Hora'} ${clock12(from)}-${clock12(to)}`)
    .join(', ');
  if (horas) lines.push(`${entry.date} Horas: ${horas}`);
  return lines;
}

export function buildPersonalTimingPack(args: {
  userId: string;
  kundliId?: string | null;
  placeLabel: string;
  tzName: string;
  today: string;
  days: Array<{ date: string; row: DayRow; personal?: PersonalDay }>;
  dasha?: DashaSummary | null;
  birthTimeCertainty: BirthTimeCertainty;
  facts: Record<string, string>;
  declinedTopics: string[];
  picks: string[];
  pastOutcomes: string[];
}): PersonalTimingPack {
  const placeLabel = safePlaceLabel(args.placeLabel);
  const certainty = args.birthTimeCertainty;

  const factsSummary = Object.entries(args.facts)
    .filter(([k, v]) => SAFE_FACT_KEYS.has(k) && !NOT_A_READING_FACT.has(k) && v && v !== 'declined')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);

  const picksSummary = [...new Set(args.picks)]
    .map((id) => {
      const s = scenarioById(id);
      return s ? `${s.id} (${s.label})` : id;
    })
    .sort();

  const sanitizedDays = args.days
    .slice(0, 14)
    .map((d) => ({ date: d.date, row: d.row, personal: sanitizePersonalDay(d.personal, certainty) }));

  // Build natal summary strictly respecting birthTimeCertainty and without PII.
  const firstPersonal = sanitizedDays.find((d) => d.personal?.natal)?.personal;
  const natalSummaryLines: string[] = [`BirthTimeCertainty: ${certainty}`];
  if (firstPersonal?.natal) {
    const n = firstPersonal.natal;
    if (typeof n.moon_sign_index === 'number') {
      natalSummaryLines.push(`NatalRashi: ${rashiFull(n.moon_sign_index)}`);
    }
    if (typeof n.moon_star_number === 'number' && n.moon_star_number >= 1) {
      natalSummaryLines.push(`NatalStar: ${starName(n.moon_star_number)}`);
    }
    if (certainty === 'exact' && typeof n.lagna_sign_index === 'number') {
      natalSummaryLines.push(`NatalLagna: ${rashiFull(n.lagna_sign_index)}`);
    } else if (certainty !== 'exact') {
      natalSummaryLines.push('NatalLagna: withheld (birth time uncertain/approximate; Lagna and houses omitted)');
    }
    if (typeof n.sun_sign_index === 'number') {
      natalSummaryLines.push(`NatalSurya: ${rashiFull(n.sun_sign_index)}`);
    }
  }
  if (args.dasha?.line) {
    natalSummaryLines.push(`RunningDasha: ${args.dasha.line}`);
  }

  const sections: string[] = [
    `PERSONAL TIMING PACK (${PACK_VERSION})`,
    `Place: ${placeLabel} | Timezone: ${args.tzName} | RunningHinduToday: ${args.today} | DaysCovered: ${sanitizedDays.length}`,
    '--- NATAL & DASHA CONTEXT (PII-FREE) ---',
    ...natalSummaryLines,
    '--- PERSON CONTEXT ---',
    `Facts: ${factsSummary.length ? factsSummary.join('; ') : 'none'}`,
    `SankalpaPicks: ${picksSummary.length ? picksSummary.join('; ') : 'none'}`,
    `PastOutcomes: ${args.pastOutcomes.length ? args.pastOutcomes.join('; ') : 'none'}`,
    `DeclinedTopics: ${args.declinedTopics.length ? args.declinedTopics.join(', ') : 'none'}`,
    '--- CLASSICAL HIERARCHY ---',
    ...CLASSICAL_RULE_LEDGER,
    '--- PANCHANG LEDGER ---',
    ...sanitizedDays.map((d) => renderDayLine(d, certainty)),
  ];

  // Deterministically enrich with Choghadiya/Hora spans and house glossary from allowed rows until >= 1,024 tokens.
  let prefix = sections.join('\n');
  if (approxTokens(prefix) < MIN_PREFIX_TOKENS) {
    const extra: string[] = ['--- HOURLY CHOGHADIYA & HORA LEDGER ---'];
    for (const d of sanitizedDays) {
      for (const line of renderDetailedDaySpans(d)) {
        extra.push(line);
        if (approxTokens(`${prefix}\n${extra.join('\n')}`) >= MIN_PREFIX_TOKENS) break;
      }
      if (approxTokens(`${prefix}\n${extra.join('\n')}`) >= MIN_PREFIX_TOKENS) break;
    }
    prefix = `${prefix}\n${extra.join('\n')}`;
  }

  if (approxTokens(prefix) < MIN_PREFIX_TOKENS) {
    const houseGlossary = HOUSE_OF_LIFE.map((life, idx) => `Bhava ${idx + 1}: ${life}`).join(' | ');
    const scenarioGlossary = [
      'work.sign_contract (Sign a contract: Bhadra/Purna tithi, Dhruva star, Guru/Budha hora)',
      'work.send_resume (Send a resume: Bhadra/Nanda tithi, Kshipra/Chara star)',
      'work.interview (Interview or pitch: Jaya/Bhadra tithi, Kshipra/Mridu star)',
      'work.start_project (Start a project: Bhadra/Nanda tithi, Kshipra/Dhruva star)',
      'money.invest_buy (Invest or buy: Bhadra/Purna tithi, Dhruva star, Guru/Budha hora)',
      'travel.set_out (Set out on a journey: Bhadra/Nanda tithi, Chara/Kshipra star)',
      'study.exam_submit (Exam or submit: Jaya/Purna tithi, Kshipra star, Budha/Guru hora)',
      'home.start_routine (Start a routine: Bhadra tithi, Dhruva/Kshipra star, Brahma Muhurta)',
    ].join('\n');
    prefix = [
      prefix,
      '--- CLASSICAL HOUSE & SCENARIO REFERENCE ---',
      houseGlossary,
      scenarioGlossary,
      '--- TARA & CHANDRA BALA REFERENCE ---',
      'Tara Bala sequence: Janma (familiar), Sampat (gain), Vipat (danger - avoid), Kshema (safety), Pratyak (obstacles - avoid), Sadhana (accomplishment), Naidhana (adverse - avoid), Mitra (friendship), Parama Mitra (great friendship).',
      'Chandra Bala: Chandra in houses 1, 3, 6, 7, 10, 11 from natal Rashi is favourable; 8th house is Chandrashtama (avoid new beginnings); houses 2, 4, 5, 9, 12 are middling.',
    ].join('\n');
  }

  if (approxTokens(prefix) < MIN_PREFIX_TOKENS) {
    const tithiRef = Array.from({ length: 15 }, (_, idx) => {
      const m = tithiMeaning(idx + 1);
      return `${m.name}: ${m.favours || m.forbids || m.gloss}`;
    }).join(' | ');
    const starRef = Array.from({ length: 27 }, (_, idx) => {
      const m = starMeaning(idx + 1);
      return `${m.name}: ${m.favours || m.forbids || m.gloss}`;
    }).join(' | ');
    prefix = [
      prefix,
      '--- CLASSICAL TITHI & NAKSHATRA REFERENCE ---',
      `Tithis: ${tithiRef}`,
      `Nakshatras: ${starRef}`,
    ].join('\n');
  }
  const prefixHash = createHash('sha256').update(prefix).digest('hex').slice(0, 24);
  const estimatedPrefixTokens = approxTokens(prefix);

  return {
    version: PACK_VERSION,
    placeLabel,
    tzName: args.tzName,
    today: args.today,
    daysCovered: sanitizedDays.length,
    stablePrefix: prefix,
    prefixHash,
    estimatedPrefixTokens,
    declinedTopics: [...args.declinedTopics],
    factsSummary,
    pastOutcomesSummary: [...args.pastOutcomes],
  };
}

type OptionalPrisma = PrismaClient & {
  personFact?: {
    findMany?: (args: Record<string, unknown>) => Promise<Array<{ key: string; value: string; confirmed_at?: Date | null }>>;
  };
  declinedTopic?: {
    findMany?: (args: Record<string, unknown>) => Promise<Array<{ id: string; label?: string }>>;
  };
  luckyScenarioPick?: {
    findMany?: (args: Record<string, unknown>) => Promise<Array<{ scenario_id: string; shown?: boolean }>>;
  };
  lifeEvent?: {
    findMany?: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
  };
  techniqueOutput?: {
    findUnique?: (args: { where: { cache_key: string } }) => Promise<{
      cache_key: string;
      valid_to: Date | string | null;
      output: unknown;
    } | null>;
    upsert?: (args: Record<string, unknown>) => Promise<unknown>;
    updateMany?: (args: Record<string, unknown>) => Promise<unknown>;
  };
};

export async function loadOrBuildTimingPack(
  prisma: PrismaClient,
  args: {
    userId: string;
    kundliId?: string | null;
    placeLabel: string;
    tzName: string;
    today: string;
    days: Array<{ date: string; row: DayRow; personal?: PersonalDay }>;
    dasha?: DashaSummary | null;
    birthTimeCertainty: BirthTimeCertainty;
  },
): Promise<PersonalTimingPack> {
  const db = prisma as OptionalPrisma;

  const [factRows, declinedRows, pickRows, lifeRows] = await Promise.all([
    db.personFact?.findMany?.({ where: { user_id: args.userId } }).catch(() => []) ?? Promise.resolve([]),
    db.declinedTopic?.findMany?.({ where: { enabled: true } }).catch(() => []) ?? Promise.resolve([]),
    db.luckyScenarioPick?.findMany?.({ where: { user_id: args.userId, shown: true } }).catch(() => []) ??
      Promise.resolve([]),
    db.lifeEvent?.findMany?.({ where: { user_id: args.userId, category: 'muhurta_beginning' } }).catch(() => []) ??
      Promise.resolve([]),
  ]);

  const facts: Record<string, string> = {};
  for (const f of factRows) {
    if (f?.key && f.confirmed_at && f.value !== 'declined') facts[f.key] = f.value;
  }

  const declinedTopics = declinedRows.map((d) => d.label || d.id).filter(Boolean);
  const picks = pickRows.filter((p) => p.shown !== false && scenarioById(p.scenario_id)).map((p) => p.scenario_id);
  const pastOutcomes: string[] = [];
  for (const ev of lifeRows) {
    if (ev.user_id !== args.userId) continue;
    const attrs = (ev.attributes ?? {}) as Record<string, unknown>;
    if (!attrs.outcome || attrs.outcome === 'pending') continue;
    const d = ev.date instanceof Date ? ev.date.toISOString().slice(0, 10) : String(ev.date ?? '').slice(0, 10);
    const label = typeof attrs.actLabel === 'string' ? attrs.actLabel : String(attrs.act ?? 'beginning');
    const win = typeof attrs.windowName === 'string' ? attrs.windowName : 'window';
    pastOutcomes.push(`${d}: ${label} in ${win} -> ${String(attrs.outcome)}`);
  }

  const sigHash = createHash('sha256')
    .update(
      JSON.stringify({
        placeLabel: safePlaceLabel(args.placeLabel),
        tzName: args.tzName,
        today: args.today,
        dates: args.days.map((d) => d.date),
        dasha: args.dasha?.line ?? null,
        certainty: args.birthTimeCertainty,
        facts,
        picks,
        pastOutcomes,
        declinedTopics,
      }),
    )
    .digest('hex')
    .slice(0, 20);

  const cacheKey = args.kundliId ? `${HAPPY_HOURS_PACK_TECHNIQUE}:${args.kundliId}:${args.today}:${sigHash}` : null;
  const now = new Date();

  if (cacheKey && db.techniqueOutput?.findUnique) {
    try {
      const hit = await db.techniqueOutput.findUnique({ where: { cache_key: cacheKey } });
      const validTo = hit?.valid_to ? new Date(hit.valid_to) : null;
      if (hit?.output && (!validTo || validTo.getTime() > now.getTime())) {
        void db.techniqueOutput
          .updateMany?.({
            where: { cache_key: cacheKey },
            data: { hit_count: { increment: 1 }, last_hit_at: now },
          })
          .catch(() => undefined);
        informIndividualCacheUsed({ userId: args.userId, kundliId: args.kundliId ?? null }, { prisma });
        return hit.output as unknown as PersonalTimingPack;
      }
    } catch {
      // fall through to deterministic rebuild
    }
  }

  const startedAt = Date.now();
  const pack = buildPersonalTimingPack({
    ...args,
    facts,
    declinedTopics,
    picks,
    pastOutcomes,
  });
  const madeMs = Math.max(0, Date.now() - startedAt);

  if (cacheKey && args.kundliId && db.techniqueOutput?.upsert) {
    const validFrom = new Date(`${args.today}T00:00:00Z`);
    const validTo = new Date(`${addDaysIso(args.today, 1)}T00:00:00Z`);
    try {
      await db.techniqueOutput.upsert({
        where: { cache_key: cacheKey },
        create: {
          cache_key: cacheKey,
          technique_id: HAPPY_HOURS_PACK_TECHNIQUE,
          kundli_id: args.kundliId,
          digest_version: PACK_VERSION,
          freshness: 'daily',
          valid_from: validFrom,
          valid_to: validTo,
          output: pack as unknown as object,
          output_schema: 'personal_pack.v1',
          made_by_agent: null,
          made_ms: madeMs,
        },
        update: {
          valid_from: validFrom,
          valid_to: validTo,
          output: pack as unknown as object,
          made_ms: madeMs,
        },
      });
      informIndividualCacheUsed({ userId: args.userId, kundliId: args.kundliId }, { prisma });
    } catch {
      // never fail caller on cache write
    }
  }

  return pack;
}
