import { describe, expect, it, vi } from 'vitest';
import { getTransitTimezoneAliases } from '../../../src/config/env.js';
import {
  getDefaultTimezonePlaceSeeds,
  resolveSharedSkyPlace,
  resolveSharedSkyPlaceKey,
  resolveSkyPlacePreset,
} from '../../../src/reading/transits/timezoneMap.js';
import {
  getSharedRange,
  rangeKey,
  snapshotKey,
  sourceHash,
  type CachedRow,
  type EphemerisRepo,
} from '../../../src/reading/transits/ephemerisCache.js';
import type { TransitRangePayload } from '../../../src/reading/chartData/transitRange.js';

const PUNE = { lat: 18.52, lon: 73.857, tz: 5.5 };
const DELHI = { lat: 28.6139, lon: 77.209, tz: 5.5 };
const MUMBAI = { lat: 19.076, lon: 72.8777, tz: 5.5 };
const SAN_JOSE_PST = { lat: 37.341, lon: -121.894, tz: -8 };
const SAN_JOSE_PDT = { lat: 37.341, lon: -121.894, tz: -7 };

function memRepo() {
  const ranges = new Map<string, CachedRow<TransitRangePayload>>();
  const rk = (k: ReturnType<typeof rangeKey>) => Object.values(k).join('|');
  const repo: EphemerisRepo & { ranges: typeof ranges } = {
    ranges,
    async getSnapshot() {
      return null;
    },
    async putSnapshot() {},
    async getRange(k) {
      return ranges.get(rk(k)) ?? null;
    },
    async putRange(k, _p, r) {
      ranges.set(rk(k), { payload: r.payload, calcVersion: r.calcVersion, sourceHash: sourceHash(r.payload), fetchedAt: new Date(0) });
    },
    async getOverlay() {
      return null;
    },
    async putOverlay() {},
  };
  return repo;
}

describe('transit timezoneMap (India IST Pune/Delhi shared sky)', () => {
  it('resolves Pune, Delhi, and other IST (+5.5) coordinates to the single canonical India sky anchor', () => {
    expect(resolveSharedSkyPlaceKey(PUNE)).toBe('18.52,73.86,5.5');
    expect(resolveSharedSkyPlaceKey(DELHI)).toBe('18.52,73.86,5.5');
    expect(resolveSharedSkyPlaceKey(MUMBAI)).toBe('18.52,73.86,5.5');
    expect(resolveSharedSkyPlace(DELHI)).toEqual({ lat: 18.52, lon: 73.86, tz: 5.5 });
  });

  it('leaves non-aliased timezones (San Jose PST/PDT) untouched', () => {
    expect(resolveSharedSkyPlaceKey(SAN_JOSE_PST)).toBe('37.34,-121.89,-8');
    expect(resolveSharedSkyPlaceKey(SAN_JOSE_PDT)).toBe('37.34,-121.89,-7');
  });

  it('gives Pune and Delhi identical rangeKey while keeping snapshotKey city-exact (horizon/lagna safety)', () => {
    const puneRange = rangeKey({ from: '2015-01-01', to: '2015-12-31', step: 'day' }, PUNE);
    const delhiRange = rangeKey({ from: '2015-01-01', to: '2015-12-31', step: 'day' }, DELHI);
    expect(delhiRange).toEqual(puneRange);
    expect(delhiRange.placeKey).toBe('18.52,73.86,5.5');

    const puneSnap = snapshotKey('2015-06-01T12:00:00+05:30', PUNE);
    const delhiSnap = snapshotKey('2015-06-01T12:00:00+05:30', DELHI);
    expect(puneSnap.placeKey).toBe('18.52,73.86,5.5');
    expect(delhiSnap.placeKey).toBe('28.61,77.21,5.5');
    expect(delhiSnap.placeKey).not.toBe(puneSnap.placeKey);
  });

  it('serves Delhi from the shared India cache populated by Pune with zero extra Radha calls', async () => {
    const repo = memRepo();
    const sky = {
      from: '2015-01-01',
      to: '2015-12-31',
      planets: ['Sa', 'Ju', 'Ra', 'Ke'],
      natal: null,
      ingresses: [],
      stations: [],
      lunations: [],
      eclipses: [],
      sade_sati: [],
      dhaiya: [],
    } as unknown as TransitRangePayload;
    const fetchRange = vi.fn(async () => sky);

    const a = await getSharedRange({ from: '2015-01-01', to: '2015-12-31', step: 'day' }, PUNE, { repo, fetchRange });
    const b = await getSharedRange({ from: '2015-01-01', to: '2015-12-31', step: 'day' }, DELHI, { repo, fetchRange });

    expect(a.source).toBe('radha');
    expect(b.source).toBe('cache');
    expect(fetchRange).toHaveBeenCalledTimes(1);
    expect(repo.ranges.size).toBe(1);
  });

  it('resolves CLI presets for india, in-ist, Asia/Kolkata, pune, delhi, sanjose, and raw coords', () => {
    for (const token of ['india', 'in-ist', 'Asia/Kolkata', 'IST', 'pune', 'delhi', 'new_delhi', 'New Delhi', '28.61,77.21,5.5']) {
      const res = resolveSkyPlacePreset(token);
      expect(res, token).not.toBeNull();
      expect(res!.canonical).toEqual({ lat: 18.52, lon: 73.86, tz: 5.5 });
      expect(res!.tzId).toBe('in-ist');
    }
    const sj = resolveSkyPlacePreset('sanjose');
    expect(sj?.canonical).toEqual({ lat: 37.34, lon: -121.89, tz: -8 });
    expect(resolveSkyPlacePreset('unknown-place')).toBeNull();
  });

  it('emits Pune and Delhi seed rows pointing to canonical India sky key 18.52,73.86,5.5', () => {
    const seeds = getDefaultTimezonePlaceSeeds();
    expect(seeds.map((s) => ({ slug: s.city_slug, key: s.place_key, canonical: s.canonical_sky_place_key, tz: s.iana_tz }))).toEqual([
      { slug: 'pune', key: '18.52,73.86,5.5', canonical: '18.52,73.86,5.5', tz: 'Asia/Kolkata' },
      { slug: 'delhi', key: '28.61,77.21,5.5', canonical: '18.52,73.86,5.5', tz: 'Asia/Kolkata' },
    ]);
  });

  it('supports TRANSIT_TIMEZONE_ALIASES env override and falls back cleanly on malformed JSON', () => {
    const fallback = getTransitTimezoneAliases({ TRANSIT_TIMEZONE_ALIASES: '{bad json' } as NodeJS.ProcessEnv);
    expect(fallback[0]?.tzId).toBe('in-ist');

    const customEnv = {
      TRANSIT_TIMEZONE_ALIASES: JSON.stringify([
        {
          tzId: 'uk-gmt',
          ianaTz: 'Europe/London',
          utcOffsetHours: 0,
          canonicalPlace: { lat: 51.51, lon: -0.13, tz: 0 },
          aliases: ['uk', 'london'],
          cities: [{ slug: 'london', label: 'London, UK', lat: 51.5072, lon: -0.1276, aliases: ['london'] }],
        },
      ]),
    } as NodeJS.ProcessEnv;
    expect(resolveSharedSkyPlaceKey({ lat: 53.48, lon: -2.24, tz: 0 }, customEnv)).toBe('51.51,-0.13,0');
  });
});
