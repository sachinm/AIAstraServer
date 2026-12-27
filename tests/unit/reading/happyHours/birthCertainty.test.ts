import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getDay, getMonth } from '../../../../src/reading/luckyTimes/panchangDay.js';
import { setPlace, type LuckyDeps } from '../../../../src/reading/luckyTimes/service.js';
import type { DayRow } from '../../../../src/reading/luckyTimes/windows.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };

function makeDailyGradeDays(override?: { chandraHouse?: number; chandraGood?: boolean; taraName?: string; taraGood?: boolean }) {
  return fixture.days.map((d) => ({
    date: d.date,
    tara: {
      name: override?.taraName ?? 'Sampat',
      good: override?.taraGood ?? true,
    },
    chandra_bala: {
      house_from_moon: override?.chandraHouse ?? 3,
      good: override?.chandraGood ?? true,
    },
    grade: 'good',
    planets: {
      Mo: { sign_index: 3, natal_house: 4, house_from_moon: override?.chandraHouse ?? 3, house_from_sun: 2, retrograde: false },
      Su: { sign_index: 6, natal_house: 7, house_from_moon: 4, house_from_sun: 1, retrograde: false },
      Ju: { sign_index: 2, natal_house: 3, house_from_moon: 12, house_from_sun: 9, retrograde: false },
      Sa: { sign_index: 10, natal_house: 11, house_from_moon: 8, house_from_sun: 5, retrograde: true },
      Ra: { sign_index: 11, natal_house: 12, house_from_moon: 9, house_from_sun: 6, retrograde: true },
      Ke: { sign_index: 5, natal_house: 6, house_from_moon: 3, house_from_sun: 12, retrograde: true },
    },
  }));
}

describe('WP1.3 birth time certainty & Moon boundary sanitization', () => {
  let db: ReturnType<typeof fakeLuckyPrisma>;
  let gradeOverride: Parameters<typeof makeDailyGradeDays>[0];
  let boundaryFlag: { signUncertain: boolean; starUncertain: boolean } | null;

  function buildDeps(): LuckyDeps {
    const engine = vi.fn(async (type: string) => {
      if (type === 'daily_grade') {
        return {
          natal: { moon_sign_index: 1, moon_star_number: 4, lagna_sign_index: 0, sun_sign_index: 6 },
          days: makeDailyGradeDays(gradeOverride),
        };
      }
      return { days: fixture.days };
    });
    return {
      prisma: db.prisma,
      engine,
      natalFor: async () => ({ kundliId: 'k_cert', fields: {} }),
      moonBoundaryFor: async () => boundaryFlag,
      now: () => new Date('2026-11-09T20:00:00Z'), // Monday 12:00 PST (2026-11-09, Soubhagya yoga, Bava karana, Pratipada)
    };
  }

  beforeEach(async () => {
    db = fakeLuckyPrisma();
    gradeOverride = undefined;
    boundaryFlag = null;
    await setPlace({ prisma: db.prisma }, 'u1', 'sanjose');
  });

  it('shows Lagna, all houses, and slow transits when birth time is exact', async () => {
    db.auths.set('u1', { id: 'u1', birth_time_certainty: 'exact' });
    const deps = buildDeps();
    const day = await getDay(deps, 'u1', { date: '2026-11-09' });
    if (day.status !== 'ok') throw new Error(day.status);

    expect(day.day.forYou?.birthTimeCertainty).toBe('exact');
    expect(day.day.forYou?.lagna).toBe('Mesha (Aries)');
    expect(day.day.forYou?.houses.map((h) => h.from)).toEqual(['Lagna', 'Chandra', 'Surya']);

    const month = await getMonth(deps, 'u1', { from: '2026-11-09', days: 3 });
    if (month.status !== 'ok') throw new Error(month.status);
    expect(month.birthTimeCertainty).toBe('exact');
    expect(month.slow?.map((g) => g.graha)).toEqual(['Guru', 'Shani', 'Rahu', 'Ketu']);
    expect(month.days.every((d) => typeof d.you?.lagna === 'number')).toBe(true);
  });

  it('withholds Lagna, Lagna houses, and slow bhava placements when birth time is approximate', async () => {
    db.auths.set('u1', { id: 'u1', birth_time_certainty: 'approximate' });
    const deps = buildDeps();
    const day = await getDay(deps, 'u1', { date: '2026-11-09' });
    if (day.status !== 'ok') throw new Error(day.status);

    expect(day.day.forYou?.birthTimeCertainty).toBe('approximate');
    expect(day.day.forYou?.lagna).toBeNull();
    expect(day.day.forYou?.houses.some((h) => h.from === 'Lagna')).toBe(false);
    expect(day.day.forYou?.houses.map((h) => h.from)).toEqual(['Chandra', 'Surya']);
    expect(day.day.forYou?.certaintyNote).toBeTruthy();

    const month = await getMonth(deps, 'u1', { from: '2026-11-09', days: 3 });
    if (month.status !== 'ok') throw new Error(month.status);
    expect(month.birthTimeCertainty).toBe('approximate');
    expect(month.slow).toBeNull();
    expect(month.bhavaNote).toBeTruthy();
    expect(month.days.every((d) => d.you?.lagna === null)).toBe(true);
  });

  it('uses conservative resolution so person_facts unknown overrides auth exact', async () => {
    db.auths.set('u1', { id: 'u1', birth_time_certainty: 'exact' });
    db.personFacts.push({
      user_id: 'u1',
      key: 'birth.time_certainty',
      value: 'unknown',
      source: 'tapped',
      confirmed_at: new Date(),
    });
    const deps = buildDeps();
    const day = await getDay(deps, 'u1', { date: '2026-11-09' });
    if (day.status !== 'ok') throw new Error(day.status);

    expect(day.day.forYou?.birthTimeCertainty).toBe('unknown');
    expect(day.day.forYou?.lagna).toBeNull();
    expect(day.day.forYou?.houses.some((h) => h.from === 'Lagna')).toBe(false);
    // Moon was not on a sign/star boundary here -> rashi & star remain visible
    expect(day.day.forYou?.rashi).toBe('Vrishabha (Taurus)');
    expect(day.day.forYou?.star).toBe('Rohini');
  });

  it('strips Rashi and Chandra Bala and prevents false Chandrashtama when unknown time crosses a Moon sign boundary', async () => {
    db.auths.set('u1', { id: 'u1', birth_time_certainty: 'unknown' });
    gradeOverride = { chandraHouse: 8, chandraGood: false, taraName: 'Sampat', taraGood: true };
    boundaryFlag = { signUncertain: true, starUncertain: false };
    const deps = buildDeps();

    const day = await getDay(deps, 'u1', { date: '2026-11-09' });
    if (day.status !== 'ok') throw new Error(day.status);

    expect(day.day.forYou?.lagna).toBeNull();
    expect(day.day.forYou?.rashi).toBeNull();
    expect(day.day.forYou?.chandraBala).toBeNull();
    expect(day.day.forYou?.houses.some((h) => h.from === 'Lagna' || h.from === 'Chandra')).toBe(false);
    expect(day.day.forYou?.star).toBe('Rohini');
    expect(day.day.forYou?.tara?.name).toBe('Sampat');

    // Crucial: sanitized BEFORE restraints()/ruling()/beginnings(), so no false Chandrashtama closure!
    expect(day.day.ruling.by).not.toBe('chandrashtama');
    expect(day.day.begin.length).toBeGreaterThan(0);

    const month = await getMonth(deps, 'u1', { from: '2026-11-09', days: 3 });
    if (month.status !== 'ok') throw new Error(month.status);
    expect(month.slow).toBeNull();
    for (const d of month.days) {
      expect(d.you?.lagna).toBeNull();
      expect(d.you?.chandra).toBeNull();
      expect(d.ruling.by).not.toBe('chandrashtama');
    }
  });

  it('strips Moon star and Tara and prevents false adverse Tara when unknown time crosses a nakshatra boundary', async () => {
    db.auths.set('u1', { id: 'u1', birth_time_certainty: 'unknown' });
    gradeOverride = { chandraHouse: 3, chandraGood: true, taraName: 'Naidhana', taraGood: false };
    boundaryFlag = { signUncertain: false, starUncertain: true };
    const deps = buildDeps();

    const day = await getDay(deps, 'u1', { date: '2026-11-09' });
    if (day.status !== 'ok') throw new Error(day.status);

    expect(day.day.forYou?.lagna).toBeNull();
    expect(day.day.forYou?.star).toBeNull();
    expect(day.day.forYou?.tara).toBeNull();
    expect(day.day.forYou?.rashi).toBe('Vrishabha (Taurus)');
    expect(day.day.forYou?.chandraBala?.house).toBe(3);

    // Crucial: no false adverse_tara closing the day!
    expect(day.day.ruling.by).not.toBe('adverse_tara');
    expect(day.day.begin.length).toBeGreaterThan(0);
  });
});
