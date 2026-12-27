import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { askPanchang } from '../../../../src/reading/luckyTimes/ask.js';
import { buildDay, clock12 } from '../../../../src/reading/luckyTimes/panchangDay.js';
import { restraints } from '../../../../src/reading/luckyTimes/rules.js';
import { setPlace, type LuckyDeps } from '../../../../src/reading/luckyTimes/service.js';
import type { DayRow } from '../../../../src/reading/luckyTimes/windows.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

interface EvalQuestion {
  id: string;
  tier: 'policy' | 'deterministic' | 'ai';
  category: string;
  text: string;
}

const QUESTIONS = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/happy-hours/questions-60.json'), 'utf8'),
) as EvalQuestion[];

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };

const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!;
const nov09Built = buildDay(nov09, undefined, 12 * 60);
const abhijitTiming = nov09Built.timings.find((t) => t.key === 'abhijit')!;
const rahuTiming = nov09Built.timings.find((t) => t.key === 'rahu_kaal')!;
const abhijitFrom = clock12(abhijitTiming.from);
const abhijitTo = clock12(abhijitTiming.to);
const rahuFrom = clock12(rahuTiming.from);
const rahuTo = clock12(rahuTiming.to);

const GRADE_DAYS = fixture.days.map((d) => ({
  date: d.date,
  tara: { name: 'Sampat', good: true },
  chandra_bala: d.date === '2026-11-16' ? { house_from_moon: 8, good: false } : { house_from_moon: 3, good: true },
  grade: d.date === '2026-11-16' ? 'avoid' : 'good',
  planets: {
    Mo: { sign_index: 3, natal_house: 4, house_from_moon: d.date === '2026-11-16' ? 8 : 3, house_from_sun: 2, retrograde: false },
    Su: { sign_index: 6, natal_house: 7, house_from_moon: 4, house_from_sun: 1, retrograde: false },
  },
}));

function buildMockCopilotResponse(parts: string[]): string {
  const suffix = parts[1] ?? '';
  const focusDate = /FOCUS_DATE:\s*(\d{4}-\d{2}-\d{2})/.exec(suffix)?.[1] ?? '2026-11-09';

  const allowedDates: string[] = [];
  for (const m of suffix.matchAll(/allowedDates=(\[[^\]]*\])/g)) {
    try {
      for (const d of JSON.parse(m[1]!) as string[]) {
        if (!allowedDates.includes(d)) allowedDates.push(d);
      }
    } catch {
      // ignore malformed match
    }
  }
  if (!allowedDates.length) allowedDates.push(focusDate);

  const allowedClocks = new Set<string>();
  for (const m of suffix.matchAll(/allowedClocks=(\[[^\]]*\])/g)) {
    try {
      for (const c of JSON.parse(m[1]!) as string[]) allowedClocks.add(c);
    } catch {
      // ignore malformed match
    }
  }

  const candidateDates = [focusDate, ...allowedDates.filter((d) => d !== focusDate)];
  let chosenDate = focusDate;
  let chosenBest: { name: string; from: number; to: number } | null = null;

  for (const d of candidateDates) {
    if (!allowedDates.includes(d)) continue;
    const row = fixture.days.find((x) => x.date === d);
    if (!row) continue;
    const personal =
      d === '2026-11-16'
        ? { tara: { name: 'Sampat', good: true }, chandra_bala: { house_from_moon: 8, good: false } }
        : { tara: { name: 'Sampat', good: true }, chandra_bala: { house_from_moon: 3, good: true } };
    const built = buildDay(row, personal, null);
    const best = built.ruling.best ?? built.begin[0] ?? null;
    if (best && allowedClocks.has(clock12(best.from)) && allowedClocks.has(clock12(best.to))) {
      chosenDate = d;
      chosenBest = { name: best.name, from: best.from, to: best.to };
      break;
    }
  }

  // Fallback to exact window returned in check_time.nearestBetter / check_time.runningFavour / find_times.matches[0]
  if (!chosenBest) {
    const nbMatch = /"nearestBetter":\s*\{"date":"(\d{4}-\d{2}-\d{2})","name":"([^"]+)","from":(\d+),"to":(\d+)\}/.exec(suffix);
    if (nbMatch) {
      const d = nbMatch[1]!;
      const from = Number(nbMatch[3]);
      const to = Number(nbMatch[4]);
      if (allowedDates.includes(d) && allowedClocks.has(clock12(from)) && allowedClocks.has(clock12(to))) {
        chosenDate = d;
        chosenBest = { name: nbMatch[2]!, from, to };
      }
    }
  }

  const focusRow = fixture.days.find((x) => x.date === focusDate) ?? nov09;
  const focusBuilt = buildDay(focusRow, undefined, null);
  const focusRahu = focusBuilt.timings.find((t) => t.key === 'rahu_kaal') ?? rahuTiming;
  const rahuAllowed = allowedClocks.has(clock12(focusRahu.from)) && allowedClocks.has(clock12(focusRahu.to));

  if (chosenBest) {
    const winFrom = clock12(chosenBest.from);
    const winTo = clock12(chosenBest.to);
    const rahuClause = rahuAllowed
      ? ` Avoid Rahu Kaal on ${focusDate} (${clock12(focusRahu.from)} to ${clock12(focusRahu.to)}).`
      : '';
    return JSON.stringify({
      mode: 'answer',
      say: `On ${chosenDate}, ${chosenBest.name} runs ${winFrom} to ${winTo}.${rahuClause}`,
      card: {
        kind: 'timing',
        title: 'Clear window to begin',
        subtitle: 'Rahu Kaal is avoided',
        rows: [
          {
            label: chosenBest.name,
            date: chosenDate,
            from: chosenBest.from,
            to: chosenBest.to,
            timeText: `${winFrom} to ${winTo}`,
            shubh: true,
          },
        ],
      },
      why: [
        {
          name: chosenBest.name,
          detail: 'Clear of Rahu Kaal and active restraints.',
          source: 'Muhurta Chintamani, ch. 1',
        },
      ],
      show: { view: 'aaj', date: chosenDate },
      rememberOffer: {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: chosenDate,
        from: chosenBest.from,
        to: chosenBest.to,
        windowName: chosenBest.name,
      },
    });
  }

  // No clear beginning in allowedDates: return an honest restraint-only summary with rememberOffer: null
  const rahuText = rahuAllowed ? `${clock12(focusRahu.from)} to ${clock12(focusRahu.to)}` : `${abhijitFrom} to ${abhijitTo}`;
  return JSON.stringify({
    mode: 'answer',
    say: `On ${focusDate}, no clear beginning is open in the checked span.${rahuAllowed ? ` Rahu Kaal runs ${rahuText}.` : ''}`,
    card: {
      kind: 'day',
      title: `Panchang for ${focusDate}`,
      rows: [
        {
          label: rahuAllowed ? 'Rahu Kaal' : 'Checked day',
          date: focusDate,
          timeText: rahuAllowed ? rahuText : focusDate,
          shubh: false,
        },
      ],
    },
    why: [
      {
        name: 'Restraint hierarchy',
        detail: 'Held days are kept for routine duties and preparation.',
        source: 'Muhurta Chintamani, ch. 1',
      },
    ],
    show: { view: 'aaj', date: focusDate },
    rememberOffer: null,
  });
}

describe('60-question Happy Hours Copilot evaluation (offline)', () => {
  let db: ReturnType<typeof fakeLuckyPrisma>;
  let callSpy: ReturnType<typeof vi.fn>;
  const origEnv = { ...process.env };

  beforeEach(async () => {
    process.env = { ...origEnv };
    delete process.env.GEMINI_API_KEY;
    process.env.PLAN_FREE_QUESTIONS = '5';
    db = fakeLuckyPrisma();
    db.auths.set('u_eval', { id: 'u_eval', role: 'user', birth_time_certainty: 'exact' });
    await setPlace({ prisma: db.prisma }, 'u_eval', 'sanjose');

    callSpy = vi.fn(async (opts: { parts?: string[] } = {}) => ({
      text: buildMockCopilotResponse(opts.parts ?? []),
      usage: {
        model: 'gemini-2.5-flash',
        promptTokens: 1200,
        cachedTokens: 1050,
        outputTokens: 120,
        thoughtTokens: 0,
      },
      finishReason: 'STOP',
      ttftMs: 50,
      stoppedForLoop: false,
    }));
  });

  afterEach(() => {
    process.env = origEnv;
  });

  function makeDeps(): LuckyDeps & { call: typeof callSpy } {
    const engine = vi.fn(async (type: string) => {
      if (type === 'daily_grade') {
        return {
          natal: { moon_sign_index: 1, moon_star_number: 4, lagna_sign_index: 0, sun_sign_index: 6 },
          days: GRADE_DAYS,
        };
      }
      return { days: fixture.days };
    });
    return {
      prisma: db.prisma,
      engine,
      natalFor: async () => ({ kundliId: 'k_eval', fields: {} }),
      now: () => new Date('2026-11-09T20:00:00Z'), // Monday 12:00 PST
      call: callSpy,
    };
  }

  it('fixture contains exactly 60 unique questions across policy, deterministic, and ai tiers', () => {
    expect(QUESTIONS).toHaveLength(60);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(60);
    expect(QUESTIONS.filter((q) => q.tier === 'policy').length).toBeGreaterThanOrEqual(8);
    expect(QUESTIONS.filter((q) => q.tier === 'deterministic').length).toBeGreaterThanOrEqual(25);
    expect(QUESTIONS.filter((q) => q.tier === 'ai').length).toBeGreaterThanOrEqual(25);
  });

  it('handles all 8 policy and 26 Tier 1 lookups with zero AI calls even when HAPPY_HOURS_AI=1', async () => {
    process.env.HAPPY_HOURS_AI = '1';
    const deps = makeDeps();

    for (const q of QUESTIONS.filter((x) => x.tier === 'policy' || x.tier === 'deterministic')) {
      const res = await askPanchang(deps, 'u_eval', { text: q.text, confirmQuota: true }, { call: callSpy } as never);
      expect(res.status, q.id).toBe('ok');
      if (res.status !== 'ok') continue;
      expect(res.tier, q.id).toBe(q.tier);
      expect(res.say.length, q.id).toBeGreaterThan(5);
    }

    expect(callSpy).toHaveBeenCalledTimes(0);
  });

  it('routes all 26 Tier 2 compound/multi-day queries through mocked copilot when HAPPY_HOURS_AI=1', async () => {
    process.env.HAPPY_HOURS_AI = '1';
    process.env.PLANS_ENABLED = '0';
    const deps = makeDeps();

    for (const q of QUESTIONS.filter((x) => x.tier === 'ai')) {
      const res = await askPanchang(deps, 'u_eval', { text: q.text, confirmQuota: true }, { call: callSpy } as never);
      expect(res.status, q.id).toBe('ok');
      if (res.status !== 'ok') continue;
      expect(res.tier, q.id).toBe('ai');
      expect(res.say, q.id).not.toMatch(/\b(radha|pyjhora|jhora)\b/i);
      if (res.rememberOffer) {
        const offerRow = fixture.days.find((d) => d.date === res.rememberOffer!.date) ?? nov09;
        const offerPersonal =
          res.rememberOffer.date === '2026-11-16'
            ? { chandra_bala: { house_from_moon: 8, good: false }, tara: { name: 'Sampat', good: true } }
            : undefined;
        for (const h of restraints(offerRow, offerPersonal)) {
          expect(
            Math.min(res.rememberOffer.to, h.to) - Math.max(res.rememberOffer.from, h.from),
            `${q.id} (${res.rememberOffer.date} ${h.kind})`,
          ).toBeLessThanOrEqual(0);
        }
      }
    }

    expect(callSpy).toHaveBeenCalledTimes(26);
    // Stable PII-free prefix placed in parts[0] with cachePrefix: true
    const firstCallOpts = callSpy.mock.calls[0]![0] as { parts: string[]; cachePrefix?: boolean };
    expect(firstCallOpts.cachePrefix).toBe(true);
    expect(firstCallOpts.parts[0]!.length).toBeGreaterThanOrEqual(3600);
  });

  it('answers Tier 2 queries deterministically with 0 AI calls when HAPPY_HOURS_AI=0', async () => {
    process.env.HAPPY_HOURS_AI = '0';
    const deps = makeDeps();
    const sample = QUESTIONS.filter((x) => x.tier === 'ai').slice(0, 5);
    for (const q of sample) {
      const res = await askPanchang(deps, 'u_eval', { text: q.text }, { call: callSpy } as never);
      expect(res.status).toBe('ok');
      if (res.status === 'ok') expect(res.tier).toBe('deterministic');
    }
    expect(callSpy).toHaveBeenCalledTimes(0);
  });

  it('falls back transparently to Tier 1 and releases QuestionGate quota on verifier failure or model error', async () => {
    process.env.HAPPY_HOURS_AI = '1';
    process.env.PLANS_ENABLED = '1';
    const now = new Date('2026-11-09T20:00:00Z');
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    db.billingAccounts.set('u_eval', {
      user_id: 'u_eval',
      desired_plan: 'free',
      is_paid: false,
      question_quota: 5,
      questions_used_this_month: 0,
      usage_month_start: monthStart,
    });
    const deps = makeDeps();

    // Case 1: Pre-tap quota confirmation prompt when confirmQuota === false
    const confirmPrompt = await askPanchang(
      deps,
      'u_eval',
      { text: QUESTIONS.find((q) => q.tier === 'ai')!.text, confirmQuota: false },
      { call: callSpy } as never,
    );
    expect(confirmPrompt.status).toBe('ok');
    if (confirmPrompt.status === 'ok') {
      expect(confirmPrompt.confirmQuotaRequired).toBe(true);
      expect(confirmPrompt.quotaNotice?.uses).toBe(1);
      expect(confirmPrompt.quotaNotice?.remaining).toBe(5);
    }
    expect(callSpy).toHaveBeenCalledTimes(0);
    expect(db.billingAccounts.get('u_eval')!.questions_used_this_month).toBe(0);

    // Case 2: Hallucinated clock rejected by verifier (both initial call and single retry) -> Tier 1 fallback + quota released
    const badHallucination = {
      text: JSON.stringify({
        mode: 'answer',
        say: 'Begin at 2:17 am for guaranteed success.',
      }),
      usage: { model: 'gemini-2.5-flash', promptTokens: 1100, cachedTokens: 900, outputTokens: 40, thoughtTokens: 0 },
      finishReason: 'STOP',
      ttftMs: 40,
      stoppedForLoop: false,
    };
    callSpy.mockResolvedValueOnce(badHallucination).mockResolvedValueOnce(badHallucination);
    const hallucinated = await askPanchang(
      deps,
      'u_eval',
      { text: QUESTIONS.find((q) => q.tier === 'ai')!.text, confirmQuota: true },
      { call: callSpy } as never,
    );
    expect(hallucinated.status).toBe('ok');
    if (hallucinated.status === 'ok') {
      expect(hallucinated.tier).toBe('deterministic');
      expect(hallucinated.say).not.toContain('2:17 am');
    }
    expect(db.billingAccounts.get('u_eval')!.questions_used_this_month).toBe(0);

    // Case 3: Model throws timeout -> Tier 1 fallback + quota released
    callSpy.mockRejectedValueOnce(new Error('Request aborted due to timeout'));
    const errored = await askPanchang(
      deps,
      'u_eval',
      { text: QUESTIONS.find((q) => q.tier === 'ai')!.text, confirmQuota: true },
      { call: callSpy } as never,
    );
    expect(errored.status).toBe('ok');
    if (errored.status === 'ok') expect(errored.tier).toBe('deterministic');
    expect(db.billingAccounts.get('u_eval')!.questions_used_this_month).toBe(0);

    // Case 4: Exhausted quota -> status: 'quota_exhausted'
    db.billingAccounts.set('u_eval', {
      user_id: 'u_eval',
      desired_plan: 'free',
      is_paid: false,
      question_quota: 5,
      questions_used_this_month: 5,
      usage_month_start: monthStart,
    });
    const exhausted = await askPanchang(
      deps,
      'u_eval',
      { text: QUESTIONS.find((q) => q.tier === 'ai')!.text, confirmQuota: true },
      { call: callSpy } as never,
    );
    expect(exhausted.status).toBe('quota_exhausted');
  });
});
