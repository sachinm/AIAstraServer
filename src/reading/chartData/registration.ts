/**
 * The registration fetch set (docs/reading-engine/22 §7 S-5, 23 §4): at sign-up (and on every later login) the kundli
 * queue pulls EVERYTHING Radha serves about the person into `kundli_data`, through `ensureChartData` (natal) and
 * `ensureAnnualCurrent` (annual, the year that applies today), so each item is stored once and shared with the agents.
 *
 * - The set is every type of the merged catalog that is `served` and of change class `natal` or `annual`. `moving`
 *   types (transit) are never in it: they depend on the moment asked for and are fetched on demand, unstored.
 * - Order: `first` tier, then `registration`, then everything else, each by `sort_order`.
 * - The gate is the leading part of that list up to the last item the completion rule needs (served first-tier types and
 *   the types behind the ten legacy `kundlis` columns). The queue opens chat after the gate and pulls the rest after it.
 * - The rest starts with the types the manifest requires (`isRequiredRegistrationType`: `dasha.applicable`, the year
 *   chart pointer, every row of the required dasha systems, their `.l3` level-3 rows included), then the others in the
 *   same order. On the 2026-11-22 test chart every served type was selected (195), but the rest pull died part-way and
 *   the required level-3 rows sat at the end of an `on_demand` tail, so they were never asked (doc 14 §1).
 * - Items already `ready` (and not stale) are read, not fetched, so a later run resumes where an earlier one stopped.
 * Nothing here computes astrology.
 */
import { getPipelineRequiredDashas } from '../../config/env.js';
import { isRequiredRegistrationType } from '../pipeline/manifest.js';
import { PAST_READING_ANNUAL_TYPES, PAST_READING_NATAL_TYPES, type ChartDataType, type FetchTier } from './catalog.js';
import { ensureAnnualCurrent, ensureChartData, loadMergedChartTypes, type ChartItem, type EnsureDeps, type EnsureOptions } from './store.js';

const TIER_RANK: Record<FetchTier, number> = { first: 0, registration: 1, on_demand: 2 };

/** Types stored per person: natal (one row) and annual (one row per year). Never `moving`. */
export function isStoredPerPerson(t: ChartDataType): boolean {
  return (t.changeClass === 'natal' && t.variantKind === 'natal') || (t.changeClass === 'annual' && t.variantKind === 'year');
}

export interface RegistrationSet {
  /** Served natal and annual types: first tier, then registration, then the rest, each by sort_order */
  requested: ChartDataType[];
  /** Natal and annual types the catalog lists as not served: skipped, never requested */
  skipped: ChartDataType[];
}

export function registrationSet(types: readonly ChartDataType[]): RegistrationSet {
  const all = types.filter(isStoredPerPerson).sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || a.sortOrder - b.sortOrder);
  return { requested: all.filter((t) => t.served), skipped: all.filter((t) => !t.served) };
}

export interface RegistrationPlan extends RegistrationSet {
  /** Leading part of `requested` up to the last type the completion rule needs */
  gate: ChartDataType[];
  /** Everything after the gate, same order */
  rest: ChartDataType[];
  /** Served first-tier types (chat can open when all are ready) */
  firstTier: ChartDataType[];
}

/**
 * `requiredDashas`: the dasha systems the manifest requires (default PIPELINE_REQUIRED_DASHAS, as the manifest reads it);
 * their rows lead the rest. The gate is never reordered (the chart status counts it as the leading part of the list).
 */
export function registrationPlan(types: readonly ChartDataType[], requiredDashas: readonly string[] = getPipelineRequiredDashas()): RegistrationPlan {
  const set = registrationSet(types);
  const needed = (t: ChartDataType) => t.tier === 'first' || Boolean(t.legacyColumn);
  let last = -1;
  set.requested.forEach((t, i) => {
    if (needed(t)) last = i;
  });
  const gate = set.requested.slice(0, last + 1);
  const gateIds = new Set(gate.map((t) => t.id));
  const dashas = new Set(requiredDashas);
  const tail = set.requested.slice(last + 1);
  const isReq = (t: ChartDataType) => isRequiredRegistrationType(t.id, gateIds, dashas);
  const rest = [...tail.filter(isReq), ...tail.filter((t) => !isReq(t))];
  return {
    requested: [...gate, ...rest],
    skipped: set.skipped,
    gate,
    rest,
    firstTier: set.requested.filter((t) => t.tier === 'first'),
  };
}

export async function loadRegistrationPlan(deps: EnsureDeps, now: number = Date.now(), requiredDashas: readonly string[] = getPipelineRequiredDashas()): Promise<RegistrationPlan> {
  return registrationPlan(await loadMergedChartTypes(deps.repo, now), requiredDashas);
}

/** True when every served first-tier type is `ready` (vacuously true when there are none) */
export function firstTierReady(firstTier: readonly ChartDataType[], items: Record<string, ChartItem>): boolean {
  return firstTier.every((t) => items[t.id]?.status === 'ready');
}

/**
 * Fetch (or read) a list of types in the order given: consecutive natal types go to ensureChartData in one call,
 * consecutive annual types to ensureAnnualCurrent. Items are keyed by type id.
 */
export async function fetchRegistrationItems(deps: EnsureDeps, kundliId: string, types: readonly ChartDataType[], opts: EnsureOptions = {}): Promise<Record<string, ChartItem>> {
  const items: Record<string, ChartItem> = {};
  let i = 0;
  while (i < types.length) {
    const annual = types[i]!.changeClass === 'annual';
    const run: string[] = [];
    while (i < types.length && (types[i]!.changeClass === 'annual') === annual) run.push(types[i++]!.id);
    Object.assign(items, annual ? await ensureAnnualCurrent(deps, kundliId, run, opts) : await ensureChartData(deps, kundliId, run, opts));
  }
  return items;
}

export interface BudgetedFetch {
  items: Record<string, ChartItem>;
  /** Types not started because the deadline passed (empty when the list finished) */
  remaining: ChartDataType[];
}

/**
 * fetchRegistrationItems with a deadline (docs/reading-engine/31 §4): the list goes in small chunks (`chunk` types, at
 * least the concurrency) and no new chunk starts once `now() >= deadline`. A chunk already started always finishes, so
 * the caller's margin must cover one chunk of Radha calls. Items already ready are read, not fetched, so a later run
 * given `remaining` (or the whole list again) resumes from the first missing item.
 */
export async function fetchRegistrationItemsUntil(
  deps: EnsureDeps,
  kundliId: string,
  types: readonly ChartDataType[],
  deadline: number,
  opts: EnsureOptions & { chunk?: number } = {}
): Promise<BudgetedFetch> {
  const now = opts.now ?? Date.now;
  const chunk = Math.max(1, Math.floor(opts.chunk ?? opts.concurrency ?? 1));
  const items: Record<string, ChartItem> = {};
  for (let i = 0; i < types.length; i += chunk) {
    if (now() >= deadline) return { items, remaining: types.slice(i) };
    Object.assign(items, await fetchRegistrationItems(deps, kundliId, types.slice(i, i + chunk), opts));
  }
  return { items, remaining: [] };
}

export interface RegistrationFetch extends RegistrationPlan {
  items: Record<string, ChartItem>;
  /** True when every served first-tier type is `ready` */
  firstTierReady: boolean;
}

/**
 * Fetch (or read) the whole registration set for a kundli: the gate, then the rest. `opts.concurrency` bounds Radha
 * calls in flight (queue: 1). The queue itself runs the two parts separately so it can open chat between them.
 */
export async function fetchRegistrationSet(deps: EnsureDeps, kundliId: string, opts: EnsureOptions = {}): Promise<RegistrationFetch> {
  const plan = await loadRegistrationPlan(deps, opts.now?.() ?? Date.now());
  const items = { ...(await fetchRegistrationItems(deps, kundliId, plan.gate, opts)) };
  Object.assign(items, await fetchRegistrationItems(deps, kundliId, plan.rest, opts));
  return { ...plan, items, firstTierReady: firstTierReady(plan.firstTier, items) };
}

/**
 * Ensure all natal and multi-year annual data required for the 18-Year Comprehensive Past Life Reading
 * (`PAST_READING_NATAL_TYPES` + `PAST_READING_ANNUAL_TYPES` across `[endYear - years, endYear]`) are fetched from
 * Radha beforehand and stored in `kundli_data`.
 */
export async function ensurePastReadingData(
  deps: EnsureDeps,
  kundliId: string,
  opts: EnsureOptions & { endYear?: number; years?: number } = {}
): Promise<Record<string, ChartItem>> {
  const endYear = opts.endYear ?? new Date().getUTCFullYear();
  const years = opts.years ?? 18;
  const startYear = endYear - years;
  const keys: string[] = [...PAST_READING_NATAL_TYPES];
  for (let yr = startYear; yr <= endYear; yr++) {
    for (const annualId of PAST_READING_ANNUAL_TYPES) {
      keys.push(`${annualId}@${yr}`);
    }
  }
  return ensureChartData(deps, kundliId, keys, opts);
}
