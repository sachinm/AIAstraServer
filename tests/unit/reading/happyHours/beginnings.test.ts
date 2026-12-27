import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  getPendingFollowUp,
  recordOutcome,
  saveBeginning,
} from '../../../../src/reading/happyHours/beginnings.js';
import { setPlace } from '../../../../src/reading/luckyTimes/service.js';
import type { DayRow, PersonalDay } from '../../../../src/reading/luckyTimes/windows.js';
import { registerLuckyRoutes } from '../../../../src/routes/luckyRoutes.js';
import { fakeRequireUser } from '../../../helpers/fakeAuth.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };
const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!; // Monday: Rahu Kaal 08:01..09:18 (481..558), Yamaganda 10:34..11:51 (634..711), clear Abhijit 11:52..12:11 (712..731)

describe('Happy Hours beginnings & follow-up (WP1.4)', () => {
  let db: ReturnType<typeof fakeLuckyPrisma>;

  beforeEach(() => {
    db = fakeLuckyPrisma();
  });

  it('saves a clear beginning for its owner and rejects invalid inputs', async () => {
    const bad = await saveBeginning(db.prisma, 'u1', {
      act: '',
      actLabel: 'Sign a contract',
      date: '2026-11-09',
      fromMin: 700,
      toMin: 690,
      windowName: 'Abhijit Muhurta',
    });
    expect(bad).toEqual({ ok: false, error: 'invalid_input' });
    expect(db.lifeEvents).toHaveLength(0);

    const saved = await saveBeginning(
      db.prisma,
      'u1',
      {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        fromMin: 712,
        toMin: 731,
        windowName: 'Abhijit Muhurta',
      },
      { dayRow: nov09 },
    );
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error('expected saved');
    expect(db.lifeEvents).toHaveLength(1);
    expect(db.lifeEvents[0]).toMatchObject({
      id: saved.id,
      user_id: 'u1',
      category: 'muhurta_beginning',
      attributes: expect.objectContaining({
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        fromMin: 712,
        toMin: 731,
        windowName: 'Abhijit Muhurta',
        outcome: 'pending',
      }),
    });
  });

  it('rejects any beginning overlapping Rahu Kaal or personal Chandrashtama', async () => {
    const rkOverlap = await saveBeginning(
      db.prisma,
      'u1',
      {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        fromMin: 490,
        toMin: 540,
        windowName: 'Morning window',
      },
      { dayRow: nov09 },
    );
    expect(rkOverlap).toEqual({ ok: false, error: 'restraint_overlap' });
    expect(db.lifeEvents).toHaveLength(0);

    const chandraPersonal: PersonalDay = {
      chandra_bala: { house_from_moon: 8, good: false },
      tara: { name: 'Sampat', good: true },
    };
    const chandraOverlap = await saveBeginning(
      db.prisma,
      'u1',
      {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        fromMin: 712,
        toMin: 731,
        windowName: 'Abhijit Muhurta',
      },
      { dayRow: nov09, personal: chandraPersonal },
    );
    expect(chandraOverlap).toEqual({ ok: false, error: 'restraint_overlap' });
    expect(db.lifeEvents).toHaveLength(0);
  });

  it('enforces owner-only isolation on pending follow-ups and outcome updates', async () => {
    const res = await saveBeginning(
      db.prisma,
      'u1',
      {
        act: 'work.start_project',
        actLabel: 'Start a project',
        date: '2026-11-09',
        fromMin: 712,
        toMin: 731,
        windowName: 'Abhijit Muhurta',
      },
      { dayRow: nov09 },
    );
    if (!res.ok) throw new Error('expected ok');

    // u2 cannot see u1's pending follow-up and cannot mutate its outcome
    expect(await getPendingFollowUp(db.prisma, 'u2', '2026-11-10', 600)).toBeNull();
    expect(await recordOutcome(db.prisma, 'u2', res.id, 'well')).toBe(false);
    expect(db.lifeEvents[0]!.attributes.outcome).toBe('pending');

    // u1 still sees it
    const pending = await getPendingFollowUp(db.prisma, 'u1', '2026-11-10', 600);
    expect(pending).toMatchObject({
      id: res.id,
      act: 'work.start_project',
      actLabel: 'Start a project',
      date: '2026-11-09',
      windowName: 'Abhijit Muhurta',
      from: 712,
      to: 731,
    });
    expect(pending!.prompt.length).toBeGreaterThan(10);
  });

  it('asks once after the window + 30 min buffer and never repeats once answered', async () => {
    const res = await saveBeginning(
      db.prisma,
      'u1',
      {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        fromMin: 712,
        toMin: 731,
        windowName: 'Abhijit Muhurta',
      },
      { dayRow: nov09 },
    );
    if (!res.ok) throw new Error('expected ok');

    // Too early: inside window or within 30 minutes after end (731 + 30 = 761)
    expect(await getPendingFollowUp(db.prisma, 'u1', '2026-11-09', 720)).toBeNull();
    expect(await getPendingFollowUp(db.prisma, 'u1', '2026-11-09', 755)).toBeNull();

    // Eligible after 30-min buffer
    const due = await getPendingFollowUp(db.prisma, 'u1', '2026-11-09', 770);
    expect(due?.id).toBe(res.id);

    // Record outcome -> never asked again
    expect(await recordOutcome(db.prisma, 'u1', res.id, 'well')).toBe(true);
    expect(await getPendingFollowUp(db.prisma, 'u1', '2026-11-10', 600)).toBeNull();
  });

  it('suppresses all future follow-ups when the user chooses opt_out', async () => {
    const first = await saveBeginning(db.prisma, 'u1', {
      act: 'work.sign_contract',
      actLabel: 'Sign a contract',
      date: '2026-11-09',
      fromMin: 691,
      toMin: 731,
      windowName: 'Abhijit Muhurta',
    });
    const second = await saveBeginning(db.prisma, 'u1', {
      act: 'travel.set_out',
      actLabel: 'Set out on a journey',
      date: '2026-11-10',
      fromMin: 691,
      toMin: 731,
      windowName: 'Abhijit Muhurta',
    });
    const otherUser = await saveBeginning(db.prisma, 'u2', {
      act: 'work.sign_contract',
      actLabel: 'Sign a contract',
      date: '2026-11-09',
      fromMin: 691,
      toMin: 731,
      windowName: 'Abhijit Muhurta',
    });
    if (!first.ok || !second.ok || !otherUser.ok) throw new Error('expected ok');

    expect(await recordOutcome(db.prisma, 'u1', first.id, 'opt_out')).toBe(true);
    const optFact = db.personFacts.find(
      (f) => f.user_id === 'u1' && f.key === 'happy.followup_opt_out',
    );
    expect(optFact?.value).toBe('yes');

    // u1 gets no further follow-up prompts even for the second pending event
    expect(await getPendingFollowUp(db.prisma, 'u1', '2026-11-12', 600)).toBeNull();
    // u2 is unaffected
    expect((await getPendingFollowUp(db.prisma, 'u2', '2026-11-12', 600))?.id).toBe(otherUser.id);
  });

  describe('HTTP routes for beginnings & outcomes', () => {
    let routeDb: ReturnType<typeof fakeLuckyPrisma>;
    let server: ReturnType<express.Express['listen']>;
    let base = '';

    beforeAll(async () => {
      routeDb = fakeLuckyPrisma();
      await setPlace({ prisma: routeDb.prisma }, 'u1', 'sanjose');
      await setPlace({ prisma: routeDb.prisma }, 'u2', 'sanjose');
      const app = express();
      app.use(express.json());
      registerLuckyRoutes(app, {
        prisma: routeDb.prisma,
        requireUser: fakeRequireUser((req) => (req.headers['x-user'] as string) || null),
        enabled: true,
        now: () => new Date('2026-11-10T20:00:00Z'), // 12:00 PST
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

    it('accepts from/to aliases, rejects Rahu Kaal overlap with 400, and enforces owner PATCH', async () => {
      const overlap = await call('POST', '/api/lucky/beginnings', 'u1', {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        from: 490,
        to: 540,
        windowName: 'Morning',
      });
      expect(overlap.status).toBe(400);
      expect(overlap.json.error).toBe('restraint_overlap');

      const ok = await call('POST', '/api/lucky/beginnings', 'u1', {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        from: 712,
        to: 731,
        windowName: 'Abhijit Muhurta',
      });
      expect(ok.status).toBe(201);
      expect(ok.json).toMatchObject({ saved: true });
      const id = ok.json.id as string;

      // Cross-user PATCH must 404
      const cross = await call('PATCH', `/api/lucky/beginnings/${id}/outcome`, 'u2', { outcome: 'well' });
      expect(cross.status).toBe(404);

      // Owner PATCH succeeds
      const done = await call('PATCH', `/api/lucky/beginnings/${id}/outcome`, 'u1', { outcome: 'not_as_hoped' });
      expect(done.status).toBe(200);
      expect(done.json).toEqual({ ok: true });
    });
  });
});
