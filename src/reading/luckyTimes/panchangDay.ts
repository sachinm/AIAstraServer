/**
 * The pages of the person's own Panchang (docs/happy-hours/02 §3, §4): one Hindu day, or thirty. Read from the stored day
 * row of their place and their stored daily overlay; the rules are in rules.ts and the words in significance.ts.
 */
import { withAgentRun } from '../../agents/registry.js';
import { buildForYourDay } from '../happyHours/forYourDay.js';
import { getPendingFollowUp } from '../happyHours/beginnings.js';
import type { BirthTimeCertainty, DashaSummary, ForYourDayBlock, PendingFollowUp } from '../happyHours/types.js';
import { dayTablePlaceKey, placeByKey, type DayTablePlace } from './places.js';
import { abhijitHolds, beginnings, dayRestraints, RESTRAINT, restraints, ruling, tithisOf, type Favour, type Ruling } from './rules.js';
import {
  addDays,
  certaintyNoteFor,
  personalDays,
  placeKeyToPreset,
  pullDayTables,
  resolveBirthCertainty,
  resolveMoonBoundary,
  sanitizePersonalDay,
  type LuckyDeps,
  type MoonBoundary,
} from './service.js';
import { HOUSE_OF_LIFE, karanaMeaning, rashiFull, rashiName, solarMonthNote, starMeaning, starName, tithiMeaning, varaMeaning, yogaMeaning, type Meaning } from './significance.js';
import { localMinutes, rangeOf, toMin, unwrapParts, type DayRow, type HinduDate, type LimbAtNoon, type NatalSigns, type PersonalDay } from './windows.js';

export { resolveBirthCertainty, sanitizePersonalDay };

export const MONTH_DAYS = 30;
/** the most days one request may ask for; the page asks three times for its thirty days */
export const MONTH_CHUNK = 10;

export interface Limb extends Meaning {
  limb: 'tithi' | 'nakshatra' | 'yoga' | 'karana' | 'vara';
  from: number | null;
  to: number | null;
  /** the next one in the same day, when the limb changes before the next sunrise */
  then: string | null;
}
export interface Timing {
  key: string;
  name: string;
  how: string;
  shubh: boolean;
  from: number;
  to: number;
  /** why a shubh time does not hold today, by a higher rule */
  held: string | null;
}
export interface Part {
  name: string;
  note: string;
  shubh: boolean | null;
  from: number;
  to: number;
  night: boolean;
}
export interface ForYou {
  rashi: string | null;
  lagna: string | null;
  surya: string | null;
  star: string | null;
  chandraBala: { house: number; line: string; good: boolean | null } | null;
  tara: { name: string; line: string; good: boolean | null } | null;
  houses: Array<{ from: 'Lagna' | 'Chandra' | 'Surya'; house: number; life: string }>;
  dasha?: DashaSummary | null;
  birthTimeCertainty?: BirthTimeCertainty;
  certaintyNote?: string | null;
}
export interface PanchangDay {
  date: string;
  weekday: string;
  /** minutes from this date's midnight, past 1440 after midnight; null unless the day is running now */
  nowMin: number | null;
  sunrise: number;
  sunset: number;
  nextSunrise: number;
  moonrise: number | null;
  moonset: number | null;
  hinduDate: HinduDate | null;
  suryaRashi: string | null;
  chandraRashi: string | null;
  monthNote: string | null;
  dishaShool: string | null;
  limbs: Limb[];
  ruling: Ruling;
  begin: Favour[];
  timings: Timing[];
  choghadiya: Part[];
  horas: Part[];
  muhurtas: Part[];
  forYou: ForYou | null;
}
export type DayResult =
  | { status: 'no_place' | 'not_ready' }
  | {
      status: 'ok';
      place: string;
      today: string;
      day: PanchangDay;
      forYourDay?: ForYourDayBlock;
      pendingFollowUp?: PendingFollowUp | null;
    };

export const clock12 = (min: number): string => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

const mins = (h: number | undefined): number | null => (typeof h === 'number' ? Math.round(h * 60) : null);
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

const TARA: Record<string, string> = {
  Janma: 'your own birth star: intense, keep to what is familiar', Sampat: 'wealth and gain', Vipat: 'danger: hold back', Kshema: 'safety and comfort',
  Pratyak: 'obstacles: hold back', Sadhana: 'accomplishment', Naidhana: 'the most adverse: begin nothing', Mitra: 'friendship', 'Parama Mitra': 'great friendship',
};

const DASHA_GRAHA: Record<string, string> = {
  Sun: 'Surya',
  Moon: 'Chandra',
  Mars: 'Mangala',
  Mercury: 'Budha',
  Jupiter: 'Guru',
  Venus: 'Shukra',
  Saturn: 'Shani',
  Rahu: 'Rahu',
  Ketu: 'Ketu',
  Su: 'Surya',
  Mo: 'Chandra',
  Ma: 'Mangala',
  Me: 'Budha',
  Ju: 'Guru',
  Ve: 'Shukra',
  Sa: 'Shani',
  Ra: 'Rahu',
  Ke: 'Ketu',
};

export function formatDashaSummary(lords: readonly string[] | null | undefined): DashaSummary | null {
  if (!lords?.length) return null;
  const clean = lords.map((l) => l.trim()).filter(Boolean);
  if (!clean.length) return null;
  const name = (l: string) => DASHA_GRAHA[l] ?? l;
  const parts: string[] = [`${name(clean[0]!)} Mahadasha`];
  if (clean[1]) parts.push(`${name(clean[1]!)} Antardasha`);
  return { lords: clean, line: parts.join(' · ') };
}

export function forYou(
  p: PersonalDay | undefined,
  opts?: {
    dasha?: DashaSummary | null;
    birthTimeCertainty?: BirthTimeCertainty;
    moonBoundary?: MoonBoundary | null;
  },
): ForYou | null {
  const certainty: BirthTimeCertainty = opts?.birthTimeCertainty ?? 'exact';
  const clean = sanitizePersonalDay(p, certainty, opts?.moonBoundary);
  const natal: NatalSigns | null | undefined = clean?.natal;
  const moon = clean?.houses?.Mo;
  const h = clean?.chandra_bala?.house_from_moon ?? null;
  if (certainty === 'exact' && (!natal || !moon || !h)) return null;
  if (!natal && !moon && !h && !clean?.tara) return null;

  const good = clean?.chandra_bala?.good ?? null;
  const tara = clean?.tara?.name ?? '';
  const house = (from: ForYou['houses'][number]['from'], n: number) => ({ from, house: n, life: HOUSE_OF_LIFE[n - 1]! });
  const houses: ForYou['houses'] = [];
  if (certainty === 'exact' && typeof moon?.lagna === 'number' && moon.lagna >= 1 && moon.lagna <= 12) {
    houses.push(house('Lagna', moon.lagna));
  }
  if (typeof moon?.moon === 'number' && moon.moon >= 1 && moon.moon <= 12) {
    houses.push(house('Chandra', moon.moon));
  }
  if (typeof moon?.sun === 'number' && moon.sun >= 1 && moon.sun <= 12) {
    houses.push(house('Surya', moon.sun));
  }
  return {
    rashi: typeof natal?.moon_sign_index === 'number' ? rashiFull(natal.moon_sign_index) : null,
    lagna: certainty === 'exact' && typeof natal?.lagna_sign_index === 'number' ? rashiFull(natal.lagna_sign_index) : null,
    surya: typeof natal?.sun_sign_index === 'number' ? rashiFull(natal.sun_sign_index) : null,
    star: typeof natal?.moon_star_number === 'number' && natal.moon_star_number >= 1 ? starName(natal.moon_star_number) : null,
    chandraBala: h
      ? {
          house: h,
          good,
          line: h === 8 ? 'Chandra is 8th from your Rashi: Chandrashtama. Begin nothing new.' : `Chandra is ${h === 1 ? 'in your own Rashi' : `${ordinal(h)} from your Rashi`}: Chandra Bala is ${good === true ? 'good' : good === false ? 'weak' : 'middling'}.`,
        }
      : null,
    tara: tara ? { name: tara, good: clean?.tara?.good ?? null, line: `${tara} Tara, ${TARA[tara] ?? ''}.` } : null,
    houses,
    dasha: opts?.dasha ?? null,
    birthTimeCertainty: certainty,
    certaintyNote: certaintyNoteFor(certainty, opts?.moonBoundary),
  };
}

const HORA_NOTE: Record<string, [string, boolean]> = {
  Sun: ['Officials and authority', false], Moon: ['Home and gentle matters', true], Mars: ['Courage; not for soft matters', false], Mercury: ['Trade, writing, learning', true],
  Jupiter: ['Learning, worship, agreements', true], Venus: ['The arts, love, beauty', true], Saturn: ['Patient labour', false],
};
const GRAHA: Record<string, string> = { Sun: 'Surya', Moon: 'Chandra', Mars: 'Mangala', Mercury: 'Budha', Jupiter: 'Guru', Venus: 'Shukra', Saturn: 'Shani' };
const CHOGHADIYA_NOTE: Record<string, string> = { Amrit: 'All good work', Shubh: 'Worship and ceremony', Labh: 'Trade and learning', Char: 'Travel and movement', Rog: 'Avoid: discord and illness', Kaal: 'Avoid: loss', Udveg: 'Avoid: unease' };

function limb(kind: Limb['limb'], x: LimbAtNoon | undefined, all: LimbAtNoon[], meaning: (n: number) => Meaning, until: number): Limb | null {
  if (!x?.number) return null;
  const next = all.find((y) => (y.start_hours ?? -99) * 60 >= (x.end_hours ?? 99) * 60 - 1 && (y.start_hours ?? 99) * 60 < until);
  return { limb: kind, ...meaning(x.number), from: mins(x.start_hours), to: mins(x.end_hours), then: next?.number ? meaning(next.number).name : null };
}

export function buildDay(
  row: DayRow,
  personal: PersonalDay | undefined,
  nowMin: number | null,
  opts?: {
    dasha?: DashaSummary | null;
    birthTimeCertainty?: BirthTimeCertainty;
    moonBoundary?: MoonBoundary | null;
  },
): PanchangDay {
  const certainty: BirthTimeCertainty = opts?.birthTimeCertainty ?? 'exact';
  const cleanPersonal = sanitizePersonalDay(personal, certainty, opts?.moonBoundary);
  const sunrise = toMin(row.sunrise);
  const sunset = toMin(row.sunset);
  const nextSunrise = row.next_sunrise ? toMin(row.next_sunrise) : sunrise + 1440;
  const at = row.at_sunrise ?? row.panchanga_at_noon ?? {};
  const karanas = row.karanas ?? [];
  const karana = row.at_sunrise?.karana ?? karanas.find((k) => (k.start_hours ?? 0) * 60 <= sunrise && (k.end_hours ?? 0) * 60 > sunrise) ?? row.panchanga_at_noon?.karana;
  const vara = varaMeaning(row.weekday ?? '');
  const limbs = [
    limb('tithi', at.tithi, tithisOf(row), tithiMeaning, nextSunrise),
    limb('nakshatra', at.nakshatra, row.nakshatras ?? [], starMeaning, nextSunrise),
    limb('yoga', at.yoga, row.yogas ?? [], yogaMeaning, nextSunrise),
    limb('karana', karana, karanas, karanaMeaning, nextSunrise),
    vara ? ({ limb: 'vara', ...vara, from: Math.round(sunrise), to: Math.round(nextSunrise), then: null } as Limb) : null,
  ].filter((x): x is Limb => x !== null);

  const held = restraints(row, cleanPersonal);
  const timings: Timing[] = [];
  const add = (key: string, name: string, how: string, shubh: boolean, s: { start: unknown; end: unknown } | undefined, blocked: string | null = null) => {
    const r = rangeOf(s as never);
    if (r) timings.push({ key, name, how, shubh, from: Math.round(r.from), to: Math.round(r.to), held: blocked });
  };
  /** the highest rule covering most of a favourable time */
  const over = (s: { start: unknown; end: unknown } | undefined): string | null => {
    const r = rangeOf(s as never);
    if (!r) return null;
    const by = held.find((h) => Math.min(h.to, r.to) - Math.max(h.from, r.from) > (r.to - r.from) / 2);
    return by ? `Held back by ${RESTRAINT[by.kind].name}` : null;
  };
  add('brahma', 'Brahma Muhurta', 'The 14th of the 15 night muhurtas, before sunrise. Kept for study, worship and meditation', true, row.brahma_muhurta);
  add('abhijit', 'Abhijit Muhurta', 'The 8th of the 15 day muhurtas, centred on local noon. The foremost time to begin', true, row.abhijit, abhijitHolds(row) ? over(row.abhijit) : 'Not taken on Wednesday');
  add('rahu_kaal', 'Rahu Kaal', 'One-eighth of the daytime, set by the weekday. To be avoided absolutely: begin nothing', false, row.rahu_kalam);
  add('yamaganda', 'Yamaganda', 'One-eighth of the daytime, set by the weekday. Begin nothing auspicious', false, row.yamagandam);
  add('gulika_kaal', 'Gulika Kaal', 'One-eighth of the daytime, set by the weekday. Begin nothing auspicious', false, row.gulikai);
  for (const d of row.durmuhurtam ?? []) add('dur_muhurta', 'Dur Muhurta', 'An adverse muhurta, set by the weekday', false, d);
  for (const v of row.varjyam ?? []) add('varjyam', 'Varjyam', 'The portion of the running nakshatra to be left aside', false, v);
  for (const a of row.amrita_gadiya ?? []) add('amrit_kalam', 'Amrit Kalam', 'The portion of the running nakshatra held to be nectar', true, a, over(a));
  add('vijaya', 'Vijaya Muhurta', 'The 11th of the 15 day muhurtas. For contests and setting out', true, row.next_sunrise ? row.vijaya_day : undefined, over(row.vijaya_day));
  add('nishita', 'Nishita Muhurta', 'The muhurta around midnight. Kept for worship', true, row.nishita);
  for (const r of dayRestraints(row)) {
    if (r.kind !== 'bhadra') continue;
    timings.push({ key: 'bhadra', name: 'Bhadra', how: 'Vishti Karana, one half of a tithi. Begin nothing auspicious', shubh: false, from: Math.round(r.from), to: Math.round(r.to), held: null });
  }
  const order = ['brahma', 'abhijit', 'rahu_kaal', 'yamaganda', 'gulika_kaal'];
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : 9);
  timings.sort((a, b) => rank(a.key) - rank(b.key) || a.from - b.from);

  const signAt = (list: DayRow['moon_signs']) => list?.find((s) => (s.start_hours ?? 0) * 60 <= Math.max(sunrise, 0) && (s.end_hours ?? 48) * 60 > sunrise)?.sign_index ?? null;
  const surya = signAt(row.sun_signs) ?? cleanPersonal?.houses?.Su?.sign ?? null;
  const chandra = signAt(row.moon_signs) ?? cleanPersonal?.houses?.Mo?.sign ?? null;
  const part = (from: number, to: number, name: string, note: string, shubh: boolean | null): Part => ({ name, note, shubh, from: Math.round(from), to: Math.round(to), night: from >= sunset - 1 });
  return {
    date: row.date, weekday: row.weekday ?? '', nowMin,
    sunrise: Math.round(sunrise), sunset: Math.round(sunset), nextSunrise: Math.round(nextSunrise),
    moonrise: row.moonrise ? Math.round(toMin(row.moonrise)) : null, moonset: row.moonset ? Math.round(toMin(row.moonset)) : null,
    hinduDate: row.calendar ?? null,
    suryaRashi: surya === null ? null : rashiFull(surya), chandraRashi: chandra === null ? null : rashiFull(chandra), monthNote: surya === null ? null : solarMonthNote(surya),
    dishaShool: row.disha_shool ?? null, limbs, ruling: ruling(row, cleanPersonal, clock12), begin: beginnings(row, cleanPersonal), timings,
    choghadiya: unwrapParts(row.choghadiya).map(({ from, to, part: p }) => part(from, to, p.name ?? '', CHOGHADIYA_NOTE[p.name ?? ''] ?? '', p.good ?? null)),
    horas: unwrapParts(row.horas).map(({ from, to, part: p }) => part(from, to, `${GRAHA[p.lord ?? ''] ?? p.lord} Hora`, HORA_NOTE[p.lord ?? '']?.[0] ?? '', HORA_NOTE[p.lord ?? '']?.[1] ?? null)),
    muhurtas: unwrapParts(row.muhurtas).map(({ from, to, part: p }) => part(from, to, (p.name ?? '').replace(/^./, (c) => c.toUpperCase()), '', p.good ?? null)),
    forYou: forYou(cleanPersonal, { dasha: opts?.dasha, birthTimeCertainty: certainty, moonBoundary: opts?.moonBoundary }),
  };
}

export interface Here {
  preset: string;
  place: DayTablePlace;
  today: string;
  nowMin: number;
}
export async function hereOf(deps: LuckyDeps, userId: string): Promise<Here | null> {
  const pref = await deps.prisma.luckyPref.findUnique({ where: { user_id: userId } });
  const preset = pref ? placeKeyToPreset(pref.place_key) : null;
  if (!preset) return null;
  const place = placeByKey(preset)!;
  const { date, minutes } = localMinutes((deps.now ?? (() => new Date()))(), place.tzName);
  return { preset, place, today: date, nowMin: minutes };
}

/** Day rows for the dates at the person's place, pulling missing or stale-version rows when engine is available. */
export async function rowsFor(deps: LuckyDeps, userId: string, here: Here, dates: string[]): Promise<Map<string, DayRow>> {
  const targetRow = await deps.prisma.chartDataType
    ?.findUnique?.({ where: { id: 'muhurta' }, select: { calc_version: true } })
    .catch(() => null);
  const targetVersion =
    typeof targetRow?.calc_version === 'string' && targetRow.calc_version.trim() ? targetRow.calc_version.trim() : null;

  const load = async () => {
    const rows = await deps.prisma.dayTable.findMany({
      where: {
        place_key: dayTablePlaceKey(here.place),
        ayanamsa: 'LAHIRI',
        date: { gte: new Date(`${dates[0]}T00:00:00Z`), lte: new Date(`${dates[dates.length - 1]}T00:00:00Z`) },
      },
      orderBy: { date: 'asc' },
    });
    return {
      map: new Map(rows.map((r) => [r.date.toISOString().slice(0, 10), r.payload as unknown as DayRow])),
      stale: targetVersion && deps.engine
        ? rows.filter((r) => r.calc_version !== targetVersion).map((r) => r.date.toISOString().slice(0, 10))
        : [],
    };
  };
  let loaded = await load();
  const missing = dates.filter((d) => !loaded.map.has(d));
  const toPull = [...new Set([...missing, ...loaded.stale])];
  if (toPull.length && deps.engine) {
    try {
      await pullDayTables(deps, userId, here.preset, toPull);
      loaded = await load();
    } catch {
      // the stored days are still shown; the failed pull is on the agent log
    }
  }
  return loaded.map;
}

const natalOf = async (deps: LuckyDeps, userId: string) => (deps.natalFor ? deps.natalFor(userId).catch(() => null) : null);
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The date of the Hindu day now running: before sunrise it is still yesterday's. */
export async function hinduToday(deps: LuckyDeps, userId: string, here: Here): Promise<{ date: string; nowMin: number }> {
  const row = (await rowsFor(deps, userId, here, [here.today])).get(here.today);
  return row && here.nowMin < toMin(row.sunrise) ? { date: addDays(here.today, -1), nowMin: here.nowMin + 1440 } : { date: here.today, nowMin: here.nowMin };
}

export async function getDay(deps: LuckyDeps, userId: string, q: { date?: unknown }): Promise<DayResult> {
  const here = await hereOf(deps, userId);
  if (!here) return { status: 'no_place' };
  const now = await hinduToday(deps, userId, here);
  const asked = isDate(q.date) ? q.date : now.date;
  const date = asked < addDays(here.today, -7) || asked > addDays(here.today, MONTH_DAYS) ? now.date : asked;
  const row = (await rowsFor(deps, userId, here, [date])).get(date);
  if (!row) return { status: 'not_ready' };
  const [natal, certainty] = await Promise.all([
    natalOf(deps, userId),
    resolveBirthCertainty(deps.prisma, userId),
  ]);
  const moonBoundary = await resolveMoonBoundary(deps, userId, certainty);
  const [personal, rawLords] = await Promise.all([
    personalDays(deps, userId, here.preset, [date], natal, { certainty, moonBoundary }),
    natal && deps.runningDashaLordsOf ? deps.runningDashaLordsOf(natal.kundliId, date).catch(() => null) : Promise.resolve(null),
  ]);
  const p = sanitizePersonalDay(personal.get(date), certainty, moonBoundary);
  const dasha = formatDashaSummary(rawLords);
  const day = buildDay(row, p, date === now.date ? now.nowMin : null, { dasha, birthTimeCertainty: certainty, moonBoundary });
  const [forYourDay, pendingFollowUp] = await Promise.all([
    buildForYourDay(deps.prisma, userId, date, row, p).catch(() => undefined),
    date === now.date ? getPendingFollowUp(deps.prisma, userId, now.date, now.nowMin).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    status: 'ok',
    place: here.place.name,
    today: now.date,
    day,
    ...(forYourDay !== undefined ? { forYourDay } : {}),
    pendingFollowUp,
  };
}

/** A tithi that begins after this sunrise and ends before the next names no day of its own (kshaya): this day carries it. */
function skippedTithi(row: DayRow): number | null {
  const rise = toMin(row.sunrise);
  const next = row.next_sunrise ? toMin(row.next_sunrise) : NaN;
  return tithisOf(row).find((t) => (t.start_hours ?? -99) * 60 > rise && (t.end_hours ?? 99) * 60 < next)?.number ?? null;
}
const markOf = (t: number | null): MonthDay['mark'] => (t === 30 ? 'Amavasya' : t === 15 ? 'Purnima' : t === 11 || t === 26 ? 'Ekadashi' : null);

export interface MonthDay {
  date: string;
  weekday: string;
  tithi: string;
  paksha: string;
  star: string;
  month: string | null;
  mark: 'Amavasya' | 'Purnima' | 'Ekadashi' | null;
  abhijit: { from: number; to: number } | null;
  rahuKaal: { from: number; to: number } | null;
  ruling: Ruling;
  begin: Favour[];
  you: { chandra: number | null; good: boolean | null; tara: string | null; taraGood: boolean | null; lagna: number | null } | null;
}
export interface Graha {
  graha: string;
  house: number;
  life: string;
  rashi: string;
  retro: boolean;
}
export type MonthResult =
  | { status: 'no_place' }
  | {
      status: 'ok';
      today: string;
      from: string;
      days: MonthDay[];
      missing: string[];
      slow: Graha[] | null;
      birthTimeCertainty?: BirthTimeCertainty;
      bhavaNote?: string | null;
    };

/** Up to ten days from `from`, inside the thirty that begin today. */
export async function getMonth(deps: LuckyDeps, userId: string, q: { from?: unknown; days?: unknown }): Promise<MonthResult> {
  const here = await hereOf(deps, userId);
  if (!here) return { status: 'no_place' };
  const last = addDays(here.today, MONTH_DAYS - 1);
  const from = isDate(q.from) && q.from >= here.today && q.from <= last ? q.from : here.today;
  const n = Math.min(MONTH_CHUNK, Math.max(1, Number(q.days) || MONTH_CHUNK));
  const dates = Array.from({ length: n }, (_, i) => addDays(from, i)).filter((d) => d <= last);
  const [rows, natal, certainty] = await Promise.all([
    rowsFor(deps, userId, here, dates),
    natalOf(deps, userId),
    resolveBirthCertainty(deps.prisma, userId),
  ]);
  const moonBoundary = await resolveMoonBoundary(deps, userId, certainty);
  const personal = await personalDays(deps, userId, here.preset, dates, natal, { certainty, moonBoundary });
  const bhavaNote = certainty === 'exact' ? null : certaintyNoteFor(certainty, moonBoundary);
  return withAgentRun(deps.prisma, 'lucky.scenario_windows', { userId, task: `month ${from}+${n}`, input: { days: rows.size }, technique: 'lucky.avoid_bands' }, async () => {
    const days: MonthDay[] = [];
    for (const date of dates) {
      const row = rows.get(date);
      if (!row) continue;
      const p = sanitizePersonalDay(personal.get(date), certainty, moonBoundary);
      const at = row.at_sunrise ?? row.panchanga_at_noon ?? {};
      const t = at.tithi?.number ?? 0;
      const skipped = skippedTithi(row);
      const span = (s: DayRow['abhijit']) => {
        const r = rangeOf(s);
        return r ? { from: Math.round(r.from), to: Math.round(r.to) } : null;
      };
      const hasYou = Boolean(
        p &&
          (p.chandra_bala?.house_from_moon ||
            p.tara?.name ||
            (certainty === 'exact' && typeof p.houses?.Mo?.lagna === 'number')),
      );
      days.push({
        date, weekday: row.weekday ?? '', tithi: t ? `${tithiMeaning(t).name}${skipped ? `, then ${tithiMeaning(skipped).name}` : ''}` : '', paksha: t > 15 ? 'Krishna' : 'Shukla', star: at.nakshatra?.number ? starName(at.nakshatra.number) : '',
        month: row.calendar?.purnimanta.name ?? null, mark: markOf(t) ?? markOf(skipped),
        abhijit: abhijitHolds(row) ? span(row.abhijit) : null, rahuKaal: span(row.rahu_kalam), ruling: ruling(row, p, clock12), begin: beginnings(row, p),
        you: hasYou
          ? {
              chandra: p!.chandra_bala?.house_from_moon ?? null,
              good: p!.chandra_bala?.good ?? null,
              tara: p!.tara?.name ?? null,
              taraGood: p!.tara?.good ?? null,
              lagna: certainty === 'exact' && typeof p!.houses?.Mo?.lagna === 'number' ? p!.houses.Mo.lagna : null,
            }
          : null,
      });
    }
    const first = certainty === 'exact' ? sanitizePersonalDay(personal.get(dates[0]!), certainty, moonBoundary)?.houses : null;
    const slow =
      certainty === 'exact' && first
        ? (['Ju', 'Sa', 'Ra', 'Ke'] as const)
            .filter((c) => first[c] && typeof first[c]!.lagna === 'number')
            .map((c) => ({ graha: { Ju: 'Guru', Sa: 'Shani', Ra: 'Rahu', Ke: 'Ketu' }[c], house: first[c]!.lagna, life: HOUSE_OF_LIFE[first[c]!.lagna - 1]!, rashi: rashiName(first[c]!.sign), retro: c === 'Ju' || c === 'Sa' ? first[c]!.retro : false }))
        : null;
    return {
      value: {
        status: 'ok' as const,
        today: here.today,
        from,
        days,
        missing: dates.filter((d) => !rows.has(d)),
        slow,
        birthTimeCertainty: certainty,
        bhavaNote,
      },
      output: { days: days.length },
    };
  });
}
