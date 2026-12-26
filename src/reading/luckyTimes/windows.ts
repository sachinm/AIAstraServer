/**
 * The Lucky times windows engine (docs/reading-engine/49 §4.1). Pure: no I/O, no clock reads.
 *
 * Input is one engine `muhurta` day row as stored in `day_tables.payload` (every time, number and name is the engine's,
 * the noon yoga and karana included) plus an optional personal overlay (tara and chandra bala from the engine) and the
 * chart's marks (the functional nature of each planet, from the digest when there is one). Output is, per scenario, the best windows of the
 * day with plain-word reason keys. Node only cuts the engine's windows by the engine's avoid bands and adds the scores
 * the scenario table (scenarios.ts, cited) assigns; it derives no astrological value.
 */
import { abhijitHolds, dayRestraints } from './rules.js';
import { getLuckyRetrogradeAvoidMap } from '../../config/env.js';
import { isAmritaSiddhi, karanaName, normalizeStarGroup, normalizeTithiGroup, scenarioById, starGroupOf, tithiGroupOf, yogaName, type KaranaName, type Lord, type ScenarioRule, type StarGroup, type TithiGroup, type Weekday, type YogaName } from './scenarios.js';

/** The engine's CLOCK: hours from the local midnight of the row's date (may exceed 24). */
export interface Clock {
  time?: string;
  day_offset?: number;
  hours?: number;
}
type T = string | Clock;
export interface Span {
  start: T;
  end: T;
}
export interface DayPlanetMotion {
  is_retrograde?: boolean;
  retro?: boolean;
  is_stationary?: boolean;
  stationary?: boolean;
  motion_state?: string | null;
  is_combust?: boolean;
  combust?: boolean;
}

export interface DayRow {
  date: string;
  weekday?: string;
  sunrise?: string;
  sunset?: string;
  abhijit?: Span;
  rahu_kalam?: Span;
  yamagandam?: Span;
  gulikai?: Span;
  durmuhurtam?: Span[];
  brahma_muhurta?: Span;
  amrita_gadiya?: Span[];
  varjyam?: Span[];
  muhurtas?: Array<Span & { name?: string; good?: boolean }>;
  horas?: Array<Span & { lord?: string }>;
  /** the 8 day and 8 night choghadiya (North Indian scheme) */
  choghadiya?: Array<Span & { name?: string; good?: boolean }>;
  nishita?: Span;
  vijaya_day?: Span;
  /** engine v1.5.0, the Panchang day; absent on rows pulled before it */
  next_sunrise?: Clock;
  moonrise?: Clock | null;
  moonset?: Clock | null;
  tithis?: LimbAtNoon[];
  nakshatras?: LimbAtNoon[];
  moon_signs?: SignSpan[];
  sun_signs?: SignSpan[];
  at_sunrise?: { tithi?: LimbAtNoon; nakshatra?: LimbAtNoon; yoga?: LimbAtNoon; karana?: LimbAtNoon };
  bhadra?: Array<{ start_hours?: number; end_hours?: number }>;
  calendar?: HinduDate;
  disha_shool?: string;
  abhijit_exception?: string | null;
  /** Full day yoga and karana spans when provided by the engine (E6), with fallback to panchanga_at_noon. */
  yogas?: LimbAtNoon[];
  karanas?: LimbAtNoon[];
  /** Optional planetary motion / station / combustion map from `day_tables` (`planet_motion`, `muhurta.planet_motion`, or `planets`). */
  planet_motion?: Record<string, DayPlanetMotion>;
  planets?: Record<string, DayPlanetMotion>;
  muhurta?: { planet_motion?: Record<string, DayPlanetMotion> };
  panchanga_at_noon?: {
    tithi?: { number?: number; lord?: string; group?: string; start_hours?: number; end_hours?: number };
    nakshatra?: { number?: number; lord?: string; group?: string; start_hours?: number; end_hours?: number };
    /** the engine's yoga at noon, with its span in hours from local midnight (start may be negative: began the day before) */
    yoga?: LimbAtNoon;
    /** the engine's karana at noon, with its span */
    karana?: LimbAtNoon;
  };
}

export interface SignSpan {
  sign_index: number;
  start_hours?: number;
  end_hours?: number;
}

export interface HinduDate {
  amanta: { number: number; name: string };
  purnimanta: { number: number; name: string };
  adhika: boolean;
  nija: boolean;
  paksha: string;
  lunar_day: number;
  vikram_samvat: number;
  shaka_samvat: number;
}

export interface LimbAtNoon {
  number?: number;
  name?: string;
  lord?: string;
  start_hours?: number;
  end_hours?: number;
}

/** A limb as the API shows it (doc 54 §6): the classical spelling of the engine's name, and when it ends (hours). */
export interface DayLimb {
  name: string;
  endHour: number | null;
}

/** The day's yoga and karana from the stored row, names only (doc 54 §6). Unknown names are left out. */
export function dayLimbs(row: DayRow): { yoga: DayLimb | null; karana: DayLimb | null } {
  const at = row.panchanga_at_noon;
  const limb = (x: LimbAtNoon | undefined, name: string | null): DayLimb | null =>
    name ? { name, endHour: typeof x?.end_hours === 'number' ? x.end_hours : null } : null;
  return { yoga: limb(at?.yoga, yogaName(at?.yoga?.name)), karana: limb(at?.karana, karanaName(at?.karana?.name)) };
}

/** Whose a reason is: the same for everyone at the place (general) or from this person's chart (personal). */
export type ReasonScope = 'general' | 'personal';
export interface Reason {
  key: string;
  scope: ReasonScope;
}
export const scopeOf = (key: string): ReasonScope => (key.startsWith('personal:') ? 'personal' : 'general');
export const scoped = (keys: string[]): Reason[] => keys.map((key) => ({ key, scope: scopeOf(key) }));

/** The chart's own marks for the day overlay (doc 53 §4.6): the functional nature of each planet for this chart, plus running dasha lords. */
export type FunctionalNature = 'benefic' | 'malefic' | 'neutral';
export interface ChartMarks {
  functional?: Record<string, FunctionalNature> | null;
  runningLords?: readonly string[] | null;
}

/** The engine's personal fields for a day (muhurta with natal fields): its own good/bad verdicts are used as given. */
export interface PersonalDay {
  tara?: { name?: string; good?: boolean | null } | null;
  chandra_bala?: { house_from_moon?: number; good?: boolean | null } | null;
  /** each graha's sign that day and its house from the Lagna, the birth Moon and the birth Sun (the engine's) */
  houses?: Record<string, { sign: number; lagna: number; moon: number; sun: number | null; retro: boolean }> | null;
  natal?: NatalSigns | null;
}

/** The person's birth signs and star as the engine returned them. */
export interface NatalSigns {
  moon_sign_index: number;
  moon_star_number: number;
  lagna_sign_index: number;
  sun_sign_index?: number;
}

/** Minutes from local midnight of the row's date. */
export function toMin(v: T | undefined): number {
  if (v == null) return NaN;
  if (typeof v === 'string') {
    // the engine writes a time past midnight as "01:30:00 (+1)"
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*\(([+-]\d)\))?$/.exec(v.trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) + Number(m[3] ?? 0) / 60 + Number(m[4] ?? 0) * 1440 : NaN;
  }
  if (typeof v.hours === 'number') return v.hours * 60;
  if (typeof v.time === 'string') return toMin(v.time) + (v.day_offset ?? 0) * 1440;
  return NaN;
}

export interface Range {
  from: number;
  to: number;
}

/** A span as minutes; an end earlier than its start is read as past midnight. */
export function rangeOf(s: Span | undefined): Range | null {
  if (!s) return null;
  const from = toMin(s.start);
  let to = toMin(s.end);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  if (to < from) to += 1440;
  return { from, to };
}

/** Consecutive parts of a day in time order, unwrapped past midnight. */
export function unwrapParts<P extends Span>(parts: readonly P[] | undefined): Array<Range & { part: P }> {
  const out: Array<Range & { part: P }> = [];
  let shift = 0;
  let last = -Infinity;
  for (const h of parts ?? []) {
    let from = toMin(h.start) + shift;
    if (from < last - 1) {
      shift += 1440;
      from += 1440;
    }
    let to = toMin(h.end) + shift;
    if (to < from) to += 1440;
    if (Number.isFinite(from) && Number.isFinite(to)) out.push({ from, to, part: h });
    last = from;
  }
  return out;
}

function horaRanges(row: DayRow): Array<Range & { lord: string }> {
  return unwrapParts(row.horas).map(({ from, to, part }) => ({ from, to, lord: part.lord ?? '' }));
}

export type AvoidKind = 'rahu_kalam' | 'yamagandam' | 'gulikai' | 'durmuhurtam' | 'varjyam';
export interface AvoidBand extends Range {
  kind: AvoidKind;
}

export function avoidBands(row: DayRow): AvoidBand[] {
  const out: AvoidBand[] = [];
  const add = (kind: AvoidKind, s: Span | undefined) => {
    const r = rangeOf(s);
    if (r) out.push({ kind, ...r });
  };
  add('rahu_kalam', row.rahu_kalam);
  add('yamagandam', row.yamagandam);
  add('gulikai', row.gulikai);
  for (const d of row.durmuhurtam ?? []) add('durmuhurtam', d);
  for (const v of row.varjyam ?? []) add('varjyam', v);
  return out.sort((a, b) => a.from - b.from);
}

/** `r` minus every band, as the remaining pieces. */
export function cut(r: Range, bands: Range[]): Range[] {
  let pieces: Range[] = [r];
  for (const b of bands) {
    const next: Range[] = [];
    for (const p of pieces) {
      if (b.to <= p.from || b.from >= p.to) next.push(p);
      else {
        if (b.from > p.from) next.push({ from: p.from, to: b.from });
        if (b.to < p.to) next.push({ from: b.to, to: p.to });
      }
    }
    pieces = next;
  }
  return pieces;
}

const overlap = (a: Range, b: Range): number => Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));

export interface Window {
  from: number;
  to: number;
  score: number;
  /** each reason with its scope (doc 54 §6) */
  reasons: Reason[];
  /** the same keys as plain strings, kept for older clients */
  reasonKeys: string[];
}

export interface ScenarioDay {
  scenario: string;
  windows: Window[];
  /** why there is nothing: the whole day avoided, or nothing reached the floor */
  verdict: 'good' | 'none' | 'avoid_day';
  dayReasons: string[];
}

function personalScore(p: PersonalDay | undefined): { score: number; reasons: string[] } {
  if (!p) return { score: 0, reasons: [] };
  let score = 0;
  const reasons: string[] = [];
  if (p.tara?.good === true) {
    score += 1;
    reasons.push('personal:tara_good');
  } else if (p.tara?.good === false) {
    score -= 1;
    reasons.push('personal:tara_bad');
  }
  if (p.chandra_bala?.good === true) {
    score += 1;
    reasons.push('personal:moon_good');
  } else if (p.chandra_bala?.good === false) {
    score -= 1;
    reasons.push('personal:moon_bad');
  }
  return { score, reasons };
}

/** The noon tithi and star apply only inside their own spans; outside them the day has no tithi or star rule. */
function spanOf(x: { start_hours?: number; end_hours?: number } | undefined): Range | null {
  if (!x || typeof x.end_hours !== 'number') return null;
  return { from: typeof x.start_hours === 'number' ? x.start_hours * 60 : -Infinity, to: x.end_hours * 60 };
}

const MIN_PIECE = 20;

/** All yoga and karana spans of the day (from `row.yogas`/`row.karanas` when the engine provides them, else `panchanga_at_noon`). */
function limbSpans(row: DayRow) {
  const at = row.panchanga_at_noon;
  const toList = <Name extends string>(
    list: LimbAtNoon[] | undefined,
    noon: LimbAtNoon | undefined,
    norm: (raw: unknown) => Name | null,
  ): Array<{ name: Name; span: Range }> => {
    const items = Array.isArray(list) && list.length > 0 ? list : noon ? [noon] : [];
    const out: Array<{ name: Name; span: Range }> = [];
    for (const item of items) {
      const name = norm(item?.name);
      const span = spanOf(item);
      if (name && span) out.push({ name, span });
    }
    return out;
  };
  return {
    yogas: toList(row.yogas, at?.yoga, yogaName),
    karanas: toList(row.karanas, at?.karana, karanaName),
  };
}

const MOTION_PLANET_ALIASES: ReadonlyArray<{ code: string; name: Lord; keys: readonly string[] }> = [
  { code: 'Me', name: 'Mercury', keys: ['Me', 'me', 'Mercury', 'mercury'] },
  { code: 'Ve', name: 'Venus', keys: ['Ve', 've', 'Venus', 'venus'] },
  { code: 'Ma', name: 'Mars', keys: ['Ma', 'ma', 'Mars', 'mars'] },
  { code: 'Ju', name: 'Jupiter', keys: ['Ju', 'ju', 'Jupiter', 'jupiter'] },
  { code: 'Sa', name: 'Saturn', keys: ['Sa', 'sa', 'Saturn', 'saturn'] },
];

const SCENARIO_KARAKA_CODES: Readonly<Record<string, readonly string[]>> = {
  'work.sign_contract': ['Me'],
  'money.invest_buy': ['Ju', 'Ve', 'Me'],
  'home.buy_sign': ['Ve', 'Ma'],
  'home.move_in': ['Ve', 'Ma'],
  'love.marriage': ['Ve', 'Ju'],
  'love.propose_commit': ['Ve', 'Ju'],
  'love.ask_out': ['Ve'],
  'love.first_date': ['Ve'],
  'travel.depart': ['Me', 'Ma'],
  'travel.set_out': ['Me'],
};

function evaluateScenarioMotionAdjustments(row: DayRow, scenarioId: string): { penalty: number; reasons: string[] } {
  const source = row.muhurta?.planet_motion ?? row.planet_motion ?? row.planets;
  if (!source || typeof source !== 'object') {
    return { penalty: 0, reasons: [] };
  }
  const cfg = getLuckyRetrogradeAvoidMap();
  const checkedCodes = new Set<string>(SCENARIO_KARAKA_CODES[scenarioId] ?? []);
  if (cfg.mercuryRetroAvoidScenarios.includes(scenarioId)) checkedCodes.add('Me');
  if (cfg.venusRetroAvoidScenarios.includes(scenarioId)) checkedCodes.add('Ve');
  if (cfg.marsRetroAvoidScenarios.includes(scenarioId)) checkedCodes.add('Ma');
  if (checkedCodes.size === 0) {
    return { penalty: 0, reasons: [] };
  }

  let penalty = 0;
  const reasons: string[] = [];
  for (const meta of MOTION_PLANET_ALIASES) {
    if (!checkedCodes.has(meta.code)) continue;
    const entry = meta.keys.map((k) => source[k]).find((v): v is DayPlanetMotion => Boolean(v && typeof v === 'object'));
    if (!entry) continue;
    const motionState = (entry.motion_state ?? '').toLowerCase();
    const isStationary = entry.is_stationary === true || entry.stationary === true || motionState === 'vikala';
    const isRetrograde = entry.is_retrograde === true || entry.retro === true || motionState === 'vakra' || motionState === 'anuvakra';
    const isCombust = entry.is_combust === true || entry.combust === true;

    if (isStationary) {
      penalty += cfg.stationaryKarakaPenalty;
      reasons.push(`motion_avoid:${meta.name}:stationary`);
    } else if (isRetrograde) {
      penalty += cfg.retrogradeKarakaPenalty;
      reasons.push(`motion_avoid:${meta.name}:retrograde`);
    }
    if (isCombust && cfg.combustKarakaPenalty > 0) {
      penalty += cfg.combustKarakaPenalty;
      reasons.push(`motion_avoid:${meta.name}:combust`);
    }
  }
  return { penalty, reasons };
}

export function scenarioDay(row: DayRow, rule: ScenarioRule, personal?: PersonalDay, chart?: ChartMarks): ScenarioDay {
  const weekday = (row.weekday ?? '') as Weekday;
  const dayReasons: string[] = [];
  if (rule.dayAvoid.includes(weekday)) return { scenario: rule.id, windows: [], verdict: 'avoid_day', dayReasons: [`weekday_avoid:${weekday}`] };
  const motionAdj = evaluateScenarioMotionAdjustments(row, rule.id);
  for (const mr of motionAdj.reasons) {
    if (!dayReasons.includes(mr)) dayReasons.push(mr);
  }

  const tithiObj = row.panchanga_at_noon?.tithi;
  const tithiNo = tithiObj?.number;
  const tithiGroup = normalizeTithiGroup(tithiObj?.group, tithiNo);
  const tithiSpan = spanOf(tithiObj);
  const starObj = row.panchanga_at_noon?.nakshatra;
  const starNo = starObj?.number;
  const starGroup = normalizeStarGroup(starObj?.group, starNo);
  const starSpan = spanOf(starObj);

  const sunrise = toMin(row.sunrise);
  const from = rule.hours[0] === 'sunrise' ? sunrise : rule.hours[0] * 60;
  const to = rule.hours[1] * 60;
  const bands = avoidBands(row);
  const goods = {
    abhijit: abhijitHolds(row) ? rangeOf(row.abhijit) : null,
    amrita: (row.amrita_gadiya ?? []).map(rangeOf).filter((r): r is Range => !!r),
    brahma: rangeOf(row.brahma_muhurta),
  };
  const goodMuhurtas = (row.muhurtas ?? []).filter((m) => m.good).map(rangeOf).filter((r): r is Range => !!r);
  const pers = personalScore(personal);
  const limbs = limbSpans(row);
  const avoidedYogas = limbs.yogas.filter((y) => rule.yogaAvoid.includes(y.name));
  const avoidedKaranas = limbs.karanas.filter((k) => rule.karanaAvoid.includes(k.name));
  // the general gate: an avoided yoga or karana is cut out of every candidate like an avoid band
  // Amavasya, Bhadra, a Rikta tithi, Vyatipata and Vaidhriti are absolute for every act (docs/happy-hours/02 §2)
  const gates: Range[] = [...dayRestraints(row), ...avoidedYogas.map((y) => y.span), ...avoidedKaranas.map((k) => k.span)];
  const functional = chart?.functional ?? null;
  const runningSet = chart?.runningLords?.length ? new Set(chart.runningLords.map((l) => l.toLowerCase())) : null;
  const amritaSiddhi = isAmritaSiddhi(weekday, starNo);
  const weekdayBoost = rule.dayFavour.includes(weekday) ? 1 : 0;

  const candidates: Array<Range & { lord?: string; brahma?: boolean }> = [];
  for (const h of horaRanges(row)) {
    const r = { from: Math.max(h.from, from), to: Math.min(h.to, to) };
    if (r.to - r.from >= MIN_PIECE) candidates.push({ ...r, lord: h.lord });
  }
  if (rule.useBrahma && goods.brahma) candidates.push({ ...goods.brahma, brahma: true });

  const windows: Window[] = [];
  for (const c of candidates) {
    for (const piece of cut(c, [...bands, ...gates])) {
      if (Math.floor(piece.to) - Math.ceil(piece.from) < MIN_PIECE) continue;
      let score = weekdayBoost + pers.score;
      const reasons: string[] = [...pers.reasons];
      const half = (piece.to - piece.from) / 2;
      if (weekdayBoost) reasons.push(`weekday:${weekday}`);
      const mid = { from: piece.from, to: piece.to };
      const inTithi = !!(tithiSpan && overlap(mid, tithiSpan) >= half);
      // tithi: only inside its own span
      if (tithiGroup && inTithi) {
        if (rule.tithiAvoid.includes(tithiGroup)) continue;
        if (rule.tithiFavour.includes(tithiGroup)) {
          score += 1;
          reasons.push(`tithi:${tithiGroup}`);
        }
      }
      const inStar = !!(starSpan && overlap(mid, starSpan) >= half);
      if (starGroup && inStar) {
        if (rule.starFavour.includes(starGroup)) {
          score += 1;
          reasons.push(`star:${starGroup}`);
        } else if (rule.starAvoid.includes(starGroup)) {
          score -= 2;
          reasons.push(`star_avoid:${starGroup}`);
        }
      }
      if (inStar && amritaSiddhi) {
        score += 1;
        reasons.push('amrita_siddhi');
      }
      for (const y of limbs.yogas) {
        if (rule.yogaFavour.includes(y.name) && overlap(mid, y.span) >= half) {
          score += 1;
          reasons.push(`yoga:${y.name}`);
        }
      }
      for (const k of limbs.karanas) {
        if (rule.karanaFavour.includes(k.name) && overlap(mid, k.span) >= half) {
          if (rule.karanaBonus?.includes(k.name)) score += 1;
          reasons.push(`karana:${k.name}`);
        }
      }
      if (runningSet) {
        const starLordMatch = inStar && starObj?.lord && runningSet.has(starObj.lord.toLowerCase());
        const tithiLordMatch = inTithi && tithiObj?.lord && runningSet.has(tithiObj.lord.toLowerCase());
        if (starLordMatch || tithiLordMatch) {
          score += 1;
          reasons.push('personal:dasha_lord');
        }
      }
      if (c.brahma) {
        score += 2;
        reasons.push('brahma');
      } else if (c.lord) {
        if (rule.horaFavour.includes(c.lord as Lord)) {
          score += 2;
          reasons.push(`hora:${c.lord}`);
        } else if (rule.horaAvoid.includes(c.lord as Lord)) {
          score -= 3;
          reasons.push(`hora_avoid:${c.lord}`);
        }
        // personal: the hora lord's functional nature for this chart (from the digest, when there is one)
        const nature = functional?.[c.lord];
        if (nature === 'benefic') {
          score += 1;
          reasons.push('personal:hora_benefic');
        } else if (nature === 'malefic') {
          score -= 1;
          reasons.push('personal:hora_malefic');
        }
      }
      if (goods.abhijit && overlap(piece, goods.abhijit) >= 10) {
        score += 2;
        reasons.push('abhijit');
      }
      if (goods.amrita.some((a) => overlap(piece, a) >= 10)) {
        score += 2;
        reasons.push('amrita');
      }
      const goodMin = goodMuhurtas.reduce((n, m) => n + overlap(piece, m), 0);
      if (goodMin >= (piece.to - piece.from) / 2) {
        score += 1;
        reasons.push('good_muhurta');
      }
      if (motionAdj.penalty > 0) {
        score -= motionAdj.penalty;
        reasons.push(...motionAdj.reasons);
      }
      if (score >= rule.floor) windows.push({ from: Math.ceil(piece.from), to: Math.floor(piece.to), score, reasons: scoped(reasons), reasonKeys: reasons });
    }
  }
  windows.sort((a, b) => b.score - a.score || a.from - b.from);
  const best = windows.slice(0, 2).sort((a, b) => a.from - b.from);
  if (tithiGroup && rule.tithiAvoid.includes(tithiGroup) && best.length === 0) dayReasons.push(`tithi_avoid:${tithiGroup}`);
  if (best.length === 0) {
    const act = { from, to };
    for (const y of avoidedYogas) if (overlap(act, y.span) > 0) dayReasons.push(`yoga_avoid:${y.name}`);
    for (const k of avoidedKaranas) if (overlap(act, k.span) > 0) dayReasons.push(`karana_avoid:${k.name}`);
  }
  return { scenario: rule.id, windows: best, verdict: best.length ? 'good' : dayReasons.length ? 'avoid_day' : 'none', dayReasons };
}

export function scenarioDayById(row: DayRow, scenarioId: string, personal?: PersonalDay, chart?: ChartMarks): ScenarioDay | null {
  const rule = scenarioById(scenarioId);
  return rule ? scenarioDay(row, rule, personal, chart) : null;
}

export type NowState =
  | { kind: 'avoid'; band: AvoidKind; until: number }
  | { kind: 'good'; what: 'abhijit' | 'amrita' | 'brahma'; until: number }
  | { kind: 'neutral'; next?: { what: string; from: number } };

/** What is running at `nowMin` (minutes from the row's local midnight). */
export function nowState(row: DayRow, nowMin: number): NowState {
  const band = avoidBands(row).find((b) => nowMin >= b.from && nowMin < b.to);
  if (band) return { kind: 'avoid', band: band.kind, until: Math.round(band.to) };
  const named: Array<[('abhijit' | 'amrita' | 'brahma'), Range | null]> = [
    ['abhijit', abhijitHolds(row) ? rangeOf(row.abhijit) : null],
    ['brahma', rangeOf(row.brahma_muhurta)],
    ...(row.amrita_gadiya ?? []).map((a) => ['amrita', rangeOf(a)] as ['amrita', Range | null]),
  ];
  for (const [what, r] of named) if (r && nowMin >= r.from && nowMin < r.to) return { kind: 'good', what, until: Math.round(r.to) };
  const upcoming = named.filter(([, r]) => r && r.from > nowMin).sort((a, b) => a[1]!.from - b[1]!.from)[0];
  return { kind: 'neutral', next: upcoming ? { what: upcoming[0], from: Math.round(upcoming[1]!.from) } : undefined };
}

/** Minutes since local midnight in a zone at an instant (clock arithmetic only). */
export function localMinutes(at: Date, tzName: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tzName, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}
