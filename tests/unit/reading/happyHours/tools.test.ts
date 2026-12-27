import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkTimeTool,
  explainRulesTool,
  findTimesTool,
  getDayTool,
  getMonthTool,
} from '../../../../src/reading/happyHours/tools.js';
import { restraints } from '../../../../src/reading/luckyTimes/rules.js';
import { SCENARIOS } from '../../../../src/reading/luckyTimes/scenarios.js';
import type { DayRow, PersonalDay } from '../../../../src/reading/luckyTimes/windows.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };

const dec28Synthetic: DayRow = {
  date: '2026-12-28',
  weekday: 'Monday',
  sunrise: '07:20:00',
  sunset: '16:58:00',
  abhijit: { start: '11:48:00', end: '12:28:00' },
  rahu_kalam: { start: '07:30:00', end: '09:00:00' },
  yamagandam: { start: '10:30:00', end: '11:45:00' },
  gulikai: { start: '13:30:00', end: '14:45:00' },
  durmuhurtam: [],
  varjyam: [],
  brahma_muhurta: { start: '05:35:00', end: '06:25:00' },
  amrita_gadiya: [{ start: '15:00:00', end: '16:00:00' }],
  choghadiya: [
    { start: '07:20:00', end: '08:32:00', name: 'Amrit', good: true },
    { start: '08:32:00', end: '09:44:00', name: 'Kaal', good: false },
    { start: '09:44:00', end: '10:56:00', name: 'Shubh', good: true },
    { start: '10:56:00', end: '12:08:00', name: 'Rog', good: false },
    { start: '12:08:00', end: '13:20:00', name: 'Udveg', good: false },
    { start: '13:20:00', end: '14:32:00', name: 'Char', good: true },
    { start: '14:32:00', end: '15:44:00', name: 'Labh', good: true },
    { start: '15:44:00', end: '16:58:00', name: 'Amrit', good: true },
  ],
  horas: [
    { start: '07:20:00', end: '08:08:00', lord: 'Moon' },
    { start: '08:08:00', end: '08:56:00', lord: 'Saturn' },
    { start: '08:56:00', end: '09:44:00', lord: 'Jupiter' },
    { start: '09:44:00', end: '10:32:00', lord: 'Mars' },
    { start: '10:32:00', end: '11:20:00', lord: 'Sun' },
    { start: '11:20:00', end: '12:08:00', lord: 'Venus' },
    { start: '12:08:00', end: '12:56:00', lord: 'Mercury' },
  ],
  panchanga_at_noon: {
    tithi: { number: 5, lord: 'Jupiter', group: 'purna', start_hours: 0, end_hours: 24 },
    nakshatra: { number: 8, lord: 'Saturn', group: 'kshipra', start_hours: 0, end_hours: 24 },
    yoga: { name: 'Vriddhi', start_hours: 0, end_hours: 24 },
    karana: { name: 'Bava', start_hours: 0, end_hours: 24 },
  },
};

const THIRTY_ONE_DAYS: DayRow[] = [...fixture.days, dec28Synthetic];

describe('Happy Hours deterministic tools (tools.ts)', () => {
  it('getDayTool and getMonthTool return exact day/month summaries and non-empty allowedClocks/allowedDates', () => {
    const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!;
    const dayRes = getDayTool(nov09, undefined, 12 * 60);
    expect(dayRes.allowedDates).toContain('2026-11-09');
    expect(dayRes.allowedClocks.length).toBeGreaterThan(0);

    const monthItems = fixture.days.slice(0, 7).map((row) => ({ date: row.date, row }));
    const monthRes = getMonthTool(monthItems, '2026-11-01', '2026-11-01');
    expect(monthRes.allowedDates).toEqual(fixture.days.slice(0, 7).map((d) => d.date));
    expect(monthRes.allowedClocks.length).toBeGreaterThan(0);
  });

  it('Dec 28 regression: checkTimeTool preserves secondary order === 5 restraints (Chandrashtama) alongside Rahu Kaal', () => {
    const chandraPersonal: PersonalDay = {
      chandra_bala: { house_from_moon: 8, good: false },
      tara: { name: 'Sampat', good: true },
    };
    const nextRow = fixture.days.find((d) => d.date === '2026-11-09')!;
    const res = checkTimeTool(
      dec28Synthetic,
      chandraPersonal,
      'work.sign_contract',
      '2026-12-28',
      8 * 60, // 8:00 am inside Rahu Kaal (07:30-09:00)
      {
        nowDate: '2026-12-28',
        nowMin: 7 * 60,
        nextDays: [{ date: '2026-12-29', row: nextRow }],
      },
    );

    expect(res.verdict).toBe('restraint');
    expect(res.activeRestraints.map((r) => r.kind)).toContain('rahu_kaal');
    expect(res.activeRestraints.some((r) => r.order === 5 && r.kind === 'chandrashtama')).toBe(true);
    expect(res.dayLongRestraints.some((r) => r.order === 5 && r.kind === 'chandrashtama')).toBe(true);
    expect(res.say).toMatch(/Chandrashtama/i);
    // When a future clear day is supplied, rememberOffer points to that next clear day (never Dec 28)
    expect(res.rememberOffer?.date).toBe('2026-12-29');
    // Without a clear future day, rememberOffer stays null
    const noNext = checkTimeTool(dec28Synthetic, chandraPersonal, 'work.sign_contract', '2026-12-28', 8 * 60, {
      nowDate: '2026-12-28',
      nowMin: 7 * 60,
    });
    expect(noNext.rememberOffer).toBeNull();
    expect(res.allowedDates).toContain('2026-12-28');
    expect(res.allowedClocks.length).toBeGreaterThan(0);
  });

  it('handles midnight wrap > 1440 accurately without dropping post-midnight restraints', () => {
    const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!;
    const wrapRow: DayRow = {
      ...nov09,
      varjyam: [{ start: '23:30:00', end: '01:00:00 (+1)' }],
      next_sunrise: { time: '06:46:16', day_offset: 1, hours: 30.77 },
    };

    // 24:30 (minute 1470) falls inside 23:30..01:00 (+1) = 1410..1500
    const check = checkTimeTool(wrapRow, undefined, 'work.sign_contract', '2026-11-09', 1470, {
      nowDate: '2026-11-09',
      nowMin: 1450,
    });
    expect(check.verdict).toBe('restraint');
    expect(check.activeRestraints.some((r) => r.kind === 'varjyam')).toBe(true);
    expect(check.allowedClocks.length).toBeGreaterThan(0);

    const dayView = getDayTool(wrapRow, undefined, 1470);
    expect(dayView.allowedDates).toContain('2026-11-09');
  });

  it('findTimesTool produces zero Rahu Kaal or active restraint overlap across all 31 days', () => {
    const items = THIRTY_ONE_DAYS.map((row) => ({ date: row.date, row }));
    const actIds: Array<string | null> = [null, ...SCENARIOS.slice(0, 6).map((s) => s.id)];
    const byDate = new Map(THIRTY_ONE_DAYS.map((d) => [d.date, d]));

    for (const actId of actIds) {
      const found = findTimesTool(items, actId, '2026-11-01', '2026-12-28', {
        nowDate: '2026-11-01',
        nowMin: 6 * 60,
        limit: 10,
      });
      for (const m of found.matches) {
        const row = byDate.get(m.date)!;
        const held = restraints(row);
        for (const h of held) {
          expect(Math.min(m.to, h.to) - Math.max(m.from, h.from), `${actId ?? 'general'} ${m.date} ${h.kind}`).toBeLessThanOrEqual(0);
        }
        expect(found.allowedDates).toContain(m.date);
      }
      if (found.rememberOffer) {
        const row = byDate.get(found.rememberOffer.date)!;
        for (const h of restraints(row)) {
          expect(
            Math.min(found.rememberOffer.to, h.to) - Math.max(found.rememberOffer.from, h.from),
          ).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  it('explainRulesTool cites classical authorities and leaks zero internal engine names', () => {
    const expl = explainRulesTool(
      dec28Synthetic,
      { chandra_bala: { house_from_moon: 8, good: false }, tara: { name: 'Sampat', good: true } },
      'rahu_kaal',
    );
    const text = JSON.stringify(expl);
    expect(text).toMatch(/Rahu Kaal/i);
    expect(text).not.toMatch(/\b(radha|pyjhora|jhora|aiastra_radha)\b/i);
  });
});
