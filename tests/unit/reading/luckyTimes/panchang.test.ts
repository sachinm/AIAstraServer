/** The personal Panchang (docs/happy-hours/02) on thirty-one real engine days near San Jose and a made-up birth. */
import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askPanchang, parseDate, parseTime } from '../../../../src/reading/luckyTimes/ask.js';
import { buildDay, getDay, getMonth } from '../../../../src/reading/luckyTimes/panchangDay.js';
import { geoPlaceKey, placeByKey } from '../../../../src/reading/luckyTimes/places.js';
import { beginnings, restraints, ruling } from '../../../../src/reading/luckyTimes/rules.js';
import { SCENARIOS } from '../../../../src/reading/luckyTimes/scenarios.js';
import { setDevicePlace, type LuckyDeps } from '../../../../src/reading/luckyTimes/service.js';
import { scenarioDay, toMin, type DayRow } from '../../../../src/reading/luckyTimes/windows.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

const read = (f: string) => JSON.parse(fs.readFileSync(`evals/fixtures/day-tables/panchang-v5/${f}.json`, 'utf8'));
const ROWS = read('near-san-jose').days as DayRow[];
const GRADE = read('grade-made-up-birth') as { natal: unknown; days: Array<{ date: string }> };
const row = (date: string) => ROWS.find((r) => r.date === date)!;
const between = (r: Record<string, any>) => (x: { date: string }) => x.date >= r.params.from && x.date <= r.params.to;
const engine = vi.fn(async (type: string, f: Record<string, unknown>) => (type === 'daily_grade' ? { natal: GRADE.natal, days: GRADE.days.filter(between(f)) } : { days: ROWS.filter(between(f)) }));

let deps: LuckyDeps;
/** Saturday 26 December 2026, 11:00 in San Jose */
const NOON = new Date('2026-12-26T19:00:00Z');
beforeEach(async () => {
  engine.mockClear();
  deps = { prisma: fakeLuckyPrisma({ seedSanJose: false }).prisma as never, engine, natalFor: async () => ({ kundliId: 'k1', fields: {} }), now: () => NOON };
  await setDevicePlace(deps, 'u1', { lat: 37.3382, lon: -121.8863, tz: 'America/Los_Angeles' });
});

describe('the place from the phone', () => {
  it('is rounded, keeps its zone and is named by the nearest city', () => {
    const key = geoPlaceKey(37.33821, -121.88633, 'America/Los_Angeles');
    expect(key).toBe('geo:37.3,-121.9,America/Los_Angeles');
    expect(placeByKey(key!)!.name).toBe('Near San Jose');
    expect(placeByKey(geoPlaceKey(18.52, 73.86, 'Asia/Kolkata')!)!.name).toBe('Near Pune');
  });
  it('refuses a zone that cannot belong to the longitude, a bad zone, and the polar regions', () => {
    expect(geoPlaceKey(37.3, -121.9, 'Asia/Kolkata')).toBeNull();
    expect(geoPlaceKey(37.3, -121.9, 'Nowhere/Land')).toBeNull();
    expect(geoPlaceKey(69.6, 18.9, 'Europe/Oslo')).toBeNull();
  });
});

describe('the rules of the day', () => {
  it('never offers a beginning inside Rahu Kaal or any other restraint, for anyone, on any day', () => {
    for (const r of ROWS) {
      const held = restraints(r);
      const offered = [...beginnings(r), ...SCENARIOS.flatMap((s) => scenarioDay(r, s).windows)];
      for (const w of offered) for (const h of held) expect(Math.min(w.to, h.to) - Math.max(w.from, h.from), `${r.date} ${h.kind}`).toBeLessThanOrEqual(0);
    }
  });
  it('cuts Abhijit by Rahu Kaal when they overlap', () => {
    const r = { ...row('2026-12-31'), bhadra: [], yogas: [], tithis: [], panchanga_at_noon: undefined, varjyam: [], gulikai: undefined, yamagandam: undefined, durmuhurtam: [], abhijit: { start: '11:45:00', end: '12:25:00' }, rahu_kalam: { start: '12:00:00', end: '13:10:00' } } as DayRow;
    expect(beginnings(r).filter((b) => b.kind === 'abhijit').map((b) => [b.from, b.to])).toEqual([[705, 720]]);
  });
  it('gives no Abhijit on Wednesday', () => {
    expect(beginnings(row('2026-12-30')).some((b) => b.kind === 'abhijit')).toBe(false);
  });
  it('holds Amavasya empty for as long as it runs', () => {
    const r = ROWS.find((x) => x.at_sunrise!.tithi!.number === 30)!;
    const end = r.at_sunrise!.tithi!.end_hours! * 60;
    expect(beginnings(r).every((b) => b.from >= end - 1)).toBe(true);
    expect(ruling(r, undefined, String).by).toBe('amavasya');
  });
  it('opens Purnima only after Bhadra', () => {
    const r = ROWS.find((x) => x.tithis!.some((t) => t.number === 15) && x.date > '2027-01-10')!;
    const purnima = r.tithis!.find((t) => t.number === 15)!;
    expect(r.bhadra!.some((b) => Math.abs(b.start_hours! - purnima.start_hours!) < 0.01)).toBe(true);
  });
  it('for a person, Chandrashtama closes the whole day', () => {
    expect(beginnings(row('2026-12-31'), { chandra_bala: { house_from_moon: 8, good: false } })).toEqual([]);
  });
});

describe('the day', () => {
  it('names the Hindu date, the five limbs with their meaning, and the timings in order', async () => {
    const r = await getDay(deps, 'u1', {});
    if (r.status !== 'ok') throw new Error(r.status);
    expect(r.day.hinduDate).toMatchObject({ paksha: 'Krishna', vikram_samvat: 2083 });
    expect(r.day.limbs.map((l) => l.limb)).toEqual(['tithi', 'nakshatra', 'yoga', 'karana', 'vara']);
    expect(r.day.limbs[1]!.facts.map((f) => f[0])).toEqual(['Deity', 'Lord', 'Gana', 'Class']);
    expect(r.day.timings.slice(0, 5).map((t) => t.name)).toEqual(['Brahma Muhurta', 'Abhijit Muhurta', 'Rahu Kaal', 'Yamaganda', 'Gulika Kaal']);
    expect([r.day.choghadiya.length, r.day.horas.length, r.day.muhurtas.length]).toEqual([16, 24, 30]);
    expect(r.day.forYou!.houses.map((h) => h.from)).toEqual(['Lagna', 'Chandra', 'Surya']);
    expect(r.day.monthNote).toMatch(/Kharmas/);
  });
  it('before sunrise it is still the previous Hindu day', async () => {
    deps.now = () => new Date('2026-12-26T12:00:00Z'); // 04:00
    const r = await getDay(deps, 'u1', {});
    expect(r).toMatchObject({ status: 'ok', today: '2026-12-25', day: { date: '2026-12-25', nowMin: 1680 } });
  });
  it('still builds a day stored before engine v1.5.0', () => {
    const old = JSON.parse(fs.readFileSync('evals/fixtures/day-tables/sanjose/2026-11.json', 'utf8')).days[4] as DayRow;
    const d = buildDay(old, undefined, null);
    expect(d.hinduDate).toBeNull();
    expect(d.limbs.length).toBeGreaterThanOrEqual(4);
    expect(d.timings.some((t) => t.key === 'vijaya')).toBe(false);
  });
});

describe('thirty days', () => {
  it('comes in tens, each with its own ruling and the person beside it, and pulls the birth once a month', async () => {
    const a = await getMonth(deps, 'u1', {});
    const c = await getMonth(deps, 'u1', { from: '2027-01-15' });
    if (a.status !== 'ok' || c.status !== 'ok') throw new Error('no month');
    expect([a.days.length, c.days.length, c.days.at(-1)!.date]).toEqual([10, 10, '2027-01-24']);
    expect(a.days.every((d) => d.you && d.ruling.line)).toBe(true);
    expect(a.slow!.map((g) => g.graha)).toEqual(['Guru', 'Shani', 'Rahu', 'Ketu']);
    expect(engine.mock.calls.filter(([t]) => t === 'daily_grade')).toHaveLength(2);
  });
});

describe('asking', () => {
  const ask = async (text: string, extra: Record<string, unknown> = {}) => {
    const r = await askPanchang(deps, 'u1', { text, ...extra });
    if (r.status !== 'ok') throw new Error(r.status);
    return r;
  };
  it('reads times and days as people say them', () => {
    expect(['3 pm', 'at 3', '3:30pm', 'at 9', '15:20', 'noon', '12 am', '3 p.m.'].map((t) => parseTime(t))).toEqual([900, 900, 930, 540, 920, 720, 0, 900]);
    expect(parseTime('in 3 days')).toBeNull();
    expect(['tomorrow', 'monday', 'next saturday', 'now'].map((t) => parseDate(t, '2026-12-26'))).toEqual(['2026-12-27', '2026-12-28', '2027-01-02', '2026-12-26']);
  });
  it('refuses Rahu Kaal absolutely and says when it ends', async () => {
    const k = row('2026-12-28').rahu_kalam!;
    const mid = Math.round((toMin(k.start) + toMin(k.end)) / 2);
    const r = await ask(`Can I sign the lease on Monday at ${Math.floor(mid / 60)}:${String(mid % 60).padStart(2, '0')} am?`);
    expect(r.say).toMatch(/^No\..*Rahu Kaal\. Begin nothing in it; it ends at/);
    expect(r.show).toEqual({ view: 'aaj', date: '2026-12-28' });
    expect(r.context.act).toBe('work.sign_contract');
  });
  it('answers the names of the day', async () => {
    expect((await ask('When is Rahu Kaal today?')).say).toMatch(/^Rahu Kaal today is .* Begin nothing in it\.$/);
    expect((await ask('What tithi is it?')).show).toEqual({ view: 'panchang', date: '2026-12-26' });
    expect((await ask('When is Amavasya?')).say).toMatch(/^Amavasya is on .*No auspicious beginnings/);
    // near San Jose this Purnima begins and ends between two sunrises, so no day is named by it
    expect((await ask('when is purnima?')).show).toEqual({ view: 'aaj', date: '2027-01-21' });
    expect((await ask('what choghadiya is running')).say).toMatch(/runs until/);
  });
  it('keeps the act through a follow-up, and asks one question when it must', async () => {
    const first = await ask('best time this week for an interview');
    expect(first.context.act).toBe('work.interview');
    expect((await ask('what about Thursday at 4 pm?', { context: first.context })).context).toMatchObject({ act: 'work.interview', date: '2026-12-31', time: 960 });
    expect((await ask('when is a good time?')).ask!.chips.length).toBeGreaterThan(2);
  });
  it('does not time care, weddings or decisions', async () => {
    expect((await ask('good time for my surgery tomorrow')).say).toMatch(/never delayed/);
    expect((await ask('wedding date in january')).say).toMatch(/priest/);
    expect(await ask('should I quit my job')).toMatchObject({ handoff: true });
    expect(await ask('tell me about cricket')).toMatchObject({ handoff: true });
  });
});
