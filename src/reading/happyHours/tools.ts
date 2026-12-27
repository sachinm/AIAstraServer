/**
 * Pure read-only Muhurta primitives for Happy Hours (SPEC.md §4.2).
 * Zero DB reads, zero LLM calls, zero astrological derivations: every time, limb, and restraint comes from
 * stored engine DayRow + PersonalDay via `rules.ts`, `windows.ts`, `scenarios.ts`, and `panchangDay.ts`.
 */
import { buildDay, clock12, type PanchangDay } from '../luckyTimes/panchangDay.js';
import {
  abhijitHolds,
  beginnings,
  closedDayGuidance,
  RESTRAINT,
  restraints,
  ruling,
  type Favour,
  type Restraint,
  type Ruling,
  type Span,
} from '../luckyTimes/rules.js';
import { scenarioById } from '../luckyTimes/scenarios.js';
import { starName, tithiMeaning } from '../luckyTimes/significance.js';
import { rangeOf, scenarioDay, toMin, type DayRow, type PersonalDay } from '../luckyTimes/windows.js';
import type {
  FindTimesOutput,
  MuhurtaCard,
  MuhurtaCardRow,
  RememberOffer,
  TimeCheckOutput,
  WhyRuleItem,
} from './types.js';

export interface DayBundle {
  date: string;
  row: DayRow;
  personal?: PersonalDay;
}

export interface DayToolOutput {
  date: string;
  day: PanchangDay;
  restraints: Array<{ kind: string; name: string; order: number; from: number; to: number; line: string; source: string }>;
  dayLongRestraints: Array<{ kind: string; name: string; order: number; line: string; source: string }>;
  allowedClocks: string[];
  allowedDates: string[];
}

export interface MonthDaySummary {
  date: string;
  weekday: string;
  tithi: string | null;
  star: string | null;
  mark: 'Amavasya' | 'Purnima' | 'Ekadashi' | null;
  rahuKaal: { from: number; to: number; text: string } | null;
  abhijit: { from: number; to: number; text: string } | null;
  ruling: Ruling;
  bestWindow: { name: string; from: number; to: number; text: string } | null;
  chandraHouse: number | null;
  taraName: string | null;
  taraGood: boolean | null;
}

export interface MonthToolOutput {
  from: string;
  today: string;
  days: MonthDaySummary[];
  allowedClocks: string[];
  allowedDates: string[];
}

export interface ExplainRulesOutput {
  date: string;
  ruling: Ruling;
  restraints: Array<{ kind: string; name: string; order: number; from: number; to: number; text: string; line: string; source: string }>;
  dayLongRestraints: Array<{ kind: string; name: string; order: number; line: string; source: string }>;
  openWindows: Array<{ kind: string; name: string; from: number; to: number; text: string }>;
  limbs: PanchangDay['limbs'];
  focusTiming: PanchangDay['timings'][number] | null;
  why: WhyRuleItem[];
  allowedClocks: string[];
  allowedDates: string[];
}

const DAY_NAMES_UTC = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function addClockMin(set: Set<string>, min: number | null | undefined): void {
  if (typeof min !== 'number' || !Number.isFinite(min)) return;
  set.add(clock12(min));
}

function addSpanClocks(set: Set<string>, from: number | null | undefined, to: number | null | undefined): void {
  addClockMin(set, from);
  addClockMin(set, to);
}

function spanText(from: number, to: number): string {
  return `${clock12(from)} to ${clock12(to)}`;
}

function dateLabel(iso: string, today: string): string {
  if (iso === today) return 'today';
  const d0 = new Date(`${today}T00:00:00Z`);
  const d1 = new Date(`${iso}T00:00:00Z`);
  const diff = Math.round((d1.getTime() - d0.getTime()) / 86_400_000);
  if (diff === 1) return 'tomorrow';
  const weekday = DAY_NAMES_UTC[d1.getUTCDay()] ?? '';
  return `on ${iso} (${weekday})`;
}

function actDoingLabel(actId: string | null): string {
  if (!actId) return 'beginning';
  const labels: Record<string, string> = {
    'work.sign_contract': 'signing',
    'work.send_resume': 'sending it',
    'work.interview': 'the interview',
    'work.ask_raise': 'asking',
    'work.hard_talk_boss': 'the talk',
    'work.start_project': 'beginning',
    'money.invest_buy': 'buying',
    'travel.set_out': 'setting out',
    'study.exam_submit': 'it',
    'love.first_date': 'meeting',
    'love.ask_out': 'asking',
    'love.clear_air': 'the talk',
    'home.start_routine': 'beginning',
  };
  return labels[actId] ?? scenarioById(actId)?.label.toLowerCase() ?? 'beginning';
}

function restraintRecord(r: Restraint) {
  const meta = RESTRAINT[r.kind];
  return {
    kind: r.kind,
    name: meta.name,
    order: r.order,
    from: Math.round(r.from),
    to: Math.round(r.to),
    line: meta.line,
    source: meta.source,
  };
}

function collectDayClocks(day: PanchangDay, held: readonly Restraint[]): string[] {
  const clocks = new Set<string>();
  addClockMin(clocks, day.nowMin);
  addSpanClocks(clocks, day.sunrise, day.sunset);
  addClockMin(clocks, day.nextSunrise);
  addSpanClocks(clocks, day.moonrise, day.moonset);
  for (const l of day.limbs) addSpanClocks(clocks, l.from, l.to);
  for (const t of day.timings) addSpanClocks(clocks, t.from, t.to);
  for (const b of day.begin) addSpanClocks(clocks, b.from, b.to);
  if (day.ruling.best) addSpanClocks(clocks, day.ruling.best.from, day.ruling.best.to);
  for (const c of day.choghadiya) addSpanClocks(clocks, c.from, c.to);
  for (const h of day.horas) addSpanClocks(clocks, h.from, h.to);
  for (const m of day.muhurtas) addSpanClocks(clocks, m.from, m.to);
  for (const r of held) {
    if (r.order < 5 && r.to - r.from <= 1440) addSpanClocks(clocks, r.from, r.to);
  }
  return [...clocks];
}

export function getDayTool(
  row: DayRow,
  personal?: PersonalDay,
  nowMin: number | null = null,
  opts?: { date?: string },
): DayToolOutput {
  const day = buildDay(row, personal, nowMin);
  const date = opts?.date ?? day.date;
  const held = restraints(row, personal);
  const mappedRestraints = held.map(restraintRecord);
  const dayLongRestraints = mappedRestraints
    .filter((r) => r.order === 5)
    .map(({ kind, name, order, line, source }) => ({ kind, name, order, line, source }));

  return {
    date,
    day,
    restraints: mappedRestraints,
    dayLongRestraints,
    allowedClocks: collectDayClocks(day, held),
    allowedDates: [date],
  };
}

export function getMonthTool(
  days: readonly DayBundle[],
  from: string,
  today: string,
  opts?: { limit?: number },
): MonthToolOutput {
  const clocks = new Set<string>();
  const dates = new Set<string>();
  const slice = opts?.limit && opts.limit > 0 ? days.slice(0, opts.limit) : days;
  const summaries: MonthDaySummary[] = [];

  for (const entry of slice) {
    const { date, row, personal } = entry;
    dates.add(date);
    const rahu = rangeOf(row.rahu_kalam);
    const abhi = abhijitHolds(row) ? rangeOf(row.abhijit) : null;
    const rule = ruling(row, personal, clock12);
    const tithiNum = row.at_sunrise?.tithi?.number ?? row.panchanga_at_noon?.tithi?.number ?? null;
    const starNum = row.at_sunrise?.nakshatra?.number ?? row.panchanga_at_noon?.nakshatra?.number ?? null;
    const mark: MonthDaySummary['mark'] =
      tithiNum === 30 ? 'Amavasya' : tithiNum === 15 ? 'Purnima' : tithiNum === 11 || tithiNum === 26 ? 'Ekadashi' : null;
    const rahuOut = rahu ? { from: Math.round(rahu.from), to: Math.round(rahu.to), text: spanText(rahu.from, rahu.to) } : null;
    const abhiOut = abhi ? { from: Math.round(abhi.from), to: Math.round(abhi.to), text: spanText(abhi.from, abhi.to) } : null;
    const bestOut = rule.best
      ? { name: rule.best.name, from: Math.round(rule.best.from), to: Math.round(rule.best.to), text: spanText(rule.best.from, rule.best.to) }
      : null;

    if (rahuOut) addSpanClocks(clocks, rahuOut.from, rahuOut.to);
    if (abhiOut) addSpanClocks(clocks, abhiOut.from, abhiOut.to);
    if (bestOut) addSpanClocks(clocks, bestOut.from, bestOut.to);
    for (const b of beginnings(row, personal)) addSpanClocks(clocks, b.from, b.to);

    summaries.push({
      date,
      weekday: row.weekday ?? '',
      tithi: row.at_sunrise?.tithi?.name ?? (tithiNum ? tithiMeaning(tithiNum).name : null),
      star: row.at_sunrise?.nakshatra?.name ?? (starNum ? starName(starNum) : null),
      mark,
      rahuKaal: rahuOut,
      abhijit: abhiOut,
      ruling: rule,
      bestWindow: bestOut,
      chandraHouse: personal?.chandra_bala?.house_from_moon ?? null,
      taraName: personal?.tara?.name ?? null,
      taraGood: personal?.tara?.good ?? null,
    });
  }

  return {
    from,
    today,
    days: summaries,
    allowedClocks: [...clocks],
    allowedDates: [...dates],
  };
}

function findNextClearDayWindow(
  nextDays: readonly DayBundle[] | undefined,
  actId: string | null,
  nowDate: string,
  nowMin: number,
): { date: string; name: string; from: number; to: number } | null {
  if (!nextDays?.length) return null;
  const rule = actId ? scenarioById(actId) : null;
  for (const nd of nextDays) {
    const held = restraints(nd.row, nd.personal);
    if (held.some((r) => r.order === 5 || r.kind === 'amavasya')) continue;
    const after = (w: { to: number }) => nd.date !== nowDate || w.to > nowMin + 10;
    if (rule) {
      const win = scenarioDay(nd.row, rule, nd.personal).windows.filter(after).sort((a, b) => b.score - a.score)[0];
      if (win) {
        const abhi = beginnings(nd.row, nd.personal).find((f) => f.kind === 'abhijit' && f.from < win.to && f.to > win.from);
        return { date: nd.date, name: abhi ? 'Abhijit Muhurta' : `${rule.label} window`, from: win.from, to: win.to };
      }
    }
    const open = beginnings(nd.row, nd.personal)
      .filter((f) => f.from >= 300 && f.from < 1260)
      .filter(after);
    const best = open.find((f) => f.kind === 'abhijit') ?? open.find((f) => f.kind === 'amrit_kalam') ?? open[0];
    if (best) return { date: nd.date, name: best.name, from: best.from, to: best.to };
  }
  return null;
}

export function checkTimeTool(
  row: DayRow,
  personal: PersonalDay | undefined,
  actId: string | null,
  date: string,
  minute: number,
  opts: { nowDate: string; nowMin: number; nextDays?: readonly DayBundle[] },
): TimeCheckOutput {
  const clocks = new Set<string>();
  const dates = new Set<string>([date]);
  const sunrise = toMin(row.sunrise);
  const allRestraints = restraints(row, personal);
  const activeRaw = allRestraints.filter((r) => minute >= r.from && minute < r.to);
  const activeRestraints = activeRaw.map(restraintRecord);
  const dayLongRestraints = allRestraints
    .filter((r) => r.order === 5)
    .map((r) => ({
      kind: r.kind,
      name: RESTRAINT[r.kind].name,
      order: r.order,
      line: RESTRAINT[r.kind].line,
      source: RESTRAINT[r.kind].source,
    }));

  const atText = clock12(minute);
  addClockMin(clocks, minute);
  const doing = actDoingLabel(actId);
  const on = dateLabel(date, opts.nowDate);
  const open = beginnings(row, personal).filter((f) => f.kind !== 'choghadiya' || f.from >= (Number.isFinite(sunrise) ? sunrise : 360));
  for (const f of open) addSpanClocks(clocks, f.from, f.to);
  for (const r of activeRaw) {
    if (r.order < 5 && r.to - r.from <= 1440) addSpanClocks(clocks, r.from, r.to);
  }

  const sameDayNext =
    open.find((f) => f.from >= minute) ??
    [...open].reverse().find((f) => f.to <= minute && (date !== opts.nowDate || f.to > opts.nowMin));
  const futureNext = !sameDayNext ? findNextClearDayWindow(opts.nextDays, actId, opts.nowDate, opts.nowMin) : null;
  const nearestBetter: TimeCheckOutput['nearestBetter'] = sameDayNext
    ? { date, name: sameDayNext.name, from: Math.round(sameDayNext.from), to: Math.round(sameDayNext.to) }
    : futureNext;
  if (nearestBetter) {
    dates.add(nearestBetter.date);
    addSpanClocks(clocks, nearestBetter.from, nearestBetter.to);
  }

  const runningFavourRaw: Favour | null = activeRestraints.length === 0 ? (open.find((f) => minute >= f.from && minute < f.to) ?? null) : null;
  const runningFavour: TimeCheckOutput['runningFavour'] = runningFavourRaw
    ? { name: runningFavourRaw.name, kind: runningFavourRaw.kind, from: Math.round(runningFavourRaw.from), to: Math.round(runningFavourRaw.to) }
    : null;
  if (runningFavour) addSpanClocks(clocks, runningFavour.from, runningFavour.to);

  const why: WhyRuleItem[] = [];
  for (const r of activeRestraints) {
    why.push({
      name: r.name,
      detail: r.order < 5 && r.to - r.from <= 1440 ? `${r.line} (${spanText(r.from, r.to)})` : r.line,
      source: r.source,
    });
  }
  for (const d of dayLongRestraints) {
    if (!why.some((w) => w.name === d.name)) {
      why.push({ name: d.name, detail: d.line, source: d.source });
    }
  }
  if (runningFavour) {
    why.push({
      name: runningFavour.name,
      detail: `Favourable window running until ${clock12(runningFavour.to)}.`,
      source: 'Muhurta Chintamani (Shubhashubha Prakarana)',
    });
  } else if (nearestBetter) {
    why.push({
      name: nearestBetter.name,
      detail: `Next clear window ${nearestBetter.date === date ? 'on the same day' : `on ${nearestBetter.date}`}: ${spanText(nearestBetter.from, nearestBetter.to)}.`,
      source: 'Muhurta Chintamani (Shubhashubha Prakarana)',
    });
  }

  const rows: MuhurtaCardRow[] = [
    {
      label: `Checked time (${atText})`,
      detail: activeRestraints.length
        ? `Held by ${activeRestraints.map((r) => r.name).join(' and ')}`
        : runningFavour
          ? `Inside ${runningFavour.name}`
          : 'No restraint active, no special muhurta running',
      date,
      from: minute,
      to: minute,
      timeText: atText,
      shubh: activeRestraints.length ? false : runningFavour ? true : null,
    },
  ];
  for (const r of activeRestraints.slice(0, 2)) {
    rows.push({
      label: r.name,
      detail: r.line,
      date,
      from: r.order < 5 ? r.from : null,
      to: r.order < 5 ? r.to : null,
      timeText: r.order === 5 || r.to - r.from > 2000 ? 'All day' : spanText(r.from, r.to),
      shubh: false,
    });
  }
  if (runningFavour) {
    rows.push({
      label: runningFavour.name,
      detail: `Open for ${doing}`,
      date,
      from: runningFavour.from,
      to: runningFavour.to,
      timeText: spanText(runningFavour.from, runningFavour.to),
      shubh: true,
    });
  } else if (nearestBetter && rows.length < 5) {
    rows.push({
      label: nearestBetter.name,
      detail: nearestBetter.date === date ? 'Clear window on this day' : `Next clear window (${nearestBetter.date})`,
      date: nearestBetter.date,
      from: nearestBetter.from,
      to: nearestBetter.to,
      timeText: spanText(nearestBetter.from, nearestBetter.to),
      shubh: true,
    });
  }

  const scenarioLabel = (actId ? scenarioById(actId)?.label : null) ?? 'Beginning';
  let rememberOffer: RememberOffer | null = null;
  if (actId && runningFavour) {
    rememberOffer = {
      act: actId,
      actLabel: scenarioLabel,
      date,
      from: runningFavour.from,
      to: runningFavour.to,
      windowName: runningFavour.name,
    };
  } else if (actId && nearestBetter) {
    rememberOffer = {
      act: actId,
      actLabel: scenarioLabel,
      date: nearestBetter.date,
      from: nearestBetter.from,
      to: nearestBetter.to,
      windowName: nearestBetter.name,
    };
  }

  let verdict: TimeCheckOutput['verdict'] = 'neutral';
  let fixedTimeGuidance: string | null = null;
  let say: string;

  if (activeRestraints.length > 0) {
    verdict = 'restraint';
    const top = activeRestraints[0]!;
    const secondaryTimed = activeRestraints
      .slice(1)
      .filter((x) => x.order < 5 && x.kind !== top.kind);
    const dayLongList = dayLongRestraints.filter((d) => d.kind !== top.kind);
    const lead =
      top.order === 1
        ? `No. ${atText} ${on} falls in Rahu Kaal. Begin nothing in it; it ends at ${clock12(top.to)}.`
        : `Do not begin at ${atText} ${on}. ${top.line}${
            top.order === 5 || top.to - top.from > 2000
              ? ''
              : ` It ends ${top.to >= 1440 ? 'after midnight' : `at ${clock12(top.to)}`}.`
          }`;
    const secondaryText = secondaryTimed.length
      ? ` ${secondaryTimed.map((x) => x.name).join(' and ')} also runs then.`
      : '';
    const dayLongWarning = dayLongList.length
      ? ` ${dayLongList.map((d) => d.name).join(' and ')} also holds all day and closes the rest of the day${
          top.order < 5 && top.to < 1440 ? ` after ${top.name} ends at ${clock12(top.to)}` : ''
        }.`
      : '';

    const betterLine = nearestBetter
      ? nearestBetter.date === date
        ? ` ${nearestBetter.name} is open ${spanText(nearestBetter.from, nearestBetter.to)}.`
        : ` The next clear window is on ${nearestBetter.date} in ${nearestBetter.name}, ${spanText(nearestBetter.from, nearestBetter.to)}.`
      : ' I find no clear time to begin that day.';

    if (dayLongRestraints.length > 0 || top.kind === 'amavasya' || top.kind === 'rikta') {
      fixedTimeGuidance = nearestBetter
        ? `Keep ${date} for preparation, review, and routine duties rather than a fresh start; plan the opening step for ${nearestBetter.date} in ${nearestBetter.name} (${spanText(nearestBetter.from, nearestBetter.to)}).`
        : closedDayGuidance(dayLongRestraints[0]?.kind as never ?? (top.kind as never));
    } else if (top.to < 1440) {
      fixedTimeGuidance = nearestBetter && nearestBetter.date === date
        ? `Prepare notes or paperwork beforehand, and step into ${doing} right after ${top.name} ends at ${clock12(top.to)} (such as ${nearestBetter.name}, ${spanText(nearestBetter.from, nearestBetter.to)}).`
        : `Hold off until ${top.name} ends at ${clock12(top.to)}, and use the earlier time only to prepare.`;
    } else {
      fixedTimeGuidance = 'Keep to routine preparation and move the opening step to the next clear day.';
    }

    say = `${lead}${secondaryText}${dayLongWarning}${betterLine}`.trim();
  } else if (runningFavour) {
    verdict = 'clear';
    fixedTimeGuidance = `Complete routine checks beforehand so you begin ${doing} cleanly inside ${runningFavour.name} before ${clock12(runningFavour.to)}.`;
    say = `Yes. ${atText} ${on} is in ${runningFavour.name}, which holds until ${clock12(runningFavour.to)}. A good time for ${doing}.`;
  } else {
    verdict = 'neutral';
    const better = nearestBetter
      ? nearestBetter.date === date
        ? ` ${nearestBetter.name} is open ${spanText(nearestBetter.from, nearestBetter.to)}.`
        : ` The next clear window is on ${nearestBetter.date} in ${nearestBetter.name}, ${spanText(nearestBetter.from, nearestBetter.to)}.`
      : '';
    fixedTimeGuidance = nearestBetter
      ? `If your schedule is flexible, move ${doing} to ${nearestBetter.name} (${spanText(nearestBetter.from, nearestBetter.to)}); otherwise keep the step measured and avoid later restraints.`
      : `Nothing forbids ${atText} ${on}; keep the step measured and avoid later restraints.`;
    say = `Nothing forbids ${atText} ${on}, but no favourable muhurta runs then.${better}`.trim();
  }

  const card: MuhurtaCard = {
    kind: 'timing',
    title: `${scenarioLabel} · ${atText}`,
    subtitle: `${date}${row.weekday ? ` (${row.weekday})` : ''}`,
    rows: rows.slice(0, 5),
  };

  return {
    date,
    minute,
    atText,
    actId,
    doing,
    verdict,
    activeRestraints,
    dayLongRestraints,
    runningFavour,
    nearestBetter,
    fixedTimeGuidance,
    say,
    card,
    why,
    rememberOffer,
    allowedClocks: [...clocks],
    allowedDates: [...dates],
  };
}

export function findTimesTool(
  days: readonly DayBundle[],
  actId: string | null,
  from: string,
  to: string,
  opts: { nowDate: string; nowMin: number; limit?: number },
): FindTimesOutput {
  const clocks = new Set<string>();
  const dates = new Set<string>();
  const rule = actId ? scenarioById(actId) : null;
  const doing = actDoingLabel(actId);
  const limit = Math.min(Math.max(1, opts.limit ?? 5), 5);
  const matches: FindTimesOutput['matches'] = [];

  for (const { date, row, personal } of days) {
    if (date < from || date > to) continue;
    dates.add(date);
    const rahu = rangeOf(row.rahu_kalam);
    const rahuSpan: Span | null = rahu ? { from: Math.round(rahu.from), to: Math.round(rahu.to) } : null;
    if (rahuSpan) addSpanClocks(clocks, rahuSpan.from, rahuSpan.to);

    const held = restraints(row, personal);
    if (held.some((r) => r.order === 5 || r.kind === 'amavasya')) continue;

    const after = (w: { to: number }) => date !== opts.nowDate || w.to > opts.nowMin + 10;
    const openAbhijit = beginnings(row, personal)
      .filter((f) => f.from >= 300 && f.from < 1260)
      .filter(after)
      .find((f) => f.kind === 'abhijit');

    if (rule) {
      const best = scenarioDay(row, rule, personal).windows.filter(after).sort((a, b) => b.score - a.score)[0];
      if (best) {
        const hasAbhijit = Boolean(openAbhijit && openAbhijit.from < best.to && openAbhijit.to > best.from);
        const name = hasAbhijit ? `${rule.label} · Abhijit Muhurta` : rule.label;
        matches.push({ date, name, from: Math.round(best.from), to: Math.round(best.to), rahuKaal: rahuSpan });
        addSpanClocks(clocks, best.from, best.to);
      }
    } else if (openAbhijit) {
      matches.push({ date, name: 'Abhijit Muhurta', from: Math.round(openAbhijit.from), to: Math.round(openAbhijit.to), rahuKaal: rahuSpan });
      addSpanClocks(clocks, openAbhijit.from, openAbhijit.to);
    } else {
      const firstOpen = beginnings(row, personal).filter((f) => f.from >= 300 && f.from < 1260).filter(after)[0];
      if (firstOpen) {
        matches.push({ date, name: firstOpen.name, from: Math.round(firstOpen.from), to: Math.round(firstOpen.to), rahuKaal: rahuSpan });
        addSpanClocks(clocks, firstOpen.from, firstOpen.to);
      }
    }
  }

  const topMatches = matches.slice(0, limit);
  const rows: MuhurtaCardRow[] = topMatches.map((m) => ({
    label: m.date,
    detail: m.rahuKaal ? `${m.name} (Rahu Kaal ${spanText(m.rahuKaal.from, m.rahuKaal.to)} set aside)` : m.name,
    date: m.date,
    from: m.from,
    to: m.to,
    timeText: spanText(m.from, m.to),
    shubh: true,
  }));

  const why: WhyRuleItem[] = [
    {
      name: 'Restraint hierarchy',
      detail: 'Rahu Kaal, Amavasya, Bhadra, Rikta, Vyatipata/Vaidhriti, and any active Chandrashtama or Adverse Tara are excluded first.',
      source: 'Muhurta Chintamani, ch. 1; B.V. Raman, Muhurta',
    },
  ];
  if (rule) {
    why.push({ name: rule.label, detail: 'Matched against tithi, nakshatra, weekday, hora, yoga, and karana.', source: rule.source });
  }

  const first = topMatches[0];
  const scenarioLabel = rule?.label ?? 'Beginning';
  const rememberOffer: RememberOffer | null =
    first && actId
      ? {
          act: actId,
          actLabel: scenarioLabel,
          date: first.date,
          from: first.from,
          to: first.to,
          windowName: first.name,
        }
      : null;

  const say = topMatches.length
    ? `${topMatches
        .slice(0, 3)
        .map((m) => `${dateLabel(m.date, opts.nowDate).replace(/^./, (c) => c.toUpperCase())}, ${spanText(m.from, m.to)} (${m.name})`)
        .join('. ')}. Rahu Kaal is already set aside.`
    : `I find no clear time for ${doing} between ${from} and ${to}.`;

  const card: MuhurtaCard = {
    kind: 'shortlist',
    title: rule ? `${rule.label} · Clear Windows` : 'Clear Muhurta Windows',
    subtitle: `${from} to ${to}`,
    rows,
  };

  return {
    from,
    to,
    actId,
    doing,
    matches: topMatches,
    say,
    card,
    why,
    rememberOffer,
    allowedClocks: [...clocks],
    allowedDates: [...dates],
  };
}

export function explainRulesTool(
  row: DayRow,
  personal?: PersonalDay,
  windowKey?: string,
): ExplainRulesOutput {
  const day = buildDay(row, personal, null);
  const held = restraints(row, personal);
  const clocks = new Set<string>(collectDayClocks(day, held));

  const restraintRows = held.map((r) => {
    const rec = restraintRecord(r);
    const text = r.order === 5 || r.to - r.from > 2000 ? 'All day' : spanText(rec.from, rec.to);
    if (r.order < 5 && r.to - r.from <= 1440) addSpanClocks(clocks, rec.from, rec.to);
    return { ...rec, text };
  });

  const dayLongRestraints = restraintRows
    .filter((r) => r.order === 5)
    .map(({ kind, name, order, line, source }) => ({ kind, name, order, line, source }));

  const openWindows = day.begin.map((b) => {
    addSpanClocks(clocks, b.from, b.to);
    return { kind: b.kind, name: b.name, from: b.from, to: b.to, text: spanText(b.from, b.to) };
  });

  const focusTiming = windowKey ? (day.timings.find((t) => t.key === windowKey) ?? null) : null;
  const why: WhyRuleItem[] = [];
  for (const r of restraintRows) {
    why.push({ name: r.name, detail: `${r.line}${r.text !== 'All day' ? ` (${r.text})` : ''}`, source: r.source });
  }
  for (const l of day.limbs) {
    why.push({
      name: `${l.limb.toUpperCase()}: ${l.name}`,
      detail: l.forbids ? `Forbids: ${l.forbids}` : l.favours ? `Favours: ${l.favours}` : l.gloss,
      source: l.source,
    });
  }

  return {
    date: day.date,
    ruling: day.ruling,
    restraints: restraintRows,
    dayLongRestraints,
    openWindows,
    limbs: day.limbs,
    focusTiming,
    why,
    allowedClocks: [...clocks],
    allowedDates: [day.date],
  };
}
