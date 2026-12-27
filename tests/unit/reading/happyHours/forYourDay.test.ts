import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildForYourDay,
  dismissForYourDay,
  seedAndBuildForYourDay,
  seedForYourDay,
} from '../../../../src/reading/happyHours/forYourDay.js';
import { saveBeginning } from '../../../../src/reading/happyHours/beginnings.js';
import { restraints } from '../../../../src/reading/luckyTimes/rules.js';
import { setPlace } from '../../../../src/reading/luckyTimes/service.js';
import type { DayRow, PersonalDay } from '../../../../src/reading/luckyTimes/windows.js';
import { registerLuckyRoutes } from '../../../../src/routes/luckyRoutes.js';
import { fakeRequireUser } from '../../../helpers/fakeAuth.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };
const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!; // Clear Monday
const nov08 = fixture.days.find((d) => d.date === '2026-11-08')!; // Amavasya Sunday

describe('Happy Hours For Your Day', () => {
  let db: ReturnType<typeof fakeLuckyPrisma>;

  beforeEach(() => {
    db = fakeLuckyPrisma();
  });

  it('gives distinct users in the same city distinct fact-backed acts with non-overlapping windows', async () => {
    db.personFacts.push(
      { user_id: 'u_job', key: 'work.status', value: 'between_jobs', source: 'tapped', confirmed_at: new Date() },
      { user_id: 'u_love', key: 'love.status', value: 'single', source: 'tapped', confirmed_at: new Date() },
      { user_id: 'u_love', key: 'self.focus', value: 'travel', source: 'tapped', confirmed_at: new Date() },
    );

    const jobBlock = await buildForYourDay(db.prisma, 'u_job', '2026-11-09', nov09);
    const loveBlock = await buildForYourDay(db.prisma, 'u_love', '2026-11-09', nov09);

    expect(jobBlock.askFocus).toBe(false);
    expect(loveBlock.askFocus).toBe(false);
    expect(jobBlock.items.length).toBeGreaterThan(0);
    expect(loveBlock.items.length).toBeGreaterThan(0);
    expect(jobBlock.items.length).toBeLessThanOrEqual(3);
    expect(loveBlock.items.length).toBeLessThanOrEqual(3);

    const jobActs = jobBlock.items.map((i) => i.act);
    const loveActs = loveBlock.items.map((i) => i.act);
    expect(jobActs).not.toEqual(loveActs);
    expect(jobActs.some((a) => a === 'work.send_resume' || a === 'work.interview')).toBe(true);
    expect(loveActs.some((a) => a === 'love.ask_out' || a === 'love.first_date' || a === 'travel.set_out')).toBe(true);

    // Every offered window must stay clear of all restraints (including Rahu Kaal)
    const held = restraints(nov09);
    for (const item of [...jobBlock.items, ...loveBlock.items]) {
      expect(item.reason.length).toBeGreaterThan(0);
      for (const w of item.windows) {
        for (const h of held) {
          expect(Math.min(w.to, h.to) - Math.max(w.from, h.from)).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  it('asks for week focus when empty and clears askFocus once seeded', async () => {
    const empty = await buildForYourDay(db.prisma, 'u_empty', '2026-11-09', nov09);
    expect(empty.items).toEqual([]);
    expect(empty.askFocus).toBe(true);

    const seeded = await seedAndBuildForYourDay(db.prisma, 'u_empty', 'journey', nov09);
    expect(seeded.askFocus).toBe(false);
    expect(seeded.items.some((i) => i.act === 'travel.set_out')).toBe(true);

    // Opting "none" suppresses askFocus without inventing acts
    await seedForYourDay(db.prisma, 'u_none', 'none');
    const noneBlock = await buildForYourDay(db.prisma, 'u_none', '2026-11-09', nov09);
    expect(noneBlock.askFocus).toBe(false);
    expect(noneBlock.items).toEqual([]);
  });

  it('permanently removes dismissed acts for that user without affecting other users', async () => {
    db.personFacts.push(
      { user_id: 'u1', key: 'work.status', value: 'between_jobs', source: 'tapped', confirmed_at: new Date() },
      { user_id: 'u2', key: 'work.status', value: 'between_jobs', source: 'tapped', confirmed_at: new Date() },
    );
    const before = await buildForYourDay(db.prisma, 'u1', '2026-11-09', nov09);
    const targetAct = before.items[0]!.act;

    await dismissForYourDay(db.prisma, 'u1', targetAct);
    const after = await buildForYourDay(db.prisma, 'u1', '2026-11-09', nov09);
    expect(after.items.some((i) => i.act === targetAct)).toBe(false);

    const other = await buildForYourDay(db.prisma, 'u2', '2026-11-09', nov09);
    expect(other.items.some((i) => i.act === targetAct)).toBe(true);
  });

  it('puts remembered beginnings dated today first and caps at 3 items', async () => {
    db.personFacts.push(
      { user_id: 'u1', key: 'work.status', value: 'yes', source: 'tapped', confirmed_at: new Date() },
      { user_id: 'u1', key: 'self.focus', value: 'career,learning,travel', source: 'tapped', confirmed_at: new Date() },
    );
    await db.prisma.luckyScenarioPick.create({ data: { user_id: 'u1', scenario_id: 'money.invest_buy', shown: true } });
    await db.prisma.luckyScenarioPick.create({ data: { user_id: 'u1', scenario_id: 'home.start_routine', shown: true } });

    const saved = await saveBeginning(db.prisma, 'u1', {
      act: 'work.sign_contract',
      actLabel: 'Sign a contract',
      date: '2026-11-09',
      fromMin: 691,
      toMin: 731,
      windowName: 'Abhijit Muhurta',
    });
    if (!saved.ok) throw new Error('expected saved');

    const block = await buildForYourDay(db.prisma, 'u1', '2026-11-09', nov09);
    expect(block.items.length).toBeLessThanOrEqual(3);
    expect(block.items[0]).toMatchObject({
      act: 'work.sign_contract',
      planned: { id: saved.id, from: 691, to: 731, windowName: 'Abhijit Muhurta' },
    });
  });

  it('never infers health, money trouble, or relationship trouble and never invents acts from Chandra alone', async () => {
    const chandraPersonal: PersonalDay = {
      chandra_bala: { house_from_moon: 10, good: true },
      tara: { name: 'Sampat', good: true },
    };
    // Zero facts + Chandra present -> still asks focus and invents zero items
    const blankWithMoon = await buildForYourDay(db.prisma, 'u_blank', '2026-11-09', nov09, chandraPersonal);
    expect(blankWithMoon.items).toEqual([]);
    expect(blankWithMoon.askFocus).toBe(true);

    // Sensitive facts: must not emit health/medical/money-crisis/breakup advice
    db.personFacts.push(
      { user_id: 'u_sensitive', key: 'self.focus', value: 'health', source: 'tapped', confirmed_at: new Date() },
      { user_id: 'u_sensitive', key: 'love.status', value: 'separated', source: 'tapped', confirmed_at: new Date() },
      { user_id: 'u_sensitive', key: 'work.status', value: 'retired', source: 'tapped', confirmed_at: new Date() },
    );
    const sensitive = await buildForYourDay(db.prisma, 'u_sensitive', '2026-11-09', nov09, chandraPersonal);
    const serialized = JSON.stringify(sensitive).toLowerCase();
    expect(serialized).not.toMatch(/\b(illness|disease|surgery|debt|bankrupt|divorce|breakup|cheating)\b/);
  });

  it('sets closedNote and clear=false on Amavasya or Chandrashtama days', async () => {
    db.personFacts.push({
      user_id: 'u1',
      key: 'work.status',
      value: 'between_jobs',
      source: 'tapped',
      confirmed_at: new Date(),
    });
    const amavasya = await buildForYourDay(db.prisma, 'u1', '2026-11-08', nov08);
    expect(amavasya.closedNote).toBeTruthy();
    for (const item of amavasya.items) {
      expect(item.clear).toBe(false);
      expect(item.windows).toEqual([]);
    }
  });

  describe('HTTP endpoints for For Your Day', () => {
    let routeDb: ReturnType<typeof fakeLuckyPrisma>;
    let server: ReturnType<express.Express['listen']>;
    let base = '';

    beforeAll(async () => {
      routeDb = fakeLuckyPrisma();
      await setPlace({ prisma: routeDb.prisma }, 'u1', 'sanjose');
      const app = express();
      app.use(express.json());
      registerLuckyRoutes(app, {
        prisma: routeDb.prisma,
        requireUser: fakeRequireUser((req) => (req.headers['x-user'] as string) || null),
        enabled: true,
        now: () => new Date('2026-11-09T20:00:00Z'), // 12:00 PST
      });
      server = app.listen(0);
      await new Promise((r) => server.once('listening', r));
      base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    });

    afterAll(() => new Promise<void>((r) => server.close(() => r())));

    async function call(method: string, urlPath: string, user: string, body?: unknown) {
      const r = await fetch(base + urlPath, {
        method,
        headers: { 'content-type': 'application/json', 'x-user': user },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const text = await r.text();
      return { status: r.status, json: text ? (JSON.parse(text) as any) : null };
    }

    it('seeds via POST /api/lucky/for-your-day/seed and dismisses via POST /api/lucky/for-your-day/dismiss', async () => {
      const day0 = await call('GET', '/api/lucky/day', 'u1');
      expect(day0.status).toBe(200);
      expect(day0.json.forYourDay.askFocus).toBe(true);

      const seeded = await call('POST', '/api/lucky/for-your-day/seed', 'u1', { topic: 'purchase' });
      expect(seeded.status).toBe(200);
      expect(seeded.json.forYourDay.askFocus).toBe(false);
      const act = seeded.json.forYourDay.items[0].act as string;
      expect(act).toBe('money.invest_buy');

      const dismissed = await call('POST', '/api/lucky/for-your-day/dismiss', 'u1', { act });
      expect(dismissed.status).toBe(204);

      const dayAfter = await call('GET', '/api/lucky/day', 'u1');
      expect(dayAfter.status).toBe(200);
      expect(dayAfter.json.forYourDay.items.some((i: any) => i.act === act)).toBe(false);
    });
  });
});
