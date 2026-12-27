/**
 * Hard Temporal & Restraint Verifier for Happy Hours Copilot (SPEC.md §2.4, §4.2).
 * Every AI reply passes through here before reaching the user or committing quota:
 * - Redacts internal engine names (`aiastra_radha`, `pyjhora`, `jhora`, `radha`)
 * - Validates verbatim clock and date provenance against `toolRecords`
 * - Enforces absolute `restraints()` zero-overlap on every `shubh: true` card row and `rememberOffer`
 * - Rejects % scores, x/10 scores, weather metaphors, > 1 question, and > 5 card rows
 */
import { clock12 } from '../luckyTimes/panchangDay.js';
import { restraints, ruling } from '../luckyTimes/rules.js';
import { scenarioById } from '../luckyTimes/scenarios.js';
import type { DayRow, PersonalDay } from '../luckyTimes/windows.js';
import { redactEngineTerms } from '../self/words.js';
import type {
  CopilotRawResponse,
  CopilotVerificationResult,
  MuhurtaCard,
  MuhurtaCardRow,
  RememberOffer,
  ToolCallRecord,
  WhyRuleItem,
} from './types.js';

const PERCENT_RE = /\d+(?:\.\d+)?\s*%/;
const OUT_OF_TEN_RE = /\b\d+(?:\.\d+)?\s*\/\s*10\b/;
const WEATHER_RE = /\b(forecast|forecasts|forecasted|forecasting|storm|storms|stormy|sunny|rainy|rainclouds|climate|weather)\b/i;

const AMPM_CLOCK_RE = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/gi;
const H24_CLOCK_RE = /\b(\d{1,2}):(\d{2})\b/g;
const ISO_DATE_RE = /\b(\d{4}-\d{2}-\d{2})\b/g;

const MONTH_MAP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

const MONTH_DAY_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi;
const DAY_MONTH_RE =
  /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;

const VALID_VIEWS = new Set(['aaj', 'panchang', 'muhurta', 'masa', 'bhava']);

function normMin(m: number): number {
  return ((Math.round(m) % 1440) + 1440) % 1440;
}

export function parseClockToMinutes(token: string): number | null {
  const s = token.trim().toLowerCase();
  const ampm = /^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)$/.exec(s);
  if (ampm) {
    let h = Number(ampm[1]);
    const min = Number(ampm[2] ?? 0);
    if (h < 1 || h > 12 || min < 0 || min > 59) return null;
    const isPm = ampm[3]!.startsWith('p');
    if (isPm && h < 12) h += 12;
    if (!isPm && h === 12) h = 0;
    return h * 60 + min;
  }
  const h24 = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (h24) {
    const h = Number(h24[1]);
    const min = Number(h24[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }
  return null;
}

function extractClocks(text: string): Array<{ raw: string; min: number | null }> {
  const found: Array<{ raw: string; min: number | null }> = [];
  const covered: Array<[number, number]> = [];
  AMPM_CLOCK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AMPM_CLOCK_RE.exec(text))) {
    covered.push([m.index, m.index + m[0].length]);
    found.push({ raw: m[0], min: parseClockToMinutes(m[0]) });
  }
  H24_CLOCK_RE.lastIndex = 0;
  while ((m = H24_CLOCK_RE.exec(text))) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (covered.some(([a, b]) => start >= a && end <= b)) continue;
    found.push({ raw: m[0], min: parseClockToMinutes(m[0]) });
  }
  return found;
}

function extractDates(text: string): { isos: string[]; monthDays: Array<{ raw: string; mmdd: string }> } {
  const isos: string[] = [];
  const monthDays: Array<{ raw: string; mmdd: string }> = [];
  ISO_DATE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ISO_DATE_RE.exec(text))) {
    isos.push(m[1]!);
  }
  MONTH_DAY_RE.lastIndex = 0;
  while ((m = MONTH_DAY_RE.exec(text))) {
    const mm = MONTH_MAP[m[1]!.toLowerCase()];
    const day = Number(m[2]);
    if (mm && day >= 1 && day <= 31) {
      monthDays.push({ raw: m[0], mmdd: `${mm}-${String(day).padStart(2, '0')}` });
    }
  }
  DAY_MONTH_RE.lastIndex = 0;
  while ((m = DAY_MONTH_RE.exec(text))) {
    const day = Number(m[1]);
    const mm = MONTH_MAP[m[2]!.toLowerCase()];
    if (mm && day >= 1 && day <= 31) {
      monthDays.push({ raw: m[0], mmdd: `${mm}-${String(day).padStart(2, '0')}` });
    }
  }
  return { isos, monthDays };
}

function countQuestions(text: string): number {
  let n = 0;
  for (const ch of text) if (ch === '?') n += 1;
  return n;
}

function checkSanctity(text: string, label: string, violations: string[]): void {
  if (!text) return;
  if (PERCENT_RE.test(text)) violations.push(`percentage_score_forbidden:${label}`);
  if (OUT_OF_TEN_RE.test(text)) violations.push(`numeric_rating_forbidden:${label}`);
  if (WEATHER_RE.test(text)) violations.push(`weather_metaphor_forbidden:${label}`);
}

function sanitizeCard(card: MuhurtaCard): MuhurtaCard {
  const rows: MuhurtaCardRow[] = card.rows.map((r) => ({
    label: redactEngineTerms(String(r.label ?? '').trim()),
    ...(r.detail != null ? { detail: redactEngineTerms(String(r.detail)) } : {}),
    ...(r.date != null ? { date: String(r.date) } : {}),
    ...(typeof r.from === 'number' ? { from: Math.round(r.from) } : {}),
    ...(typeof r.to === 'number' ? { to: Math.round(r.to) } : {}),
    timeText: redactEngineTerms(String(r.timeText ?? '').trim()),
    shubh: r.shubh === true ? true : r.shubh === false ? false : null,
  }));
  return {
    kind: card.kind,
    title: redactEngineTerms(String(card.title ?? '').trim()),
    ...(card.subtitle != null ? { subtitle: redactEngineTerms(String(card.subtitle)) } : {}),
    rows,
  };
}

function sanitizeWhy(why: readonly WhyRuleItem[] | undefined): WhyRuleItem[] {
  if (!Array.isArray(why)) return [];
  return why
    .filter((w) => w && typeof w.name === 'string' && typeof w.detail === 'string')
    .map((w) => ({
      name: redactEngineTerms(w.name.trim()),
      detail: redactEngineTerms(w.detail.trim()),
      source: redactEngineTerms(String(w.source ?? 'Muhurta tradition').trim()),
    }));
}

function sanitizeRememberOffer(offer: RememberOffer): RememberOffer {
  return {
    act: offer.act,
    actLabel: redactEngineTerms(String(offer.actLabel ?? '').trim()),
    date: offer.date,
    from: Math.round(offer.from),
    to: Math.round(offer.to),
    windowName: redactEngineTerms(String(offer.windowName ?? '').trim()),
  };
}

export function verifyCopilotReply(
  raw: CopilotRawResponse,
  ctx: {
    toolRecords: ToolCallRecord[];
    dayRowsByDate: Map<string, { row: DayRow; personal?: PersonalDay }>;
  },
): CopilotVerificationResult {
  const violations: string[] = [];

  if (!raw || raw.mode !== 'answer') {
    return { ok: false, violations: ['invalid_mode'] };
  }

  const say = redactEngineTerms(typeof raw.say === 'string' ? raw.say.trim() : '');
  if (!say) {
    return { ok: false, violations: ['empty_say'] };
  }

  // Allowed clocks & dates from tools called in this turn
  const allowedMinutes = new Set<number>();
  const allowedDates = new Set<string>();
  const allowedMonthDays = new Set<string>();

  for (const rec of ctx.toolRecords ?? []) {
    for (const c of rec.allowedClocks ?? []) {
      const m = parseClockToMinutes(c);
      if (m !== null) allowedMinutes.add(m);
    }
    for (const d of rec.allowedDates ?? []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        allowedDates.add(d);
        allowedMonthDays.add(d.slice(5, 10));
      }
    }
  }

  checkSanctity(say, 'say', violations);

  let card: MuhurtaCard | null = null;
  if (raw.card) {
    if (!Array.isArray(raw.card.rows)) {
      violations.push('invalid_card_rows');
    } else {
      if (raw.card.rows.length > 5) {
        violations.push(`too_many_card_rows:${raw.card.rows.length}`);
      }
      card = sanitizeCard(raw.card);
      checkSanctity(card.title, 'card.title', violations);
      if (card.subtitle) checkSanctity(card.subtitle, 'card.subtitle', violations);
      for (let i = 0; i < card.rows.length; i++) {
        const r = card.rows[i]!;
        checkSanctity(r.label, `card.rows[${i}].label`, violations);
        if (r.detail) checkSanctity(r.detail, `card.rows[${i}].detail`, violations);
        checkSanctity(r.timeText, `card.rows[${i}].timeText`, violations);
      }
    }
  }

  const why = sanitizeWhy(raw.why);
  for (let i = 0; i < why.length; i++) {
    checkSanctity(why[i]!.detail, `why[${i}].detail`, violations);
  }

  const ask =
    raw.ask && typeof raw.ask.question === 'string' && raw.ask.question.trim()
      ? {
          question: redactEngineTerms(raw.ask.question.trim()),
          chips: Array.isArray(raw.ask.chips)
            ? raw.ask.chips.map((c) => redactEngineTerms(String(c).trim())).filter(Boolean).slice(0, 6)
            : [],
        }
      : undefined;

  if (ask) checkSanctity(ask.question, 'ask.question', violations);

  const totalQuestions = countQuestions(say) + (ask ? Math.max(1, countQuestions(ask.question)) : 0);
  if (totalQuestions > 1) {
    violations.push(`too_many_questions:${totalQuestions}`);
  }

  // Provenance check on clocks and dates across say, card, show, rememberOffer
  const textSurfaces: Array<[string, string]> = [['say', say]];
  if (card) {
    textSurfaces.push(['card.title', card.title]);
    if (card.subtitle) textSurfaces.push(['card.subtitle', card.subtitle]);
    card.rows.forEach((r, idx) => {
      textSurfaces.push([`card.rows[${idx}].timeText`, r.timeText]);
      if (r.date) {
        if (!allowedDates.has(r.date)) violations.push(`unverified_date:card.rows[${idx}]:${r.date}`);
      }
    });
  }

  for (const [surface, text] of textSurfaces) {
    for (const clk of extractClocks(text)) {
      if (clk.min === null || !allowedMinutes.has(clk.min)) {
        violations.push(`unverified_clock:${surface}:${clk.raw}`);
      }
    }
    const dates = extractDates(text);
    for (const iso of dates.isos) {
      if (!allowedDates.has(iso)) {
        violations.push(`unverified_date:${surface}:${iso}`);
      }
    }
    for (const md of dates.monthDays) {
      if (!allowedMonthDays.has(md.mmdd)) {
        violations.push(`unverified_date:${surface}:${md.raw}`);
      }
    }
  }

  let show: NonNullable<CopilotVerificationResult['sanitized']>['show'] | undefined;
  if (raw.show && typeof raw.show.view === 'string' && VALID_VIEWS.has(raw.show.view)) {
    if (raw.show.date) {
      if (!allowedDates.has(raw.show.date)) {
        violations.push(`unverified_date:show:${raw.show.date}`);
      }
    }
    show = {
      view: raw.show.view,
      ...(raw.show.date ? { date: raw.show.date } : {}),
    };
  }

  // Absolute restraints() overlap check on every recommended window (card.rows[*].shubh === true)
  const fallbackSingleDate = allowedDates.size === 1 ? [...allowedDates][0] : undefined;
  if (card) {
    card.rows.forEach((r, idx) => {
      if (r.shubh !== true) return;
      const date = r.date ?? fallbackSingleDate;
      const entry = date ? ctx.dayRowsByDate.get(date) : undefined;
      const hasBounds = typeof r.from === 'number' && typeof r.to === 'number';
      if (entry && (card!.kind === 'day' || !hasBounds)) {
        const dayRuling = ruling(entry.row, entry.personal, clock12);
        if (dayRuling.verdict === 'none') {
          violations.push(`closed_day_marked_shubh:card.rows[${idx}]:${date}:${dayRuling.by ?? 'none'}`);
        }
      }
      if (!hasBounds) {
        if (card!.kind === 'timing' || card!.kind === 'shortlist') {
          violations.push(`invalid_shubh_window_bounds:card.rows[${idx}]`);
        }
        return;
      }
      const fromMin = r.from as number;
      const toMin = r.to as number;
      if (toMin <= fromMin) {
        violations.push(`invalid_shubh_window_bounds:card.rows[${idx}]`);
        return;
      }
      if (!allowedMinutes.has(normMin(fromMin)) || !allowedMinutes.has(normMin(toMin))) {
        violations.push(`unverified_shubh_window_clock:card.rows[${idx}]`);
      }
      if (!date || !entry) {
        violations.push(`unverified_shubh_window_date:card.rows[${idx}]`);
        return;
      }
      for (const rest of restraints(entry.row, entry.personal)) {
        const overlap = Math.min(toMin, rest.to) - Math.max(fromMin, rest.from);
        if (overlap > 0) {
          violations.push(`restraint_overlap:card.rows[${idx}]:${date}:${rest.kind}`);
        }
      }
    });
  }

  // Absolute restraints() overlap check on rememberOffer
  let rememberOffer: RememberOffer | null | undefined;
  if (raw.rememberOffer) {
    const ro = sanitizeRememberOffer(raw.rememberOffer);
    if (!scenarioById(ro.act)) {
      violations.push(`invalid_remember_act:${ro.act}`);
    }
    if (!allowedDates.has(ro.date)) {
      violations.push(`unverified_date:rememberOffer:${ro.date}`);
    }
    if (typeof ro.from !== 'number' || typeof ro.to !== 'number' || ro.to <= ro.from) {
      violations.push('invalid_remember_bounds');
    } else {
      if (!allowedMinutes.has(normMin(ro.from)) || !allowedMinutes.has(normMin(ro.to))) {
        violations.push('unverified_clock:rememberOffer');
      }
      const entry = ctx.dayRowsByDate.get(ro.date);
      if (!entry) {
        violations.push(`unverified_remember_date:${ro.date}`);
      } else {
        for (const rest of restraints(entry.row, entry.personal)) {
          const overlap = Math.min(ro.to, rest.to) - Math.max(ro.from, rest.from);
          if (overlap > 0) {
            violations.push(`restraint_overlap:rememberOffer:${ro.date}:${rest.kind}`);
          }
        }
      }
    }
    rememberOffer = ro;
  } else if (raw.rememberOffer === null) {
    rememberOffer = null;
  }

  if (violations.length > 0) {
    return { ok: false, violations: [...new Set(violations)] };
  }

  return {
    ok: true,
    violations: [],
    sanitized: {
      say,
      card,
      why,
      ...(ask ? { ask } : {}),
      ...(show ? { show } : {}),
      ...(rememberOffer !== undefined ? { rememberOffer } : {}),
    },
  };
}
