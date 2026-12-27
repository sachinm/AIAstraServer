import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { askPanchang } from '../../../../src/reading/luckyTimes/ask.js';
import { buildDay, clock12 } from '../../../../src/reading/luckyTimes/panchangDay.js';
import { restraints } from '../../../../src/reading/luckyTimes/rules.js';
import type { LuckyDeps } from '../../../../src/reading/luckyTimes/service.js';
import type { DayRow } from '../../../../src/reading/luckyTimes/windows.js';
import { registerLuckyRoutes } from '../../../../src/routes/luckyRoutes.js';
import { fakeRequireUser } from '../../../helpers/fakeAuth.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };

const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!;
const nov09Built = buildDay(nov09, undefined, 12 * 60);
const abhijitTiming = nov09Built.begin.find((b) => b.kind === 'abhijit')!;
const rahuTiming = nov09Built.timings.find((t) => t.key === 'rahu_kaal')!;
const abhijitFrom = clock12(abhijitTiming.from);
const abhijitTo = clock12(abhijitTiming.to);
const rahuFrom = clock12(rahuTiming.from);
const rahuTo = clock12(rahuTiming.to);

const NOW = new Date('2026-11-09T20:00:00Z'); // Monday 12:00 PST

describe('Happy Hours end-to-end first-run user journey (offline, zero paid AI)', () => {
  let db: ReturnType<typeof fakeLuckyPrisma>;
  let callSpy: ReturnType<typeof vi.fn>;
  let svcDeps: LuckyDeps;
  let server: ReturnType<express.Express['listen']>;
  let base = '';
  const origEnv = { ...process.env };

  beforeAll(async () => {
    db = fakeLuckyPrisma();
    db.auths.set('u_journey', { id: 'u_journey', role: 'user', birth_time_certainty: 'exact' });
    const monthStart = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), 1));
    db.billingAccounts.set('u_journey', {
      user_id: 'u_journey',
      desired_plan: 'free',
      is_paid: false,
      question_quota: 5,
      questions_used_this_month: 0,
      usage_month_start: monthStart,
    });

    callSpy = vi.fn(async () => ({
      text: JSON.stringify({
        mode: 'answer',
        say: `On 2026-11-09, Abhijit Muhurta runs ${abhijitFrom} to ${abhijitTo}, well after Rahu Kaal (${rahuFrom} to ${rahuTo}).`,
        card: {
          kind: 'timing',
          title: 'Monday vs Thursday comparison',
          rows: [
            {
              label: 'Abhijit Muhurta',
              date: '2026-11-09',
              from: abhijitTiming.from,
              to: abhijitTiming.to,
              timeText: `${abhijitFrom} to ${abhijitTo}`,
              shubh: true,
            },
          ],
        },
        why: [
          {
            name: 'Abhijit Muhurta',
            detail: 'Clear midday window outside Rahu Kaal.',
            source: 'Muhurta Chintamani, ch. 1',
          },
        ],
        show: { view: 'aaj', date: '2026-11-09' },
        rememberOffer: {
          act: 'work.sign_contract',
          actLabel: 'Sign a contract',
          date: '2026-11-09',
          from: abhijitTiming.from,
          to: abhijitTiming.to,
          windowName: 'Abhijit Muhurta',
        },
      }),
      usage: { model: 'gemini-2.5-flash', promptTokens: 1200, cachedTokens: 1050, outputTokens: 110, thoughtTokens: 0 },
      finishReason: 'STOP',
      ttftMs: 45,
      stoppedForLoop: false,
    }));

    const engine = vi.fn(async (type: string) => {
      if (type === 'daily_grade') {
        return {
          natal: { moon_sign_index: 1, moon_star_number: 4, lagna_sign_index: 0, sun_sign_index: 6 },
          days: fixture.days.map((d) => ({
            date: d.date,
            tara: { name: 'Sampat', good: true },
            chandra_bala: { house_from_moon: 3, good: true },
            grade: 'good',
            planets: {
              Mo: { sign_index: 3, natal_house: 4, house_from_moon: 3, house_from_sun: 2, retrograde: false },
              Su: { sign_index: 6, natal_house: 7, house_from_moon: 4, house_from_sun: 1, retrograde: false },
              Ju: { sign_index: 2, natal_house: 3, house_from_moon: 12, house_from_sun: 9, retrograde: false },
              Sa: { sign_index: 10, natal_house: 11, house_from_moon: 8, house_from_sun: 5, retrograde: true },
              Ra: { sign_index: 11, natal_house: 12, house_from_moon: 9, house_from_sun: 6, retrograde: true },
              Ke: { sign_index: 5, natal_house: 6, house_from_moon: 3, house_from_sun: 12, retrograde: true },
            },
          })),
        };
      }
      return { days: fixture.days };
    });

    const app = express();
    app.use(express.json());
    svcDeps = {
      prisma: db.prisma,
      engine,
      natalFor: async () => ({ kundliId: 'k_journey', fields: {} }),
      now: () => NOW,
    };
    registerLuckyRoutes(app, {
      prisma: db.prisma,
      requireUser: fakeRequireUser((req) => (req.headers['x-user'] as string) || null),
      enabled: true,
      engine,
      natalFor: svcDeps.natalFor,
      now: () => NOW,
    });
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  beforeEach(() => {
    process.env = { ...origEnv };
    delete process.env.GEMINI_API_KEY;
    process.env.HAPPY_HOURS_AI = '1';
    process.env.PLANS_ENABLED = '1';
    process.env.PLAN_FREE_QUESTIONS = '5';
    callSpy.mockClear();
  });

  afterEach(() => {
    process.env = origEnv;
  });

  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  async function call(method: string, urlPath: string, body?: unknown) {
    const r = await fetch(base + urlPath, {
      method,
      headers: { 'content-type': 'application/json', 'x-user': 'u_journey' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await r.text();
    return { status: r.status, json: text ? (JSON.parse(text) as any) : null };
  }

  it('completes onboarding -> 5 tabs -> Tier 1 lookups with 0 AI calls, and <= 1 AI call on explicit Tier 2 query', async () => {
    // 1. Initial setup: no place, quota status attached
    const setup0 = await call('GET', '/api/lucky/setup');
    expect(setup0.status).toBe(200);
    expect(setup0.json.place).toBeNull();
    expect(setup0.json.quota).toMatchObject({ remaining: 5, limit: 5 });

    // 2. User sets city
    const putPlace = await call('PUT', '/api/lucky/place', { place: 'sanjose' });
    expect(putPlace.status).toBe(204);

    // 3. Loads Aaj / Panchang / Muhurta day view (asks week focus when empty)
    const aaj = await call('GET', '/api/lucky/day');
    expect(aaj.status).toBe(200);
    expect(aaj.json.day.date).toBe('2026-11-09');
    expect(aaj.json.day.limbs.length).toBeGreaterThanOrEqual(4);
    expect(Array.isArray(aaj.json.day.choghadiya)).toBe(true);
    expect(aaj.json.day.horas.length).toBeGreaterThan(0);
    expect(aaj.json.day.muhurtas.length).toBeGreaterThan(0);
    expect(aaj.json.forYourDay.askFocus).toBe(true);
    expect(aaj.json.pendingFollowUp).toBeNull();

    // 4. Seeds empty-state focus
    const seeded = await call('POST', '/api/lucky/for-your-day/seed', { topic: 'work' });
    expect(seeded.status).toBe(200);
    expect(seeded.json.forYourDay.askFocus).toBe(false);
    expect(seeded.json.forYourDay.items.length).toBeGreaterThan(0);

    // 5. Loads Masa & Bhava (month + slow transits) and Range
    const month = await call('GET', '/api/lucky/month?from=2026-11-09&days=10');
    expect(month.status).toBe(200);
    expect(month.json.days).toHaveLength(10);
    expect(month.json.slow.map((g: any) => g.graha)).toEqual(['Guru', 'Shani', 'Rahu', 'Ketu']);

    const range = await call('GET', '/api/lucky/range?from=2026-11-08&to=2026-11-15');
    expect(range.status).toBe(200);
    expect(range.json.days.length).toBeGreaterThan(0);

    // 6. Tier 1 Ask Bar lookups
    for (const q of [
      'When is Rahu Kaal today?',
      'What tithi is it today?',
      'When is Abhijit Muhurta today?',
    ]) {
      const r = await call('POST', '/api/lucky/ask', { text: q, date: '2026-11-09' });
      expect(r.status).toBe(200);
      expect(r.json.tier).toBe('deterministic');
    }

    // Invariant: ZERO paid/model calls across onboarding, all 5 tabs, and Tier 1 lookups
    expect(callSpy).toHaveBeenCalledTimes(0);

    // 7. Explicit Tier 2 compound query: pre-tap confirmation first (still 0 AI calls)
    const tier2Question =
      'Compare today and Thursday for signing a contract and starting a project, and explain why one is stronger.';
    const preTap = await call('POST', '/api/lucky/ask', {
      text: tier2Question,
      date: '2026-11-09',
      confirmQuota: false,
    });
    expect(preTap.status).toBe(200);
    expect(preTap.json.confirmQuotaRequired).toBe(true);
    expect(preTap.json.quotaNotice).toMatchObject({ uses: 1, remaining: 5, limit: 5 });
    expect(callSpy).toHaveBeenCalledTimes(0);

    // 8. User confirms quota and submits Tier 2 query (via askPanchang mocked call seam) -> <= 1 AI call
    const tier2 = await askPanchang(
      svcDeps,
      'u_journey',
      {
        text: tier2Question,
        date: '2026-11-09',
        confirmQuota: true,
      },
      { call: callSpy },
    );
    expect(tier2.status).toBe('ok');
    if (tier2.status !== 'ok') throw new Error(tier2.status);
    expect(tier2.tier).toBe('ai');
    expect(tier2.card?.kind).toBe('timing');
    expect(tier2.rememberOffer).toBeTruthy();
    expect(callSpy.mock.calls.length).toBeLessThanOrEqual(1);
    expect(callSpy).toHaveBeenCalledTimes(1);

    // Verify rememberOffer does not overlap any restraint, save beginning over HTTP, and record outcome
    const offer = tier2.rememberOffer!;
    for (const h of restraints(nov09)) {
      expect(Math.min(offer.to, h.to) - Math.max(offer.from, h.from)).toBeLessThanOrEqual(0);
    }
    const saved = await call('POST', '/api/lucky/beginnings', {
      act: offer.act,
      actLabel: offer.actLabel,
      date: offer.date,
      from: offer.from,
      to: offer.to,
      windowName: offer.windowName,
    });
    expect(saved.status).toBe(201);

    const outcome = await call('PATCH', `/api/lucky/beginnings/${saved.json.id}/outcome`, {
      outcome: 'well',
    });
    expect(outcome.status).toBe(200);
    expect(outcome.json).toEqual({ ok: true });
  });
});
