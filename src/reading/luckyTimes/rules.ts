/**
 * The rules of the day, in order (docs/happy-hours/02 §2). A lower rule never overrides a higher one, and nothing
 * overrides Rahu Kaal. Every span is the engine's; this file only orders them and cuts the favourable times by them.
 */
import { getHappyHoursChandrashtamaMode } from '../../config/env.js';
import { avoidBands, cut, rangeOf, unwrapParts, type DayRow, type PersonalDay } from './windows.js';
import { karanaName, yogaName } from './scenarios.js';

export interface Span {
  from: number;
  to: number;
}
export type RestraintKind =
  | 'rahu_kaal' | 'amavasya' | 'bhadra' | 'yamaganda' | 'gulika_kaal' | 'dur_muhurta' | 'varjyam' | 'rikta' | 'vyatipata' | 'vaidhriti'
  | 'chandrashtama' | 'adverse_tara';

export interface Restraint extends Span {
  kind: RestraintKind;
  order: 1 | 2 | 3 | 4 | 5;
}

export const RESTRAINT: Record<RestraintKind, { order: Restraint['order']; name: string; line: string; source: string }> = {
  rahu_kaal: { order: 1, name: 'Rahu Kaal', line: 'Begin nothing in Rahu Kaal.', source: 'Regional custom (by custom), kept across India' },
  amavasya: { order: 2, name: 'Amavasya', line: 'No auspicious beginnings on Amavasya. It is kept for the ancestors, worship and charity.', source: 'Muhurta Chintamani, ch. 1, v. 34' },
  bhadra: { order: 3, name: 'Bhadra (Vishti Karana)', line: 'Begin nothing auspicious while Bhadra runs.', source: 'Muhurta Chintamani, ch. 1, v. 34' },
  yamaganda: { order: 3, name: 'Yamaganda', line: 'Begin nothing auspicious in Yamaganda.', source: 'Regional custom (by custom)' },
  gulika_kaal: { order: 3, name: 'Gulika Kaal', line: 'Begin nothing auspicious in Gulika Kaal.', source: 'Regional custom (by custom)' },
  dur_muhurta: { order: 3, name: 'Dur Muhurta', line: 'An adverse muhurta. Begin nothing auspicious in it.', source: 'Muhurta Chintamani, ch. 1 (Shubhashubha Prakarana; weekday exclusion table)' },
  varjyam: { order: 3, name: 'Varjyam', line: 'The portion of the nakshatra to be left aside.', source: 'Muhurta Chintamani, ch. 1 (Tyajya ghatis; by custom in South & West India)' },
  rikta: { order: 4, name: 'Rikta Tithi', line: 'Rikta means empty. No auspicious beginnings on this tithi.', source: 'Muhurta Chintamani, ch. 1, v. 4' },
  vyatipata: { order: 4, name: 'Vyatipata Yoga', line: 'No auspicious beginnings while Vyatipata runs.', source: 'Muhurta Chintamani, ch. 1, vv. 34–35' },
  vaidhriti: { order: 4, name: 'Vaidhriti Yoga', line: 'No auspicious beginnings while Vaidhriti runs.', source: 'Muhurta Chintamani, ch. 1, vv. 34–35' },
  chandrashtama: { order: 5, name: 'Chandrashtama', line: 'Chandra is 8th from your Rashi. For you, not a day to begin.', source: 'B.V. Raman, Muhurta (Chandra Bala)' },
  adverse_tara: { order: 5, name: 'Adverse Tara', line: 'The day’s nakshatra is adverse to your birth star. For you, not a day to begin.', source: 'B.V. Raman, Muhurta (Tara Bala)' },
};

const DAY = { from: 0, to: 2880 };
const hoursSpan = (x: { start_hours?: number; end_hours?: number }): Span => ({ from: (x.start_hours ?? -48) * 60, to: (x.end_hours ?? 48) * 60 });
const isRikta = (n: number) => n !== 30 && [4, 9, 14].includes(((n - 1) % 15) + 1);

/** The tithis of the row: every one touching the date when the engine lists them, else the noon one. */
export function tithisOf(row: DayRow) {
  const noon = row.panchanga_at_noon?.tithi;
  return row.tithis?.length ? row.tithis : noon ? [noon] : [];
}

/** What forbids beginning for everyone at the place, apart from the daily kaals: Amavasya, Bhadra, Rikta, two yogas. */
export function dayRestraints(row: DayRow): Restraint[] {
  const out: Restraint[] = [];
  const add = (kind: RestraintKind, s: Span) => out.push({ kind, order: RESTRAINT[kind].order, ...s });
  for (const t of tithisOf(row)) {
    if (t.number === 30) add('amavasya', hoursSpan(t));
    else if (typeof t.number === 'number' && isRikta(t.number)) add('rikta', hoursSpan(t));
  }
  if (row.bhadra) for (const b of row.bhadra) add('bhadra', hoursSpan(b));
  else for (const k of row.karanas ?? []) if (karanaName(k.name) === 'Vishti') add('bhadra', hoursSpan(k));
  const yogas = row.yogas?.length ? row.yogas : row.panchanga_at_noon?.yoga ? [row.panchanga_at_noon.yoga] : [];
  for (const y of yogas) {
    const name = yogaName(y.name);
    if (name === 'Vyatipata') add('vyatipata', hoursSpan(y));
    if (name === 'Vaidhriti') add('vaidhriti', hoursSpan(y));
  }
  return out;
}

const BAND: Record<string, RestraintKind> = { rahu_kalam: 'rahu_kaal', yamagandam: 'yamaganda', gulikai: 'gulika_kaal', durmuhurtam: 'dur_muhurta', varjyam: 'varjyam' };

/** Everything that forbids beginning on this row, highest rule first. */
export function restraints(row: DayRow, personal?: PersonalDay): Restraint[] {
  const out = [...avoidBands(row).map((b): Restraint => ({ kind: BAND[b.kind]!, order: RESTRAINT[BAND[b.kind]!].order, from: b.from, to: b.to })), ...dayRestraints(row)];
  const strictPersonal = getHappyHoursChandrashtamaMode() === 'strict';
  if (strictPersonal && personal?.chandra_bala?.house_from_moon === 8) out.push({ kind: 'chandrashtama', order: 5, ...DAY });
  if (strictPersonal && personal?.tara?.good === false) out.push({ kind: 'adverse_tara', order: 5, ...DAY });
  return out.sort((a, b) => a.order - b.order || a.from - b.from);
}

export type FavourKind = 'abhijit' | 'amrit_kalam' | 'choghadiya';
export interface Favour extends Span {
  kind: FavourKind;
  name: string;
}
const MIN = 10;

/** Abhijit is not taken on Wednesday. */
export const abhijitHolds = (row: DayRow): boolean => row.weekday !== 'Wednesday' && !row.abhijit_exception;

/** The times to begin: Abhijit first, then Amrit Kalam, then the good choghadiya; each cut by every restraint. */
export function beginnings(row: DayRow, personal?: PersonalDay): Favour[] {
  const held = restraints(row, personal);
  const raw: Favour[] = [];
  const abhijit = rangeOf(row.abhijit);
  if (abhijit && abhijitHolds(row)) raw.push({ kind: 'abhijit', name: 'Abhijit Muhurta', ...abhijit });
  for (const a of row.amrita_gadiya ?? []) {
    const r = rangeOf(a);
    if (r) raw.push({ kind: 'amrit_kalam', name: 'Amrit Kalam', ...r });
  }
  for (const { from, to, part } of unwrapParts(row.choghadiya)) if (['Shubh', 'Labh', 'Amrit'].includes(part.name ?? '')) raw.push({ kind: 'choghadiya', name: `${part.name} Choghadiya`, from, to });
  return raw.flatMap((f) => cut(f, held).filter((p) => Math.floor(p.to) - Math.ceil(p.from) >= MIN).map((p) => ({ ...f, from: Math.ceil(p.from), to: Math.floor(p.to) })));
}

/** Constructive traditional note for days with no clear beginning (keeps Masa and Aaj honest without feeling punitive). */
export function closedDayGuidance(by: RestraintKind | null): string {
  switch (by) {
    case 'amavasya':
      return 'Suits remembrance of ancestors, charity, worship, and quiet reflection.';
    case 'rikta':
      return 'Suits clearing pending tasks, cleaning, and closing out unfinished work.';
    case 'chandrashtama':
    case 'adverse_tara':
      return 'Suits continuing ongoing work, routine duties, study, and steady patience.';
    case 'bhadra':
    case 'vyatipata':
    case 'vaidhriti':
      return 'Suits routine work, worship, and preparation rather than launching something new.';
    default:
      return 'What is already under way continues; keep to routine work and preparation.';
  }
}

export interface Ruling {
  verdict: 'begin' | 'after' | 'none';
  /** the highest rule that decided it, when one restrains the day */
  by: RestraintKind | null;
  line: string;
  /** calm guidance on what suits the day when verdict is 'none' */
  suits: string | null;
  best: Favour | null;
}

/** One ruling for the daylight of the day, so that two limbs never contradict each other on the page. */
export function ruling(row: DayRow, personal: PersonalDay | undefined, fmt: (min: number) => string): Ruling {
  const sun = { from: rangeOf({ start: row.sunrise ?? '06:00:00', end: row.sunset ?? '18:00:00' })?.from ?? 360, to: rangeOf({ start: row.sunrise ?? '06:00:00', end: row.sunset ?? '18:00:00' })?.to ?? 1080 };
  const open = beginnings(row, personal).filter((f) => f.from < sun.to && f.to > sun.from);
  const day = restraints(row, personal).filter((r) => r.order !== 1 && !['yamaganda', 'gulika_kaal', 'dur_muhurta', 'varjyam'].includes(r.kind) && r.from < sun.to && r.to > sun.from);
  const top = day[0] ?? null;
  const best = open.find((f) => f.kind === 'abhijit') ?? open.find((f) => f.kind === 'amrit_kalam') ?? open[0] ?? null;
  const also = [...new Set(day.slice(1).map((r) => r.kind))].filter((k) => k !== top?.kind).map((k) => RESTRAINT[k].name);
  const more = also.length ? ` ${also.join(' and ')} ${also.length > 1 ? 'fall' : 'falls'} today too.` : '';
  if (!best) return { verdict: 'none', by: top?.kind ?? null, line: top ? `${RESTRAINT[top.kind].line}${more}` : 'No clear time to begin in daylight today.', suits: closedDayGuidance(top?.kind ?? null), best: null };
  const at = `${best.name}, ${fmt(best.from)} to ${fmt(best.to)}`;
  if (top) {
    const late = top.from <= sun.from && top.to < sun.to;
    return { verdict: 'after', by: top.kind, line: `${RESTRAINT[top.kind].name} ${late ? `runs until ${fmt(top.to)}. Begin after it` : `begins at ${fmt(top.from)}. Begin before it`}: ${at}.`, suits: null, best };
  }
  return { verdict: 'begin', by: null, line: best.kind === 'abhijit' ? `Begin in ${at}. Rahu Kaal is to be avoided absolutely.` : `Begin in ${at}.`, suits: null, best };
}
