/**
 * The places whose day tables are pulled and shared (docs/reading-engine/47 §3.5): four US time zones and India, each
 * with its IANA zone so the engine applies daylight saving per date. `sanjose` and `pune` reuse the shared-sky presets.
 * The place key (doc 35's `placeKey`) is built from the standard-time offset so a place has one key all year.
 */
import { getLuckyReferencePlaces } from '../../config/env.js';
import { CITIES } from './cities.js';
import { placeKey } from '../transits/ephemerisCache.js';
import { tzOffsetHours } from '../chartData/place.js';
import { normalizeTimeZone } from '../../services/userLocation.js';

export interface DayTablePlace {
  name: string;
  lat: number;
  lon: number;
  tzName: string;
  tzAlias?: string;
}

/** The places whose tables are pulled ahead for everyone. */
export const REFERENCE_PLACE_KEYS: readonly string[] = getLuckyReferencePlaces().map((p) => p.key);

/** Every place a person can choose. Reference places come first, so a zone name still resolves to its reference place. */
export const DAY_TABLE_PLACES: Record<string, DayTablePlace> = Object.fromEntries([
  ...getLuckyReferencePlaces().map((p): [string, DayTablePlace] => [p.key, { name: p.label, lat: p.lat, lon: p.lon, tzName: p.ianaTz, tzAlias: p.tzAlias }]),
  ...CITIES.filter(([key]) => !REFERENCE_PLACE_KEYS.includes(key)).map(([key, name, lat, lon, tzName]): [string, DayTablePlace] => [key, { name, lat, lon, tzName }]),
]);

const GEO = /^geo:(-?\d{1,2}(?:\.\d)?),(-?\d{1,3}(?:\.\d)?),([A-Za-z0-9_+\-/]{1,64})$/;

/**
 * The key of a place taken from the person's device: `geo:<lat>,<lon>,<IANA zone>`, rounded to a tenth of a degree
 * (about 10 km, under half a minute of sunrise), so no one's home is stored and neighbours share one table.
 */
export function geoPlaceKey(lat: unknown, lon: unknown, tz: unknown): string | null {
  if (typeof lat !== 'number' || typeof lon !== 'number' || typeof tz !== 'string') return null;
  // beyond the polar circles the Sun may not rise, and the engine has no sunrise to divide the day by
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 65 || Math.abs(lon) > 180) return null;
  const zone = normalizeTimeZone(tz);
  const offset = zone ? tzOffsetHours(zone, new Date(Date.UTC(2026, 0, 15))) : null;
  // a zone that cannot belong to the longitude would shift every time by hours
  if (!zone || offset === null || Math.abs(((offset - lon / 15 + 36) % 24) - 12) > 4) return null;
  return `geo:${lat.toFixed(1)},${lon.toFixed(1)},${zone}`;
}

/** A chosen city or a device place, by its key. */
export function placeByKey(key: string): DayTablePlace | null {
  if (DAY_TABLE_PLACES[key]) return DAY_TABLE_PLACES[key]!;
  const m = GEO.exec(key);
  if (!m || !normalizeTimeZone(m[3])) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return { name: `Near ${nearestCity(lat, lon)}`, lat, lon, tzName: m[3]! };
}

function nearestCity(lat: number, lon: number): string {
  let best = '';
  let least = Infinity;
  for (const p of Object.values(DAY_TABLE_PLACES)) {
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < least) [least, best] = [d, p.name];
  }
  return best.replace(/, [A-Z]{2}$/, '');
}

/** Resolves a preset key ('sanjose'), timezone alias ('us-west'), or IANA zone ('America/Los_Angeles') to the canonical key in DAY_TABLE_PLACES. */
export function resolvePlacePreset(input: unknown): string | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  const k = input.trim().toLowerCase();
  if (DAY_TABLE_PLACES[k]) return k;
  for (const [key, p] of Object.entries(DAY_TABLE_PLACES)) {
    if (p.tzAlias?.toLowerCase() === k || p.tzName.toLowerCase() === k) return key;
  }
  return null;
}

/** The zone's standard-time offset (read in mid-January), used for the request `tz` and the place key. */
export function standardOffsetHours(tzName: string): number {
  return tzOffsetHours(tzName, new Date(Date.UTC(2026, 0, 15))) ?? 0;
}

export function dayTablePlaceKey(p: DayTablePlace): string {
  return placeKey({ lat: p.lat, lon: p.lon, tz: standardOffsetHours(p.tzName) });
}
