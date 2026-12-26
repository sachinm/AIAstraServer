/**
 * The ask bar (docs/happy-hours/02 Stage 2): a typed or spoken question about time, answered from the stored days by the
 * rules of rules.ts. No model is called. The question is not stored or logged.
 */
import { buildDay, clock12, forYou, getMonth, hereOf, hinduToday, MONTH_DAYS, rowsFor } from './panchangDay.js';
import { beginnings, RESTRAINT, restraints, type Favour } from './rules.js';
import { scenarioById } from './scenarios.js';
import { addDays, personalDays, type LuckyDeps } from './service.js';
import { scenarioDay } from './windows.js';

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
}
export type AskResult = { status: 'no_place' | 'not_ready' | 'empty' } | ({ status: 'ok' } & AskReply);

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
  const m = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?=\W|$)/.exec(t) ?? /\b(?:at|by|around|from)\s+(\d{1,2})(?:[:.](\d{2}))?\b(?!\s*(?:st|nd|rd|th|days?|weeks?))/.exec(t) ?? /\b(\d{1,2}):(\d{2})\b/.exec(t);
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

const DAY_NAME = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const when = (iso: string, today: string) => (iso === today ? 'today' : iso === addDays(today, 1) ? 'tomorrow' : `on ${DAY_NAME(iso)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function askPanchang(deps: LuckyDeps, userId: string, body: { text?: unknown; date?: unknown; context?: unknown }): Promise<AskResult> {
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_ASK_CHARS) : '';
  if (!text) return { status: 'empty' };
  const t = text.toLowerCase().replace(/[’']/g, "'");
  const prev = (body.context && typeof body.context === 'object' ? body.context : {}) as AskContext;
  const reply = (say: string, extra: Partial<AskReply> = {}): AskResult => ({ status: 'ok', say, context: prev, ...extra });

  if (/\b(emergency|ambulance|chest pain|bleeding|suicid|kill myself|hurt myself)\b/.test(t)) return reply('Please get help now. Call your local emergency number. Never wait for a muhurta when someone needs care.');
  if (/\b(surgery|operation|doctor|hospital|medicine|treatment|c-section|delivery)\b/.test(t)) return reply('Follow your doctor’s timing. Care is never delayed for a muhurta.');
  if (/\b(wedding|marriage|get married|griha pravesh|housewarming|naming ceremony|namkaran|mundan)\b/.test(t)) return reply('That muhurta should be set by your family priest or astrologer, with the charts of everyone concerned. I can show you the Panchang of any day you are considering.', { show: { view: 'masa' } });
  if (/\bshould i (quit|resign|leave|invest|marry|divorce|break up|move|accept|take)\b/.test(t)) return reply('That is a question for your chart, not for the Panchang. Ask it in the full reading. Once you have decided, I can tell you when to begin.', { handoff: true });

  const here = await hereOf(deps, userId);
  if (!here) return { status: 'no_place' };
  const now = await hinduToday(deps, userId, here);
  const named = parseDate(t, now.date);
  const act = ACTS.find(([re]) => re.test(t)) ?? null;
  const actId = act?.[1] ?? (typeof prev.act === 'string' && scenarioById(prev.act) ? prev.act : null);
  const doing = ACTS.find(([, id]) => id === actId)?.[2] ?? 'beginning';
  const isNow = /\b(right now|now)\b/.test(t);
  const time = parseTime(t) ?? (isNow ? now.nowMin : null);
  const range = /\b(this week|next week|next few days|which day|what day|best day|this month|which days)\b/.test(t);
  const follow = /^(and|what about|how about)\b/.test(t);
  const date = named ?? (typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : follow && prev.date ? prev.date : now.date);
  if (date < addDays(here.today, -7) || date > addDays(here.today, MONTH_DAYS)) return reply('I hold the Panchang for the next thirty days. Choose a day within them.', { show: { view: 'masa' } });
  const natal = deps.natalFor ? await deps.natalFor(userId).catch(() => null) : null;
  const on = when(date, now.date);
  const context: AskContext = { act: actId, date, time };

  // the next Amavasya, Purnima, Ekadashi or Chandrashtama
  const mark = /\bamavas/.test(t) ? 'Amavasya' : /\b(purnima|poornima|full moon)/.test(t) ? 'Purnima' : /\bekadashi/.test(t) ? 'Ekadashi' : /\bchandrashtam/.test(t) ? 'Chandrashtama' : null;
  if (mark) {
    for (let i = 0; i < MONTH_DAYS; i += 10) {
      const m = await getMonth(deps, userId, { from: addDays(here.today, i) });
      const hit = m.status === 'ok' ? m.days.find((d) => (mark === 'Chandrashtama' ? d.you?.chandra === 8 : d.mark === mark)) : undefined;
      if (hit) return reply(`${mark} is ${when(hit.date, now.date)}.${mark === 'Amavasya' ? ' No auspicious beginnings that day.' : mark === 'Purnima' ? ' Begin only after Bhadra has ended.' : mark === 'Chandrashtama' ? ' Begin nothing new that day.' : ''}`, { show: { view: mark === 'Chandrashtama' ? 'masa' : 'aaj', date: hit.date }, context });
    }
    return reply(mark === 'Chandrashtama' && !natal ? 'I need your birth details to tell you that.' : `I do not find ${mark} in the next thirty days I hold.`, { context });
  }

  // a choice of day
  if (range || (/\b(when|best time|good time|shubh|muhurat|muhurta)\b/.test(t) && !named && !time && actId)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(now.date, i + (/\bnext week\b/.test(t) ? 7 : 0)));
    const rows = await rowsFor(deps, userId, here, days);
    const personal = await personalDays(deps, userId, here.preset, days, natal);
    const found: Array<{ date: string; name: string; from: number; to: number }> = [];
    for (const d of days) {
      const row = rows.get(d);
      if (!row) continue;
      const p = personal.get(d);
      const after = (w: { to: number }) => d !== now.date || w.to > now.nowMin + 10;
      const rule = actId ? scenarioById(actId) : null;
      const held = restraints(row, p).some((r) => r.order === 5);
      const best = held ? undefined : rule ? scenarioDay(row, rule, p).windows.filter(after).sort((a, b) => b.score - a.score)[0] : undefined;
      const open: Favour | undefined = beginnings(row, p).filter((f) => f.from >= 300 && f.from < 1260).filter(after).find((f) => f.kind === 'abhijit');
      if (best) found.push({ date: d, name: open && open.from < best.to && open.to > best.from ? 'with Abhijit Muhurta' : '', from: best.from, to: best.to });
      else if (!rule && open) found.push({ date: d, name: 'Abhijit Muhurta', from: open.from, to: open.to });
    }
    if (!found.length) return reply(`I find no clear time for ${doing} in those seven days. The month shows the days that follow.`, { show: { view: 'masa' }, context });
    const list = found.slice(0, 3).map((f) => `${cap(when(f.date, now.date))}, ${clock12(f.from)} to ${clock12(f.to)}${f.name ? `, ${f.name}` : ''}`);
    return reply(`${list.join('. ')}. Rahu Kaal is already set aside.`, { show: { view: 'aaj', date: found[0]!.date }, context: { ...context, date: found[0]!.date } });
  }

  const row = (await rowsFor(deps, userId, here, [date])).get(date);
  if (!row) return { status: 'not_ready' };
  const p = (await personalDays(deps, userId, here.preset, [date], natal)).get(date);
  const day = buildDay(row, p, date === now.date ? now.nowMin : null);
  const show = { view: 'aaj' as View, date };

  // a named thing of the day
  const wanted: Array<[RegExp, string]> = [[/\brahu/, 'rahu_kaal'], [/\babhi[jz]/, 'abhijit'], [/\b(gulik|kuligai)/, 'gulika_kaal'], [/\byama?gand/, 'yamaganda'], [/\bbrahma/, 'brahma'], [/\bvarjy/, 'varjyam'], [/\bdur ?muh/, 'dur_muhurta'], [/\bbhadra|\bvishti/, 'bhadra'], [/\bamrit ka/, 'amrit_kalam']];
  const key = time === null || isNow ? wanted.find(([re]) => re.test(t))?.[1] : undefined;
  if (key) {
    const hits = day.timings.filter((x) => x.key === key);
    if (!hits.length) return reply(`${key === 'bhadra' ? 'Bhadra does not run' : 'It does not fall'} ${on}.`, { show, context });
    const spans = hits.map((x) => `${clock12(x.from)} to ${clock12(x.to)}`).join(', and ');
    const h = hits[0]!;
    return reply(`${h.name} ${on} is ${spans}. ${h.held ? `${h.held}.` : key === 'rahu_kaal' ? 'Begin nothing in it.' : h.shubh ? '' : 'Begin nothing auspicious in it.'}`.trim(), { show, context });
  }
  if (/\b(choghadiya|chaughadiya|hora)\b/.test(t)) {
    const list = /hora/.test(t) ? day.horas : day.choghadiya;
    const at = time ?? (date === now.date ? now.nowMin : null);
    const cur = at === null ? undefined : list.find((x) => at >= x.from && at < x.to);
    return reply(cur ? `${cur.name}${/hora/.test(t) ? '' : ' Choghadiya'} runs until ${clock12(cur.to)}. ${cur.note}.` : `Here they are for ${DAY_NAME(date)}.`, { show: { view: 'muhurta', date }, context });
  }
  const limbName = (['tithi', 'nakshatra', 'yoga', 'karana'] as const).find((l) => t.includes(l)) ?? (/\bstar\b/.test(t) ? 'nakshatra' : null);
  if (limbName) {
    const l = day.limbs.find((x) => x.limb === limbName);
    if (l) return reply(`${cap(on)}, ${limbName === 'tithi' ? `${l.facts[0]![1].replace(' Paksha', '')} ` : ''}${l.name}${l.to ? ` until ${clock12(l.to)}` : ''}${l.then ? `, then ${l.then}` : ''}. ${l.forbids ? `It forbids: ${l.forbids.toLowerCase()}.` : l.favours ? `It favours: ${l.favours.toLowerCase()}.` : ''}`.trim(), { show: { view: 'panchang', date }, context });
  }
  if (/\bsun(rise|set)\b/.test(t)) return reply(`Sunrise ${on} is ${clock12(day.sunrise)} and sunset ${clock12(day.sunset)}.`, { show: { view: 'panchang', date }, context });
  if (/\b(my rashi|for me|my chart|my lagna|my sign|my star)\b/.test(t) && time === null && !act) {
    const y = forYou(p);
    return y ? reply(`${y.chandraBala.line} ${y.tara.line} Chandra passes through your ${y.houses[0]!.house === 1 ? 'first' : `${y.houses[0]!.house}th`.replace('2th', '2nd').replace('3th', '3rd')} house, ${y.houses[0]!.life.toLowerCase()}.`, { show, context }) : reply('I need your birth details to relate the day to you.', { show, context });
  }

  // a fixed time
  if (time !== null) {
    const held = restraints(row, p).filter((r) => time >= r.from && time < r.to);
    const at = clock12(time);
    const open = beginnings(row, p).filter((f) => f.kind !== 'choghadiya' || f.from >= day.sunrise);
    const next = open.find((f) => f.from >= time) ?? [...open].reverse().find((f) => f.to <= time && (date !== now.date || f.to > now.nowMin));
    const better = next ? ` ${next.name} is open ${clock12(next.from)} to ${clock12(next.to)}.` : '';
    if (held.length) {
      const h = held[0]!;
      const name = RESTRAINT[h.kind].name;
      const others = held.slice(1).find((x) => x.order < 5 && x.kind !== h.kind);
      const lead = h.order === 1 ? `No. ${at} ${on} falls in Rahu Kaal. Begin nothing in it; it ends at ${clock12(h.to)}.` : `Do not begin at ${at} ${on}. ${RESTRAINT[h.kind].line}${h.order === 5 || h.to - h.from > 2000 ? '' : ` It ends ${h.to >= 1440 ? 'after midnight' : `at ${clock12(h.to)}`}.`}`;
      return reply(`${lead}${others ? ` ${RESTRAINT[others.kind].name} also runs then${name === '' ? '' : ''}.` : ''}${better || ' I find no clear time to begin that day.'}`, { show, context });
    }
    const inside = open.find((f) => time >= f.from && time < f.to);
    if (inside) return reply(`Yes. ${at} ${on} is in ${inside.name}, which holds until ${clock12(inside.to)}. A good time for ${doing}.`, { show, context });
    return reply(`Nothing forbids ${at} ${on}, but no favourable muhurta runs then.${better}`, { show, context });
  }

  if (act || /\b(good day|begin|start|auspicious|shubh|day|today|tomorrow|muhurat|muhurta|time)\b/.test(t) || named) {
    if (!act && !named && !follow && /\b(good time|when)\b/.test(t)) return reply('What do you wish to begin?', { ask: { question: 'What do you wish to begin?', chips: ['Sign an agreement', 'Buy something', 'Travel', 'Start new work'] }, context });
    return reply(`${cap(on)}: ${day.ruling.line}`, { show, context });
  }
  return reply('I can answer about the Panchang: what day it is, Rahu Kaal, Abhijit, and when to begin. For anything else, open the full reading.', { handoff: true, context });
}
