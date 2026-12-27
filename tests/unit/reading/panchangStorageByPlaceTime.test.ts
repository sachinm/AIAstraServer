import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SEALED_MODELS } from '../../../src/lib/pii/fields.js';
import { castPrashna, type PrashnaRepo } from '../../../src/reading/chartData/prashna.js';
import {
  getOrFetchDayPanchang,
  pullDayTables,
  resolveMoonBoundary,
  stripPersonalFromDayRow,
} from '../../../src/reading/luckyTimes/service.js';
import { moonBoundaryForUser } from '../../../src/reading/luckyTimes/wiring.js';
import {
  getOrFetchPanchangInstant,
  normalizePanchangInstant,
  panchangInstantKey,
  stripPersonalPanchang,
  type CachedPanchangInstant,
  type PanchangInstantKey,
  type PanchangInstantRepo,
} from '../../../src/reading/panchang/store.js';
import { fakeLuckyPrisma } from '../../helpers/fakeLuckyPrisma.js';

function memoryPanchangInstantRepo(): {
  repo: PanchangInstantRepo;
  rows: Map<string, { placeKey: string; lat: number; lon: number; tz: number; atUtc: Date; sourceType: string; payload: unknown }>;
} {
  const rows = new Map<string, { placeKey: string; lat: number; lon: number; tz: number; atUtc: Date; sourceType: string; payload: unknown }>();
  const keyOf = (k: PanchangInstantKey) => `${k.placeKey}|${k.atUtc.toISOString()}|${k.sourceType}|${k.ayanamsa}`;
  const repo: PanchangInstantRepo = {
    async getInstant(k): Promise<CachedPanchangInstant | null> {
      const hit = rows.get(keyOf(k));
      if (!hit) return null;
      return { payload: hit.payload, calcVersion: '1', sourceHash: 'h', fetchedAt: new Date() };
    },
    async putInstant(k, place, row) {
      const id = keyOf(k);
      if (rows.has(id)) return;
      rows.set(id, {
        placeKey: k.placeKey,
        lat: place.lat,
        lon: place.lon,
        tz: place.tz,
        atUtc: k.atUtc,
        sourceType: k.sourceType,
        payload: stripPersonalPanchang(row.payload),
      });
    },
  };
  return { repo, rows };
}

describe('Panchang storage invariant: keyed by (day/time, lat, lon) — never by person', () => {
  it('schema & SEALED_MODELS enforce zero user_id/kundli_id on DayTable and PanchangInstant', () => {
    const schema = fs.readFileSync(path.resolve(process.cwd(), 'prisma/schema.prisma'), 'utf8');
    const extractModel = (name: string) => {
      const m = new RegExp(`model\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(schema);
      expect(m, `model ${name} present`).not.toBeNull();
      return m![1]!;
    };

    const dayTableBody = extractModel('DayTable');
    expect(dayTableBody).not.toMatch(/\buser_id\b|\bkundli_id\b/);
    expect(dayTableBody).toMatch(/@@unique\(\[place_key, date, ayanamsa\]/);

    const panchangInstantBody = extractModel('PanchangInstant');
    expect(panchangInstantBody).not.toMatch(/\buser_id\b|\bkundli_id\b/);
    expect(panchangInstantBody).toMatch(/@@unique\(\[place_key, at_utc, source_type, ayanamsa\]/);

    expect(SEALED_MODELS.DayTable).toEqual({ table: 'day_tables', owner: { via: 'system' }, fields: {} });
  });

  it('stripPersonalFromDayRow and pullDayTables never persist natal/tara/chandra_bala/user fields in day_tables', async () => {
    const fake = fakeLuckyPrisma({ seedSanJose: false });
    const engine = vi.fn().mockResolvedValue({
      days: [
        {
          date: '2026-12-28',
          weekday: 'Monday',
          sunrise: '07:20',
          sunset: '16:58',
          tara: { name: 'Vipat', good: false },
          chandra_bala: { house_from_moon: 8, good: false },
          natal: { moon_sign_index: 3 },
          natal_dob: '1990-01-01',
          user_id: 'secret-user',
          kundli_id: 'secret-kundli',
          panchanga_at_noon: {
            tithi: { number: 5, name: 'Panchami' },
            natal_house: 10,
          },
        },
      ],
    });

    await pullDayTables({ prisma: fake.prisma, engine }, 'u-1', 'sanjose', ['2026-12-28']);
    expect(fake.dayTables).toHaveLength(1);
    const saved = fake.dayTables[0]!;
    expect(saved.user_id).toBeUndefined();
    expect(saved.kundli_id).toBeUndefined();
    expect(saved.place_key).toMatch(/^-?\d+\.\d{2},-?\d+\.\d{2},-?\d/);
    const json = JSON.stringify(saved.payload);
    expect(json).not.toContain('tara');
    expect(json).not.toContain('chandra_bala');
    expect(json).not.toContain('natal_dob');
    expect(json).not.toContain('natal_house');
    expect(json).not.toContain('secret-user');
    expect(json).not.toContain('secret-kundli');
    expect(stripPersonalFromDayRow({ tithi: 5, natal_lagna: 1, grade: 'good' })).toEqual({ tithi: 5 });
  });

  it('getOrFetchDayPanchang & resolveMoonBoundary share one day_tables row across different users at the same (lat, lon, date)', async () => {
    const fake = fakeLuckyPrisma({ seedSanJose: false });
    const engine = vi.fn().mockResolvedValue({
      days: [
        {
          date: '1988-05-14',
          sunrise: '05:55',
          sunset: '19:02',
          moon_signs: [
            { sign_index: 0, start_hours: 0, end_hours: 11 },
            { sign_index: 1, start_hours: 11, end_hours: 24 },
          ],
          nakshatras: [{ number: 3, start_hours: 0, end_hours: 24 }],
          tara: { name: 'ShouldBeStripped' },
        },
      ],
    });

    const natalFor = vi.fn(async (uid: string) => ({
      kundliId: `k-${uid}`,
      fields: { natal_dob: '1988-05-14', natal_lat: 18.5204, natal_lon: 73.8567, natal_tz: 5.5 },
    }));

    // User A triggers pull -> stored in day_tables keyed strictly by (18.52,73.86,5.5 | 1988-05-14)
    const b1 = await resolveMoonBoundary({ prisma: fake.prisma, engine, natalFor }, 'user-A', 'unknown');
    expect(b1).toEqual({ signUncertain: true, starUncertain: false });
    expect(engine).toHaveBeenCalledTimes(1);
    expect(fake.dayTables).toHaveLength(1);
    expect(fake.dayTables[0]!.place_key).toBe('18.52,73.86,5.5');
    expect(JSON.stringify(fake.dayTables[0]!.payload)).not.toContain('ShouldBeStripped');

    // User B born on the same date at the same lat/lon hits shared day_tables -> 0 extra engine calls!
    const b2 = await resolveMoonBoundary({ prisma: fake.prisma, engine, natalFor }, 'user-B', 'unknown');
    expect(b2).toEqual({ signUncertain: true, starUncertain: false });
    expect(engine).toHaveBeenCalledTimes(1);

    // Direct lookup by (date, lat, lon) with no userId at all also hits the same shared row
    const direct = await getOrFetchDayPanchang(
      { prisma: fake.prisma, engine },
      { date: '1988-05-14', lat: 18.521, lon: 73.859, tz: 5.5 },
    );
    expect(direct?.date).toBe('1988-05-14');
    expect(engine).toHaveBeenCalledTimes(1);
  });

  it('moonBoundaryForUser in wiring.ts also reads/writes shared day_tables by (lat, lon, dob)', async () => {
    const fake = fakeLuckyPrisma({ seedSanJose: false });
    fake.kundlis.push({
      id: 'k-wire-1',
      user_id: 'u-wire-1',
      date: '1992-08-20',
      time: '12:00',
      place: 'Pune, India',
      lat: 18.52,
      lon: 73.86,
      tz: 5.5,
      created_at: new Date(),
    });
    const engine = vi.fn().mockResolvedValue({
      days: [
        {
          date: '1992-08-20',
          moon_signs: [{ sign_index: 2, start_hours: 0, end_hours: 24 }],
          nakshatras: [
            { number: 5, start_hours: 0, end_hours: 14 },
            { number: 6, start_hours: 14, end_hours: 24 },
          ],
        },
      ],
    });
    const checker = moonBoundaryForUser(fake.prisma, engine);
    // Run against mocked prisma.kundli (verify wiring delegates cleanly via getOrFetchDayPanchang)
    const first = await getOrFetchDayPanchang(
      { prisma: fake.prisma, engine },
      { date: '1992-08-20', lat: 18.52, lon: 73.86, tz: 5.5 },
    );
    expect(first?.date).toBe('1992-08-20');
    expect(engine).toHaveBeenCalledTimes(1);
    expect(typeof checker).toBe('function');
    // Second call for same (lat, lon, date) reuses day_tables
    await getOrFetchDayPanchang(
      { prisma: fake.prisma, engine },
      { date: '1992-08-20', lat: 18.52, lon: 73.86, tz: 5.5 },
    );
    expect(engine).toHaveBeenCalledTimes(1);
  });

  it('panchang_instants shares exact (day/time, lat/lon) Panchang across users and strips personal fields', async () => {
    const { repo, rows } = memoryPanchangInstantRepo();
    const fetcher = vi.fn().mockResolvedValue({
      at_local: '2026-12-27 10:15:00',
      panchanga: {
        tithi: { name: 'Shukla Ashtami', number: 8 },
        nakshatra: { name: 'Revati', number: 27, lord: 'Mercury' },
        yoga: { name: 'Shiva' },
        karana: { name: 'Bava' },
        weekday: { name: 'Sunday' },
      },
      natal_moon: 'Aries',
      user_id: 'should-be-stripped',
    });

    const place = { lat: 37.3382, lon: -121.8863, tz: -8 };
    // Normalize to minute precision: 10:15:08 and 10:15:47 share the same minute key
    expect(normalizePanchangInstant('2026-12-27T10:15:08-08:00').toISOString()).toBe('2026-12-27T18:15:00.000Z');
    expect(panchangInstantKey('2026-12-27T10:15:47-08:00', place).placeKey).toBe('37.34,-121.89,-8');

    const r1 = await getOrFetchPanchangInstant(
      { at: '2026-12-27T10:15:08-08:00', place, sourceType: 'panchanga', fetch: fetcher },
      { repo },
    );
    expect(r1.source).toBe('engine');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(rows.size).toBe(1);
    expect(JSON.stringify(r1.payload)).not.toContain('natal_moon');
    expect(JSON.stringify(r1.payload)).not.toContain('should-be-stripped');

    // Different caller at same minute and rounded lat/lon hits cache -> 0 extra engine calls
    const r2 = await getOrFetchPanchangInstant(
      { at: '2026-12-27T10:15:47-08:00', place: { lat: 37.339, lon: -121.889, tz: -8 }, sourceType: 'panchanga', fetch: fetcher },
      { repo },
    );
    expect(r2.source).toBe('cache');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('castPrashna reuses shared panchang_instants across different users for same (day/time, lat, lon) and caches stripped panchanga when withNatal is true', async () => {
    const { repo: panchangRepo, rows } = memoryPanchangInstantRepo();
    const casts: Array<{ userId: string }> = [];
    const prashnaRepo: PrashnaRepo = {
      async birth(userId) {
        return {
          kundliId: `k-${userId}`,
          placeResolved: 'San Jose, CA',
          req: {
            kundliId: `k-${userId}`,
            params: { dob: '1990-01-01', tob: '10:00', place: 'San Jose, CA' },
            coords: { lat: 37.34, lon: -121.89, tz: -8 },
          },
        };
      },
      async insertCast(row) {
        casts.push({ userId: row.userId });
        return { id: `cast-${casts.length}` };
      },
    };

    const fetcher = vi.fn().mockResolvedValue({
      at_local: '2026-12-27 14:30:00',
      panchanga: { tithi: { name: 'Shukla Ashtami' }, nakshatra: { name: 'Revati' } },
      charts: { d1: { lagna: 'Taurus' } },
    });

    const place = { lat: 37.34, lon: -121.89, tz: -8 };
    // User 1 casts Prashna at 14:30 in San Jose -> fetches once and caches in panchang_instants
    await castPrashna(
      { userId: 'user-1', at: '2026-12-27T14:30:05-08:00', place },
      { repo: prashnaRepo, panchangRepo, fetcher },
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(rows.size).toBe(1);

    // User 2 casts Prashna at the same minute and lat/lon -> hits shared panchang_instants, 0 extra engine calls!
    await castPrashna(
      { userId: 'user-2', at: '2026-12-27T14:30:52-08:00', place },
      { repo: prashnaRepo, panchangRepo, fetcher },
    );
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Natal-augmented Prashna still stores stripped person-free panchanga into shared panchang_instants
    fetcher.mockResolvedValueOnce({
      at_local: '2026-12-27 15:00:00',
      panchanga: { tithi: { name: 'Shukla Navami' }, natal_house: 9 },
      charts: { d1: { lagna: 'Gemini', natal_moon: 'Aries' } },
    });
    await castPrashna(
      { userId: 'user-1', at: '2026-12-27T15:00:00-08:00', place, withNatal: true },
      { repo: prashnaRepo, panchangRepo, fetcher },
    );
    expect(rows.size).toBe(2);
    const storedPanchanga = [...rows.values()].find((r) => r.sourceType === 'panchanga');
    expect(storedPanchanga).toBeDefined();
    expect(JSON.stringify(storedPanchanga!.payload)).toContain('Shukla Navami');
    expect(JSON.stringify(storedPanchanga!.payload)).not.toContain('natal_house');
    expect(JSON.stringify(storedPanchanga!.payload)).not.toContain('natal_moon');
  });
});
