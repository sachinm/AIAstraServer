/**
 * Zero-LLM Stored-Data Slice Extractor for Dedicated Cheap Technical & Utility Flows (Clarify v2).
 *
 * Extracts ONLY the exact stored Radha data slices requested (`d1_planets`, `d1_houses`, `varga_d9`, `varga_d10`,
 * `dasha_current`, `dasha_past`, `jaimini_points`, `nakshatra_star`, `yogas_doshas`, `transits_current`,
 * `annual_tp`, `shadbala_sav`, `today_date`, `panchang_today`) from pre-computed `DigestView`, `ActivationRow[]`,
 * `Dossier`, `TransitChart`, and shared `day_tables`.
 *
 * Pure selection and projection only — ZERO astrological computation in Node.
 */
import type { DigestView } from '../digest/types.js';
import type { ActivationRow } from '../digest/activation.js';
import type { Dossier } from '../facts/types.js';
import type { TransitChart } from '../transits/types.js';
import type { LookupSlice } from '../clarify/questionTypes.js';
import type { Horizon } from '../packs/frames.js';
import { horizonRange } from '../packs/frames.js';

export interface ChartLookupExtractionInput {
  slices: readonly LookupSlice[];
  asOf: string;
  horizon?: Horizon;
  digest?: DigestView | null;
  activation?: readonly ActivationRow[] | null;
  dossier?: Dossier | null;
  transits?: TransitChart | null;
  todayPanchang?: Record<string, unknown> | null;
}

export interface ChartLookupExtraction {
  asOf: string;
  slicesIncluded: LookupSlice[];
  missingSlices: string[];
  data: Record<string, unknown>;
}

/** Projects stored D1 or Varga planet placements directly from DigestView (or Dossier fallback). */
function extractVargaPlanets(varga: string, digest?: DigestView | null, dossier?: Dossier | null): unknown[] | null {
  if (digest?.status === 'ready') {
    const cards = digest.planets(varga);
    if (cards.length > 0) {
      return cards.map((p) => ({
        planet: p.planet,
        sign: p.sign,
        house: p.house,
        degree: p.degree,
        star: p.star,
        pada: p.pada,
        starLord: p.starLord,
        dignity: p.dignity,
        retro: p.retro ?? false,
        combust: p.combust ?? false,
      }));
    }
  }
  if (varga === 'D1' && dossier?.bodies) {
    return Object.entries(dossier.bodies).map(([planet, b]) => {
      const rec = b as unknown as Record<string, unknown>;
      const nak = (rec.nak && typeof rec.nak === 'object' ? (rec.nak as Record<string, unknown>) : null);
      return {
        planet,
        sign: rec.sign_name ?? rec.sign ?? null,
        house: rec.house ?? rec.h ?? null,
        degree: rec.deg_in_sign ?? rec.degree ?? rec.deg ?? null,
        star: nak?.name ?? rec.star ?? rec.nakshatra ?? null,
        pada: nak?.pada ?? rec.pada ?? null,
        starLord: nak?.lord ?? rec.star_lord ?? null,
        dignity: rec.dignity ?? null,
        retro: Boolean(rec.retro ?? rec.retrograde),
        combust: Boolean(rec.combust),
      };
    });
  }
  const dossierVargas = (dossier as unknown as { vargas?: Record<string, Record<string, unknown>> } | null)?.vargas;
  const vargaBlock = dossierVargas?.[varga];
  if (vargaBlock && typeof vargaBlock === 'object') {
    const rawPlanets = (vargaBlock.planets ?? vargaBlock.bodies) as Record<string, unknown> | undefined;
    if (rawPlanets && typeof rawPlanets === 'object') {
      return Object.entries(rawPlanets).map(([planet, p]) => {
        const rec = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
        return {
          planet,
          sign: rec.sign_name ?? rec.sign ?? null,
          house: rec.house ?? rec.h ?? null,
          dignity: rec.dignity ?? null,
          retro: Boolean(rec.retro ?? rec.retrograde),
          combust: Boolean(rec.combust),
        };
      });
    }
  }
  return null;
}

function extractD1Houses(digest?: DigestView | null, dossier?: Dossier | null): unknown[] | null {
  if (digest?.status === 'ready') {
    const houses = digest.houses('D1');
    if (houses.length > 0) {
      return houses.map((h) => ({
        house: h.house,
        sign: h.sign,
        lord: h.lord,
        lordHouse: h.lordHouse,
        lordSign: h.lordSign,
        lordDignity: h.lordDignity,
        occupants: h.occupants.map((o) => o.planet),
        sav: h.sav,
        arudha: h.arudha,
      }));
    }
  }
  if (dossier?.houses) {
    return Object.entries(dossier.houses).map(([num, h]) => {
      const rec = h as unknown as Record<string, unknown>;
      return {
        house: Number(num),
        sign: rec.sign_name ?? rec.sign ?? null,
        lord: rec.lord ?? null,
        lordHouse: rec.lord_house ?? rec.lord_h ?? null,
        occupants: rec.occupants ?? rec.occ ?? [],
        sav: rec.sav ?? null,
      };
    });
  }
  return null;
}

/** Extracts ONLY the requested stored chart slices for the cheap technical lookup agent. */
export function extractChartLookupSlice(input: ChartLookupExtractionInput): ChartLookupExtraction {
  const wanted = input.slices.length ? [...new Set(input.slices)] : (['d1_planets', 'd1_houses'] as LookupSlice[]);
  const data: Record<string, unknown> = { as_of: input.asOf };
  const included: LookupSlice[] = [];
  const missing: string[] = [];

  for (const slice of wanted) {
    switch (slice) {
      case 'today_date': {
        data.today_date = { iso: input.asOf };
        included.push(slice);
        break;
      }
      case 'panchang_today': {
        if (input.todayPanchang) {
          data.panchang_today = input.todayPanchang;
          included.push(slice);
        } else {
          missing.push('panchang_today');
        }
        break;
      }
      case 'd1_planets': {
        const planets = extractVargaPlanets('D1', input.digest, input.dossier);
        const lagna = input.digest?.house('D1', 1)?.sign ?? (input.dossier as unknown as { lagna?: unknown })?.lagna ?? null;
        if (planets) {
          data.d1_lagna = lagna;
          data.d1_planets = planets;
          included.push(slice);
        } else {
          missing.push('d1_planets');
        }
        break;
      }
      case 'd1_houses': {
        const houses = extractD1Houses(input.digest, input.dossier);
        if (houses) {
          data.d1_houses = houses;
          included.push(slice);
        } else {
          missing.push('d1_houses');
        }
        break;
      }
      case 'varga_d9': {
        const d9 = extractVargaPlanets('D9', input.digest, input.dossier);
        if (d9) {
          data.varga_d9 = { lagna: input.digest?.house('D9', 1)?.sign ?? null, planets: d9 };
          included.push(slice);
        } else {
          missing.push('varga_d9');
        }
        break;
      }
      case 'varga_d10': {
        const d10 = extractVargaPlanets('D10', input.digest, input.dossier);
        if (d10) {
          data.varga_d10 = { lagna: input.digest?.house('D10', 1)?.sign ?? null, planets: d10 };
          included.push(slice);
        } else {
          missing.push('varga_d10');
        }
        break;
      }
      case 'varga_other': {
        if (input.digest?.status === 'ready') {
          const otherVargas = input.digest.vargas().filter((v) => v !== 'D1' && v !== 'D9' && v !== 'D10').slice(0, 6);
          if (otherVargas.length) {
            data.other_vargas = Object.fromEntries(
              otherVargas.map((v) => [
                v,
                {
                  lagna: input.digest!.house(v, 1)?.sign ?? null,
                  planets: extractVargaPlanets(v, input.digest, null),
                },
              ]),
            );
            included.push(slice);
          } else {
            missing.push('varga_other');
          }
        } else {
          missing.push('varga_other');
        }
        break;
      }
      case 'dasha_current':
      case 'dasha_past': {
        const currentVim = input.dossier?.dasha?.vimshottari?.current ?? null;
        const hz = input.horizon ? horizonRange(input.horizon, input.asOf) : { from: input.asOf, to: input.asOf };
        const activeRows = (input.activation ?? [])
          .filter((r) => r.level <= 3 && r.from <= hz.to && r.to >= hz.from)
          .slice(0, 24)
          .map((r) => ({ system: r.system, level: r.level, lord: r.lord, sign: r.sign, from: r.from, to: r.to, houses: r.houses }));
        if (currentVim || activeRows.length) {
          data[slice] = {
            ...(currentVim ? { vimshottari_current: currentVim } : {}),
            ...(activeRows.length ? { active_periods: activeRows } : {}),
          };
          included.push(slice);
        } else {
          missing.push(slice);
        }
        break;
      }
      case 'jaimini_points': {
        const pts = input.digest?.status === 'ready' ? input.digest.points('D1') : [];
        const dossierJaimini = (input.dossier as unknown as { jaimini?: unknown } | null)?.jaimini;
        if (pts.length) {
          data.jaimini_points = pts.map((p) => ({
            id: p.id,
            planet: p.planet ?? null,
            sign: p.sign,
            house: p.house,
            lord: p.lord,
            lordHouse: p.lordHouse,
          }));
          included.push(slice);
        } else if (dossierJaimini && typeof dossierJaimini === 'object') {
          data.jaimini_points = dossierJaimini;
          included.push(slice);
        } else {
          missing.push('jaimini_points');
        }
        break;
      }
      case 'nakshatra_star': {
        const star = input.digest?.status === 'ready' ? input.digest.star() : null;
        const moonCard = input.digest?.status === 'ready' ? input.digest.planet('D1', 'Mo') : null;
        const dossierMoon = (input.dossier?.bodies as Record<string, unknown> | undefined)?.Mo as Record<string, unknown> | undefined;
        const dossierMoonNak =
          dossierMoon?.nak && typeof dossierMoon.nak === 'object' ? (dossierMoon.nak as Record<string, unknown>) : null;
        if (star || moonCard) {
          data.nakshatra_star = {
            ...(star ? { profile: star } : {}),
            ...(moonCard ? { moon: { sign: moonCard.sign, house: moonCard.house, star: moonCard.star, pada: moonCard.pada, starLord: moonCard.starLord } } : {}),
          };
          included.push(slice);
        } else if (dossierMoon && dossierMoonNak) {
          data.nakshatra_star = {
            moon: {
              sign: dossierMoon.sign_name ?? dossierMoon.sign ?? null,
              house: dossierMoon.house ?? null,
              star: dossierMoonNak.name ?? null,
              pada: dossierMoonNak.pada ?? null,
              starLord: dossierMoonNak.lord ?? null,
            },
          };
          included.push(slice);
        } else {
          missing.push('nakshatra_star');
        }
        break;
      }
      case 'yogas_doshas': {
        const yogas = input.digest?.status === 'ready' ? input.digest.yogas() : [];
        const dossierYogas = (input.dossier as unknown as { yogas?: unknown[] } | null)?.yogas;
        if (yogas.length) {
          data.yogas_doshas = yogas.slice(0, 25).map((y) => ({
            name: y.name,
            class: y.class,
            planets: y.planets,
            houses: y.houses,
          }));
          included.push(slice);
        } else if (Array.isArray(dossierYogas) && dossierYogas.length) {
          data.yogas_doshas = dossierYogas.slice(0, 25);
          included.push(slice);
        } else {
          missing.push('yogas_doshas');
        }
        break;
      }
      case 'transits_current': {
        if (input.transits) {
          const near = (input.transits.rows ?? [])
            .filter((r) => {
              const rec = r as unknown as Record<string, unknown>;
              const from = String(rec.from ?? rec.start ?? '');
              const to = String(rec.to ?? rec.end ?? '');
              return (!from || from <= input.asOf) && (!to || to >= input.asOf);
            })
            .slice(0, 18);
          data.transits_current = {
            as_of: input.transits.as_of,
            sade_sati: input.transits.sade_sati ?? null,
            now: input.transits.now ?? null,
            rows: near.length ? near : (input.transits.rows ?? []).slice(0, 12),
          };
          included.push(slice);
        } else {
          missing.push('transits_current');
        }
        break;
      }
      case 'annual_tp': {
        const year = Number(input.asOf.slice(0, 4));
        const annual = input.digest?.status === 'ready' ? [...input.digest.annual(year), ...input.digest.annual(year - 1)] : [];
        if (annual.length) {
          data.annual_tp = annual.slice(0, 4).map((a) => ({
            kind: a.kind,
            year: a.year,
            varga: a.varga,
            lagna: a.lagna,
            yearLord: a.yearLord ?? null,
            yearLordRetro: a.yearLordRetro ?? null,
            horaLord: a.horaLord ?? null,
            muntha: a.muntha ?? null,
            start: a.start ?? null,
            end: a.end ?? null,
          }));
          included.push(slice);
        } else {
          missing.push('annual_tp');
        }
        break;
      }
      case 'shadbala_sav': {
        if (input.digest?.status === 'ready') {
          const sav = input.digest.houses('D1').map((h) => ({ house: h.house, sign: h.sign, sav: h.sav }));
          const strength = input.digest.planets('D1').map((p) => ({
            planet: p.planet,
            dignity: p.dignity,
            shadbalaRatio: p.shadbalaRatio ?? null,
            shadbalaRank: p.shadbalaRank ?? null,
            shadbalaRupa: p.shadbalaRupa ?? null,
          }));
          data.shadbala_sav = { sav, planets: strength };
          included.push(slice);
        } else {
          missing.push('shadbala_sav');
        }
        break;
      }
    }
  }

  return { asOf: input.asOf, slicesIncluded: included, missingSlices: missing, data };
}
