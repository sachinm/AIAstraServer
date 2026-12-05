/**
 * Timezone-to-canonical-sky resolver for horizon-independent planetary transits (`transit_range_skies`).
 *
 * Astronomical boundary (docs/TODOS.md 2026-11-22, commit 1c1daaf):
 * - Planetary longitudes, sign stays, retrogrades, stations, lunations, eclipses, and local civil dates in
 *   `transit_range_skies` depend ONLY on the UTC instant and UTC offset. Therefore cities inside the same fixed-offset
 *   timezone — such as Pune (`18.52,73.86,5.5`) and Delhi (`28.61,77.21,5.5`) in India IST (`Asia/Kolkata`, `+5.5`) —
 *   share 100% identical planetary sky rows under one canonical `place_key` (`18.52,73.86,5.5`).
 * - NEVER use this resolver for sunrise-based `day_tables`, Rahu Kaal, hora, local-lagna `transit_instants`, or
 *   `prashna` casts, where geographic latitude and longitude change sunrise and the Ascendant by 13–45+ minutes.
 *
 * Pure clock & coordinate lookup; zero astrology computation.
 */
import { getTransitTimezoneAliases, type TransitTimezoneAlias } from '../../config/env.js';
import { roundPlace, type AtPlace } from '../chartData/place.js';

export interface ResolvedSkyPreset {
  canonical: AtPlace;
  tzId: string;
  ianaTz?: string;
  matchedCity?: string;
}

export interface TimezonePlaceSeed {
  place_key: string;
  city_slug: string;
  city_label: string;
  lat: number;
  lon: number;
  iana_tz: string;
  tz_id: string;
  utc_offset_hours: number;
  canonical_sky_place_key: string;
}

const BUILTIN_NON_TZ_PRESETS: Record<string, { place: AtPlace; tzId: string; ianaTz: string }> = {
  sanjose: { place: { lat: 37.341, lon: -121.894, tz: -8 }, tzId: 'us-pst', ianaTz: 'America/Los_Angeles' },
  'sanjose-pdt': { place: { lat: 37.341, lon: -121.894, tz: -7 }, tzId: 'us-pdt', ianaTz: 'America/Los_Angeles' },
};

function formatPlaceKey(p: AtPlace): string {
  const r = roundPlace(p);
  return `${r.lat.toFixed(2)},${r.lon.toFixed(2)},${r.tz}`;
}

function findTimezoneByOffset(tz: number, aliases: readonly TransitTimezoneAlias[]): TransitTimezoneAlias | undefined {
  return aliases.find((a) => Math.abs(a.utcOffsetHours - tz) < 1e-6);
}

/**
 * Resolve any `AtPlace` to its canonical timezone anchor for `transit_range_skies`.
 * For India IST (`tz === 5.5`), both Pune (`18.52,73.86,5.5`) and Delhi (`28.61,77.21,5.5`) resolve to
 * `{ lat: 18.52, lon: 73.86, tz: 5.5 }` (`place_key = '18.52,73.86,5.5'`).
 * Places whose offset is not in `TRANSIT_TIMEZONE_ALIASES` are returned rounded and unchanged.
 */
export function resolveSharedSkyPlace(place: AtPlace, env: NodeJS.ProcessEnv = process.env): AtPlace {
  const r = roundPlace(place);
  const hit = findTimezoneByOffset(r.tz, getTransitTimezoneAliases(env));
  if (hit) return roundPlace(hit.canonicalPlace);
  return r;
}

/** Canonical two-decimal `place_key` for `transit_range_skies` after timezone resolution. */
export function resolveSharedSkyPlaceKey(place: AtPlace, env: NodeJS.ProcessEnv = process.env): string {
  return formatPlaceKey(resolveSharedSkyPlace(place, env));
}

/**
 * Resolve a CLI/API preset name (`india`, `in-ist`, `Asia/Kolkata`, `pune`, `delhi`, `new_delhi`, `sanjose`)
 * or raw `lat,lon,tz` coordinates to its canonical `transit_range_skies` anchor.
 */
export function resolveSkyPlacePreset(input: string, env: NodeJS.ProcessEnv = process.env): ResolvedSkyPreset | null {
  const raw = input.trim();
  if (!raw) return null;
  const norm = raw.toLowerCase();

  const aliases = getTransitTimezoneAliases(env);
  for (const tz of aliases) {
    if (tz.tzId.toLowerCase() === norm || tz.ianaTz.toLowerCase() === norm || tz.aliases.includes(norm)) {
      return { canonical: roundPlace(tz.canonicalPlace), tzId: tz.tzId, ianaTz: tz.ianaTz };
    }
    for (const city of tz.cities) {
      if (city.slug.toLowerCase() === norm || city.aliases.includes(norm)) {
        return { canonical: roundPlace(tz.canonicalPlace), tzId: tz.tzId, ianaTz: tz.ianaTz, matchedCity: city.slug };
      }
    }
  }

  const fixed = BUILTIN_NON_TZ_PRESETS[norm];
  if (fixed) {
    return { canonical: roundPlace(fixed.place), tzId: fixed.tzId, ianaTz: fixed.ianaTz, matchedCity: norm };
  }

  const parts = raw.split(',');
  if (parts.length === 3) {
    const [lat, lon, tz] = parts.map(Number);
    if ([lat, lon, tz].every((n) => Number.isFinite(n))) {
      const inputPlace: AtPlace = { lat: lat!, lon: lon!, tz: tz! };
      const canonical = resolveSharedSkyPlace(inputPlace, env);
      const hit = findTimezoneByOffset(canonical.tz, aliases);
      return {
        canonical,
        tzId: hit?.tzId ?? `utc${canonical.tz >= 0 ? '+' : ''}${canonical.tz}`,
        ianaTz: hit?.ianaTz,
      };
    }
  }

  return null;
}

/** Seed rows for the `transit_timezone_places` PostgreSQL association table (M58). */
export function getDefaultTimezonePlaceSeeds(env: NodeJS.ProcessEnv = process.env): TimezonePlaceSeed[] {
  const seeds: TimezonePlaceSeed[] = [];
  for (const tz of getTransitTimezoneAliases(env)) {
    const canonicalKey = formatPlaceKey(tz.canonicalPlace);
    for (const city of tz.cities) {
      const cityPlace = roundPlace({ lat: city.lat, lon: city.lon, tz: tz.utcOffsetHours });
      seeds.push({
        place_key: formatPlaceKey(cityPlace),
        city_slug: city.slug,
        city_label: city.label,
        lat: city.lat,
        lon: city.lon,
        iana_tz: tz.ianaTz,
        tz_id: tz.tzId,
        utc_offset_hours: tz.utcOffsetHours,
        canonical_sky_place_key: canonicalKey,
      });
    }
  }
  return seeds;
}
