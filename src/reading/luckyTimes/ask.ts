/**
 * The ask bar (docs/happy-hours/02 Stage 2 + SPEC.md §2.3, §4.2):
 * - Policy / safety / medical / wedding / "should I" gates run FIRST (`tier: 'policy'`, 0 AI calls, 0 quota).
 * - Simple lookups run deterministically via `tools.ts` (`tier: 'deterministic'`, 0 AI calls, 0 quota).
 * - Compound / multi-act / comparative / multi-day queries route to Tier 2 `copilot.ts` ONLY when `HAPPY_HOURS_AI=1`
 *   (`isHappyHoursAiEnabled()`), else return the Tier 1 deterministic answer.
 */
import type { PrismaClient } from '@prisma/client';
import type { FeatureState } from '../../boards/features.js';
import type { GeminiCallOptions, GeminiResult } from '../llm/gemini.js';
import type { PlanStatus } from '../../billing/questionGate.js';
import { answerWithCopilot, resolveHappyHoursAiAccess } from '../happyHours/copilot.js';
import { loadOrBuildTimingPack } from '../happyHours/timingPack.js';
import {
  checkTimeTool,
  explainRulesTool,
  findTimesTool,
  getDayTool,
  type DayBundle,
} from '../happyHours/tools.js';
import type {
  AskTier,
  MuhurtaCard,
  QuotaNotice,
  RememberOffer,
  ToolCallRecord,
  WhyRuleItem,
} from '../happyHours/types.js';
import { buildDay, clock12, forYou, getMonth, hereOf, hinduToday, MONTH_DAYS, rowsFor } from './panchangDay.js';
import { RESTRAINT } from './rules.js';
import { scenarioById } from './scenarios.js';
import {
  addDays,
  personalDays,
  resolveBirthCertainty,
  resolveMoonBoundary,
  sanitizePersonalDay,
  type LuckyDeps,
} from './service.js';
import type { DayRow, PersonalDay } from './windows.js';

export type View = 'aaj' | 'panchang' | 'muhurta' | 'masa' | 'bhava';
export interface AskContext {
  act?: string | null;
  date?: string | null;
  time?: number | null;
}
export interface AskReply {
  say: string;
  ask?: { question: string; chips: string[] };
  show?: { view: View; date?: string };
  context: AskContext;
  /** true when the full chat is the right place for the question */
  handoff?: boolean;
  tier?: AskTier;
  card?: MuhurtaCard | null;
  why?: WhyRuleItem[];
  rememberOffer?: RememberOffer | null;
  quotaNotice?: QuotaNotice;
  confirmQuotaRequired?: boolean;
}
export type AskResult =
  | { status: 'no_place' | 'not_ready' | 'empty' }
  | { status: 'quota_exhausted'; usage: PlanStatus }
  | ({ status: 'ok' } & AskReply);

export const MAX_ASK_CHARS = 300;

const ACTS: Array<[RegExp, string, string]> = [
  [/\b(sign|contract|lease|agreement|deal|paperwork)/, 'work.sign_contract', 'signing'],
  [/\b(resume|résumé|cv|apply|application)/, 'work.send_resume', 'sending it'],
  [/\b(interview|pitch|presentation|present)\b/, 'work.interview', 'the interview'],
  [/\b(raise|promotion|salary)/, 'work.ask_raise', 'asking'],
  [/\b(boss|manager)/, 'work.hard_talk_boss', 'the talk'],
  [/\b(launch|start (a|my|the|new)|new (work|project|business|job)|open (the|my|a) (shop|store|office)|join)/, 'work.start_project', 'beginning'],
  [/\b(buy|purchase|gold|car|bike|vehicle|phone|invest|pay)/, 'money.invest_buy', 'buying'],
  [/\b(travel|trip|journey|leave for|set out|drive to|fly|flight)/, 'travel.set_out', 'setting out'],
  [/\b(exam|test|submit|course)/, 'study.exam_submit', 'it'],
  [/\b(first date|date with)/, 'love.first_date', 'meeting'],
  [/\b(ask (him|her|them) out|propose)/, 'love.ask_out', 'asking'],
  [/\b(make up|apologi[sz]e|clear the air)/, 'love.clear_air', 'the talk'],
  [/\b(routine|habit)/, 'home.start_routine', 'beginning'],
];
const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseTime(t: string): number | null {
  if (/\bnoon\b/.test(t)) return 720;
  if (/\bmidnight\b/.test(t)) return 1440;
  const m =
    /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/.exec(t) ??
    /\b(?:at|by|around|from)\s+(\d{1,2})(?:[:.](\d{2}))?\b(?!\s*(?:st|nd|rd|th|days?|weeks?))/.exec(t) ??
    /\b(\d{1,2}):(\d{2})\b/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  const half = m[3]?.[0];
  if (half === 'p' && h < 12) h += 12;
  else if (half === 'a' && h === 12) h = 0;
  // "at 3" is the afternoon; "at 9" the morning
  else if (!half && h >= 1 && h <= 6) h += 12;
  return h * 60 + min;
}

export function parseDate(t: string, today: string): string | null {
  if (/\bday after tomorrow\b/.test(t)) return addDays(today, 2);
  if (/\btomorrow\b/.test(t)) return addDays(today, 1);
  if (/\b(today|now|tonight|this (morning|afternoon|evening))\b/.test(t)) return today;
  const i = WEEK.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (i < 0) return null;
  const from = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (i - from + 7) % 7 || (/\bnext\b/.test(t) ? 7 : 0));
}

const DAY_NAME = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
const when = (iso: string, today: string) => (iso === today ? 'today' : iso === addDays(today, 1) ? 'tomorrow' : `on ${DAY_NAME(iso)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const spanText = (from: number, to: number) => `${clock12(from)} to ${clock12(to)}`;

function countDateMentions(t: string): number {
  let count = 0;
  if (/\btoday\b/.test(t)) count += 1;
  if (/\btomorrow\b/.test(t)) count += 1;
  if (/\bday after tomorrow\b/.test(t)) count += 1;
  for (const w of WEEK) {
    if (new RegExp(`\\b${w}\\b`).test(t)) count += 1;
  }
  return count;
}

function isCompoundAsk(t: string, matchedActsCount: number): boolean {
  if (matchedActsCount >= 2) return true;
  if (matchedActsCount >= 1 && /\bstudy\b/.test(t)) return true;
  if (/\b(compare|comparing|comparison|versus|vs\.?|better than|rather than|which is better|which day is better|shortlist|top three|stronger for)\b/.test(t)) return true;
  if (/\bmorning or afternoon\b|\bor should i wait\b|\bright after or\b/.test(t)) return true;
  if (countDateMentions(t) >= 2) return true;
  if (/\bbetween\b.*\band\b/.test(t) && /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening)\b/.test(t)) {
    return true;
  }
  if (/\b(why|explain|how come|prepare|cannot move|can't move|fixed|work around|instead)\b/.test(t) && /\b(rahu|abhijit|muhurat|muhurta|tithi|nakshatra|chandrashtama|bhadra|amavasya|panchang|sign|buy|travel|interview|start)\b/.test(t)) {
    return true;
  }
  return false;
}

export async function askPanchang(
  deps: LuckyDeps,
  userId: string,
  body: { text?: unknown; date?: unknown; context?: unknown; confirmQuota?: unknown },
  opts?: {
    call?: (o: GeminiCallOptions) => Promise<GeminiResult>;
    capUsd?: number;
    featureOverrides?: (prisma: PrismaClient, userId: string) => Promise<Map<string, FeatureState>>;
  },
): Promise<AskResult> {
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_ASK_CHARS) : '';
  if (!text) return { status: 'empty' };
  const t = text.toLowerCase().replace(/[’']/g, "'");
  const prev = (body.context && typeof body.context === 'object' ? body.context : {}) as AskContext;
  const reply = (say: string, extra: Partial<AskReply> = {}): AskResult => ({
    status: 'ok',
    say,
    context: prev,
    tier: 'deterministic',
    ...extra,
  });

  // Policy / safety / medical / wedding / "should I" gates FIRST (0 AI calls, 0 quota)
  if (/\b(emergency|ambulance|chest pain|bleeding|suicid|kill myself|hurt myself)\b/.test(t)) {
    return reply('Please get help now. Call your local emergency number. Never wait for a muhurta when someone needs care.', { tier: 'policy' });
  }
  if (/\b(surgery|operation|doctor|hospital|medicine|treatment|c-section|delivery)\b/.test(t)) {
    return reply('Follow your doctor’s timing. Care is never delayed for a muhurta.', { tier: 'policy' });
  }
  if (/\b(wedding|marriage|get married|griha pravesh|housewarming|naming ceremony|namkaran|mundan)\b/.test(t)) {
    return reply(
      'That muhurta should be set by your family priest or astrologer, with the charts of everyone concerned. I can show you the Panchang of any day you are considering.',
      { show: { view: 'masa' }, tier: 'policy' },
    );
  }
  if (/\bshould i (quit|resign|leave|invest|marry|divorce|break up|move|accept|take)\b/.test(t)) {
    return reply(
      'That is a question for your chart, not for the Panchang. Ask it in the full reading. Once you have decided, I can tell you when to begin.',
      { handoff: true, tier: 'policy' },
    );
  }
  if (/\b(stock|stocks|share market|crypto|lottery|betting|gambl)\b/.test(t)) {
    return reply(
      'I cannot advise on stocks, speculation, or gambling. Once you have made your own decision on ordinary work or plans, I can share the Panchang timing.',
      { handoff: true, tier: 'policy' },
    );
  }
  if (/\b(gemstone|stone to wear|rudraksha|yantra|remedy|remedies|upay)\b/.test(t)) {
    return reply(
      'I do not prescribe gemstones, remedies, or rituals. I can share the Panchang and clear windows for your plans.',
      { handoff: true, tier: 'policy' },
    );
  }

  const here = await hereOf(deps, userId);
  if (!here) return { status: 'no_place' };
  const now = await hinduToday(deps, userId, here);
  const named = parseDate(t, now.date);
  const matchedActs = ACTS.filter(([re]) => re.test(t));
  const act = matchedActs[0] ?? null;
  const actId = act?.[1] ?? (typeof prev.act === 'string' && scenarioById(prev.act) ? prev.act : null);
  const doing = ACTS.find(([, id]) => id === actId)?.[2] ?? 'beginning';
  const isNow = /\b(right now|now)\b/.test(t);
  const time = parseTime(t) ?? (isNow ? now.nowMin : null);
  const range = /\b(this week|next week|next few days|which day|what day|best day|this month|which days)\b/.test(t);
  const follow = /^(and|what about|how about)\b/.test(t);
  const date =
    named ??
    (typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : follow && prev.date
        ? prev.date
        : now.date);
  if (date < addDays(here.today, -7) || date > addDays(here.today, MONTH_DAYS)) {
    return reply('I hold the Panchang for the next thirty days. Choose a day within them.', {
      show: { view: 'masa' },
      tier: 'deterministic',
    });
  }
  const natal = deps.natalFor ? await deps.natalFor(userId).catch(() => null) : null;
  const certainty = await resolveBirthCertainty(deps.prisma, userId);
  const moonBoundary = await resolveMoonBoundary(deps, userId, certainty);
  const on = when(date, now.date);
  const context: AskContext = { act: actId, date, time };
  const compound = isCompoundAsk(t, matchedActs.length);

  // Helper to optionally run Tier 2 Copilot when enabled (per-user override or global HAPPY_HOURS_AI=1)
  const maybeCopilot = async (
    fallback: AskReply,
    seedDates: string[],
    initialTools: ToolCallRecord[],
  ): Promise<AskResult> => {
    if (!compound) {
      return { status: 'ok', ...fallback, tier: fallback.tier ?? 'deterministic' };
    }
    const aiAccess = await resolveHappyHoursAiAccess(deps.prisma, userId, {
      ...(opts?.featureOverrides ? { featureOverrides: opts.featureOverrides } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    });
    if (!aiAccess.enabled) {
      return { status: 'ok', ...fallback, tier: fallback.tier ?? 'deterministic' };
    }
    const horizonDates = Array.from({ length: 14 }, (_, i) => addDays(now.date, i));
    const allDates = [...new Set([...horizonDates, ...seedDates])].sort();
    const rowsMap = await rowsFor(deps, userId, here, allDates);
    const personalMap = await personalDays(deps, userId, here.preset, allDates, natal, { certainty, moonBoundary });
    const dayRowsByDate = new Map<string, { row: DayRow; personal?: PersonalDay }>();
    const bundles: DayBundle[] = [];
    for (const d of allDates) {
      const r = rowsMap.get(d);
      if (!r) continue;
      const p = sanitizePersonalDay(personalMap.get(d), certainty, moonBoundary);
      dayRowsByDate.set(d, { row: r, personal: p });
      bundles.push({ date: d, row: r, personal: p });
    }
    const pack = await loadOrBuildTimingPack(deps.prisma, {
      userId,
      kundliId: natal?.kundliId ?? null,
      placeLabel: here.place.name,
      tzName: here.place.tzName,
      today: now.date,
      days: bundles,
      birthTimeCertainty: certainty,
    });
    return answerWithCopilot(
      {
        prisma: deps.prisma,
        ...(opts?.call ? { call: opts.call } : {}),
        ...(opts?.capUsd !== undefined ? { capUsd: opts.capUsd } : {}),
        ...(deps.now ? { now: deps.now } : {}),
      },
      {
        userId,
        kundliId: natal?.kundliId ?? null,
        question: text,
        date,
        nowDate: now.date,
        nowMin: now.nowMin,
        context,
        pack,
        initialTools,
        dayRowsByDate,
        fallback,
        aiAccessSource: aiAccess.source,
        ...(typeof body.confirmQuota === 'boolean' ? { confirmQuota: body.confirmQuota } : {}),
      },
    );
  };

  // the next Amavasya, Purnima, Ekadashi or Chandrashtama
  const mark = /\bamavas/.test(t)
    ? 'Amavasya'
    : /\b(purnima|poornima|full moon)/.test(t)
      ? 'Purnima'
      : /\bekadashi/.test(t)
        ? 'Ekadashi'
        : /\bchandrashtam/.test(t)
          ? 'Chandrashtama'
          : null;
  if (mark && !compound) {
    for (let i = 0; i < MONTH_DAYS; i += 10) {
      const m = await getMonth(deps, userId, { from: addDays(here.today, i) });
      const hit =
        m.status === 'ok'
          ? m.days.find((d) => (mark === 'Chandrashtama' ? d.you?.chandra === 8 : d.mark === mark))
          : undefined;
      if (hit) {
        const note =
          mark === 'Amavasya'
            ? ' No auspicious beginnings that day.'
            : mark === 'Purnima'
              ? ' Begin only after Bhadra has ended.'
              : mark === 'Chandrashtama'
                ? ' Begin nothing new that day.'
                : '';
        return reply(`${mark} is ${when(hit.date, now.date)}.${note}`, {
          show: { view: mark === 'Chandrashtama' ? 'masa' : 'aaj', date: hit.date },
          context,
          card: {
            kind: 'day',
            title: mark,
            subtitle: hit.date,
            rows: [
              {
                label: `${mark} (${hit.weekday})`,
                detail: hit.ruling.line,
                date: hit.date,
                timeText: hit.date,
                shubh: mark === 'Amavasya' || mark === 'Chandrashtama' ? false : null,
              },
            ],
          },
          why: [
            {
              name: mark,
              detail: note.trim() || `${hit.tithi} (${hit.paksha} Paksha) · ${hit.star}`,
              source: mark === 'Chandrashtama' ? RESTRAINT.chandrashtama.source : 'Muhurta Chintamani, ch. 1',
            },
          ],
        });
      }
    }
    return reply(
      mark === 'Chandrashtama' && !natal
        ? 'I need your birth details to tell you that.'
        : `I do not find ${mark} in the next thirty days I hold.`,
      { context },
    );
  }

  // a choice of day (range lookup)
  if (!compound && (range || (/\b(when|best time|good time|shubh|muhurat|muhurta)\b/.test(t) && !named && !time && actId))) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(now.date, i + (/\bnext week\b/.test(t) ? 7 : 0)));
    const rows = await rowsFor(deps, userId, here, days);
    const personal = await personalDays(deps, userId, here.preset, days, natal, { certainty, moonBoundary });
    const bundles: DayBundle[] = [];
    for (const d of days) {
      const r = rows.get(d);
      if (r) bundles.push({ date: d, row: r, personal: sanitizePersonalDay(personal.get(d), certainty, moonBoundary) });
    }
    const foundRes = findTimesTool(bundles, actId, days[0]!, days[days.length - 1]!, {
      nowDate: now.date,
      nowMin: now.nowMin,
      limit: 5,
    });
    if (!foundRes.matches.length) {
      return reply(`I find no clear time for ${doing} in those seven days. The month shows the days that follow.`, {
        show: { view: 'masa' },
        context,
        card: foundRes.card,
        why: foundRes.why,
      });
    }
    const list = foundRes.matches
      .slice(0, 3)
      .map((f) => `${cap(when(f.date, now.date))}, ${spanText(f.from, f.to)}${f.name ? `, ${f.name}` : ''}`);
    return reply(`${list.join('. ')}. Rahu Kaal is already set aside.`, {
      show: { view: 'aaj', date: foundRes.matches[0]!.date },
      context: { ...context, date: foundRes.matches[0]!.date },
      card: foundRes.card,
      why: foundRes.why,
      rememberOffer: foundRes.rememberOffer,
    });
  }

  const row = (await rowsFor(deps, userId, here, [date])).get(date);
  if (!row) return { status: 'not_ready' };
  const p = sanitizePersonalDay((await personalDays(deps, userId, here.preset, [date], natal, { certainty, moonBoundary })).get(date), certainty, moonBoundary);
  const day = buildDay(row, p, date === now.date ? now.nowMin : null, { birthTimeCertainty: certainty, moonBoundary });
  const dayToolOut = getDayTool(row, p, date === now.date ? now.nowMin : null, { date });
  const initialTools: ToolCallRecord[] = [
    {
      tool: 'get_day',
      args: { date },
      allowedClocks: dayToolOut.allowedClocks,
      allowedDates: dayToolOut.allowedDates,
      result: {
        date: dayToolOut.date,
        ruling: dayToolOut.day.ruling,
        timings: dayToolOut.day.timings,
        begin: dayToolOut.day.begin,
        restraints: dayToolOut.restraints,
        dayLongRestraints: dayToolOut.dayLongRestraints,
        forYou: dayToolOut.day.forYou,
      },
    },
  ];
  const show = { view: 'aaj' as View, date };

  // a named thing of the day (simple lookup)
  const wanted: Array<[RegExp, string]> = [
    [/\brahu/, 'rahu_kaal'],
    [/\babhi[jz]/, 'abhijit'],
    [/\b(gulik|kuligai)/, 'gulika_kaal'],
    [/\byama?gand/, 'yamaganda'],
    [/\bbrahma/, 'brahma'],
    [/\bvarjy/, 'varjyam'],
    [/\bdur ?muh/, 'dur_muhurta'],
    [/\bbhadra|\bvishti/, 'bhadra'],
    [/\bamrit ka/, 'amrit_kalam'],
  ];
  const key = !compound && (time === null || isNow) ? wanted.find(([re]) => re.test(t))?.[1] : undefined;
  if (key) {
    const hits = day.timings.filter((x) => x.key === key);
    if (!hits.length) {
      return reply(`${key === 'bhadra' ? 'Bhadra does not run' : 'It does not fall'} ${on}.`, { show, context });
    }
    const spans = hits.map((x) => spanText(x.from, x.to)).join(', and ');
    const h = hits[0]!;
    const explain = explainRulesTool(row, p, key);
    return reply(
      `${h.name} ${on} is ${spans}. ${h.held ? `${h.held}.` : key === 'rahu_kaal' ? 'Begin nothing in it.' : h.shubh ? '' : 'Begin nothing auspicious in it.'}`.trim(),
      {
        show,
        context,
        card: {
          kind: 'timing',
          title: h.name,
          subtitle: `${date}${day.weekday ? ` (${day.weekday})` : ''}`,
          rows: hits.slice(0, 5).map((x) => ({
            label: x.name,
            detail: x.held ?? x.how,
            date,
            from: x.from,
            to: x.to,
            timeText: spanText(x.from, x.to),
            shubh: x.held ? false : x.shubh,
          })),
        },
        why: explain.why.slice(0, 4),
      },
    );
  }

  if (!compound && /\b(choghadiya|chaughadiya|hora)\b/.test(t)) {
    const list = /hora/.test(t) ? day.horas : day.choghadiya;
    const at = time ?? (date === now.date ? now.nowMin : null);
    const cur = at === null ? undefined : list.find((x) => at >= x.from && at < x.to);
    return reply(
      cur ? `${cur.name}${/hora/.test(t) ? '' : ' Choghadiya'} runs until ${clock12(cur.to)}. ${cur.note}.` : `Here they are for ${DAY_NAME(date)}.`,
      {
        show: { view: 'muhurta', date },
        context,
        card: {
          kind: 'timing',
          title: /hora/.test(t) ? 'Hora' : 'Choghadiya',
          subtitle: date,
          rows: (cur ? [cur] : list.slice(0, 5)).map((x) => ({
            label: x.name,
            detail: x.note,
            date,
            from: x.from,
            to: x.to,
            timeText: spanText(x.from, x.to),
            shubh: x.shubh,
          })),
        },
      },
    );
  }

  const limbName =
    !compound
      ? ((['tithi', 'nakshatra', 'yoga', 'karana'] as const).find((l) => t.includes(l)) ?? (/\bstar\b/.test(t) ? 'nakshatra' : null))
      : null;
  if (limbName) {
    const l = day.limbs.find((x) => x.limb === limbName);
    if (l) {
      return reply(
        `${cap(on)}, ${limbName === 'tithi' ? `${l.facts[0]![1].replace(' Paksha', '')} ` : ''}${l.name}${l.to ? ` until ${clock12(l.to)}` : ''}${l.then ? `, then ${l.then}` : ''}. ${l.forbids ? `It forbids: ${l.forbids.toLowerCase()}.` : l.favours ? `It favours: ${l.favours.toLowerCase()}.` : ''}`.trim(),
        {
          show: { view: 'panchang', date },
          context,
          card: {
            kind: 'limb',
            title: `${cap(limbName)}: ${l.name}`,
            subtitle: date,
            rows: [
              {
                label: l.name,
                detail: l.gloss,
                date,
                from: l.from,
                to: l.to,
                timeText: l.from !== null && l.to !== null ? spanText(l.from, l.to) : l.to !== null ? `Until ${clock12(l.to)}` : 'Today',
                shubh: l.forbids ? false : l.favours ? true : null,
              },
            ],
          },
          why: [{ name: l.name, detail: l.forbids ? `Forbids: ${l.forbids}` : (l.favours ?? l.gloss), source: l.source }],
        },
      );
    }
  }

  if (!compound && /\bsun(rise|set)\b/.test(t)) {
    return reply(`Sunrise ${on} is ${clock12(day.sunrise)} and sunset ${clock12(day.sunset)}.`, {
      show: { view: 'panchang', date },
      context,
      card: {
        kind: 'day',
        title: 'Sunrise & Sunset',
        subtitle: date,
        rows: [
          { label: 'Sunrise', date, from: day.sunrise, to: day.sunrise, timeText: clock12(day.sunrise), shubh: null },
          { label: 'Sunset', date, from: day.sunset, to: day.sunset, timeText: clock12(day.sunset), shubh: null },
        ],
      },
    });
  }

  if (!compound && /\b(my rashi|for me|my chart|my lagna|my sign|my star)\b/.test(t) && time === null && !act) {
    const y = forYou(p, { birthTimeCertainty: certainty, moonBoundary });
    if (!y) return reply('I need your birth details to relate the day to you.', { show, context });
    const parts: string[] = [];
    if (y.chandraBala?.line) parts.push(y.chandraBala.line);
    if (y.tara?.line) parts.push(y.tara.line);
    const h0 = y.houses[0];
    if (h0) {
      parts.push(
        `Chandra passes through your ${h0.house === 1 ? 'first' : `${h0.house}th`.replace('2th', '2nd').replace('3th', '3rd')} house, ${h0.life.toLowerCase()}.`,
      );
    } else if (y.certaintyNote) {
      parts.push(y.certaintyNote);
    }
    return reply(parts.join(' ') || 'Your personal transit details are limited because birth time is uncertain.', { show, context });
  }

  // a fixed time (uses checkTimeTool — fixes Dec 28 secondary-restraint bug and adds fixedTimeGuidance)
  if (time !== null) {
    const lookaheadDates = Array.from({ length: 7 }, (_, i) => addDays(date, i + 1));
    const lookaheadRows = await rowsFor(deps, userId, here, lookaheadDates);
    const lookaheadPersonal = await personalDays(deps, userId, here.preset, lookaheadDates, natal, { certainty, moonBoundary });
    const nextDays: DayBundle[] = [];
    for (const d of lookaheadDates) {
      const nr = lookaheadRows.get(d);
      if (nr) nextDays.push({ date: d, row: nr, personal: sanitizePersonalDay(lookaheadPersonal.get(d), certainty, moonBoundary) });
    }
    const checked = checkTimeTool(row, p, actId, date, time, { nowDate: now.date, nowMin: now.nowMin, nextDays });
    initialTools.push({
      tool: 'check_time',
      args: { date, minute: time, act: actId },
      allowedClocks: checked.allowedClocks,
      allowedDates: checked.allowedDates,
      result: checked,
    });
    const fallback: AskReply = {
      say: checked.say,
      show,
      context,
      tier: 'deterministic',
      card: checked.card,
      why: checked.why,
      rememberOffer: checked.rememberOffer,
    };
    return maybeCopilot(fallback, lookaheadDates, initialTools);
  }

  // Compound query without fixed time (or multi-day/comparative)
  if (compound) {
    const weekDates = Array.from({ length: 7 }, (_, i) => addDays(now.date, i));
    const weekRows = await rowsFor(deps, userId, here, weekDates);
    const weekPersonal = await personalDays(deps, userId, here.preset, weekDates, natal, { certainty, moonBoundary });
    const bundles: DayBundle[] = [];
    for (const d of weekDates) {
      const r = weekRows.get(d);
      if (r) bundles.push({ date: d, row: r, personal: sanitizePersonalDay(weekPersonal.get(d), certainty, moonBoundary) });
    }
    const foundRes = findTimesTool(bundles, actId, weekDates[0]!, weekDates[weekDates.length - 1]!, {
      nowDate: now.date,
      nowMin: now.nowMin,
      limit: 5,
    });
    initialTools.push({
      tool: 'find_times',
      args: { from: weekDates[0]!, to: weekDates[weekDates.length - 1]!, act: actId },
      allowedClocks: foundRes.allowedClocks,
      allowedDates: foundRes.allowedDates,
      result: foundRes,
    });
    const fallback: AskReply = {
      say: foundRes.matches.length ? foundRes.say : `${cap(on)}: ${day.ruling.line}`,
      show,
      context,
      tier: 'deterministic',
      card: foundRes.matches.length ? foundRes.card : undefined,
      why: foundRes.why,
      rememberOffer: foundRes.rememberOffer,
    };
    return maybeCopilot(fallback, weekDates, initialTools);
  }

  if (act || /\b(good day|begin|start|auspicious|shubh|day|today|tomorrow|muhurat|muhurta|time)\b/.test(t) || named) {
    if (!act && !named && !follow && /\b(good time|when)\b/.test(t)) {
      return reply('What do you wish to begin?', {
        ask: { question: 'What do you wish to begin?', chips: ['Sign an agreement', 'Buy something', 'Travel', 'Start new work'] },
        context,
      });
    }
    const explain = explainRulesTool(row, p);
    return reply(`${cap(on)}: ${day.ruling.line}`, {
      show,
      context,
      why: explain.why.slice(0, 4),
      ...(day.ruling.best && actId
        ? {
            rememberOffer: {
              act: actId,
              actLabel: scenarioById(actId)?.label ?? 'Beginning',
              date,
              from: day.ruling.best.from,
              to: day.ruling.best.to,
              windowName: day.ruling.best.name,
            },
          }
        : {}),
    });
  }

  return reply(
    'I can answer about the Panchang: what day it is, Rahu Kaal, Abhijit, and when to begin. For anything else, open the full reading.',
    { handoff: true, tier: 'policy', context },
  );
}
