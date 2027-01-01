import type { PrismaClient } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUILTIN_CHART_TYPES,
  CHART_TYPE_BY_ID,
  mergeChartTypes,
  type ChartDataType,
  type ChartTypeRow,
} from '../../../src/reading/chartData/catalog.js';
import { registrationPlan } from '../../../src/reading/chartData/registration.js';
import {
  clearChartDataCaches,
  ensureChartData,
  parseKey,
  radhaRequestFields,
  resolveItemAyanamsa,
  type ChartDataRepo,
  type FetchResult,
  type KundliRequest,
  type RowKey,
  type StoredRow,
} from '../../../src/reading/chartData/store.js';
import { loadPipelineInput } from '../../../src/reading/pipeline/status.js';
import { getChartStatus } from '../../../src/services/chartStatusService.js';
import { findIncompleteKundlis, sweepWantList } from '../../../src/services/kundliSyncWorker.js';

const D2_VARIANT_IDS = [
  'varga.d2.kashinath',
  'varga.d2.kp',
  'varga.d2.parashara_kp',
  'varga.d2.kashinath_kp',
] as const;

function asCatalogRow(id: string, over: Partial<ChartTypeRow> = {}): ChartTypeRow {
  const t = CHART_TYPE_BY_ID.get(id)!;
  return {
    id,
    family: t.family,
    radha_type: t.radhaType,
    change_class: t.changeClass,
    tier: t.tier,
    variant_kind: t.variantKind,
    served: t.served,
    calc_version: t.calcVersion,
    legacy_column: t.legacyColumn ?? null,
    sort_order: t.sortOrder,
    label: t.label,
    enabled: true,
    ...over,
  };
}

/** Ayanamsa-aware in-memory ChartDataRepo for mixed LAHIRI + KP tests. */
function mixedAyanamsaRepo(opts: {
  catalogRows?: ChartTypeRow[];
  legacy?: Record<string, unknown>;
} = {}) {
  const rows = new Map<string, StoredRow>();
  const keyOf = (key: RowKey, ayanamsa: string) => `${key.dataType}|${key.variant}|${ayanamsa}`;
  const readCalls: Array<{ keys: RowKey[]; ayanamsa: string; statusOnly: boolean }> = [];
  const claimCalls: Array<{ key: RowKey; ayanamsa: string }> = [];
  const completeCalls: Array<{ key: RowKey; ayanamsa: string; status: string }> = [];

  const repo: ChartDataRepo & {
    rows: typeof rows;
    readCalls: typeof readCalls;
    claimCalls: typeof claimCalls;
    completeCalls: typeof completeCalls;
  } = {
    rows,
    readCalls,
    claimCalls,
    completeCalls,
    async loadTypes() {
      return opts.catalogRows ?? D2_VARIANT_IDS.map((id) => asCatalogRow(id, { served: true, calc_version: '5' }));
    },
    async readRows(_kundliId, keys, ayanamsa) {
      readCalls.push({ keys, ayanamsa, statusOnly: false });
      return keys.map((k) => rows.get(keyOf(k, ayanamsa))).filter((r): r is StoredRow => Boolean(r));
    },
    async readRowStatus(_kundliId, keys, ayanamsa) {
      readCalls.push({ keys, ayanamsa, statusOnly: true });
      return keys
        .map((k) => rows.get(keyOf(k, ayanamsa)))
        .filter((r): r is StoredRow => Boolean(r))
        .map((r) => ({ ...r, params: {}, payload: null }));
    },
    async readLegacy(_kundliId, columns) {
      return Object.fromEntries(columns.map((c) => [c, opts.legacy?.[c] ?? null]));
    },
    async claim(_kundliId, key, params, ayanamsa, leaseMs) {
      claimCalls.push({ key, ayanamsa });
      const k = keyOf(key, ayanamsa);
      const r = rows.get(k);
      if (r && r.status === 'fetching' && r.fetchStartedAt && Date.now() - r.fetchStartedAt.getTime() <= leaseMs) return false;
      rows.set(k, {
        ...(r ?? { payload: null, calcVersion: null, error: null, fetchedAt: null, validTo: null }),
        ...key,
        ayanamsa,
        params,
        status: 'fetching',
        fetchStartedAt: new Date(),
      } as StoredRow);
      return true;
    },
    async complete(_kundliId, key, ayanamsa, result: FetchResult) {
      completeCalls.push({ key, ayanamsa, status: result.status });
      const k = keyOf(key, ayanamsa);
      const prev = rows.get(k);
      rows.set(k, {
        ...key,
        ayanamsa,
        params: result.params ?? prev?.params ?? {},
        calcVersion: result.calcVersion,
        payload: result.status === 'ready' ? result.payload : (prev?.payload ?? null),
        status: result.status,
        error: result.error ?? null,
        fetchStartedAt: prev?.fetchStartedAt ?? null,
        fetchedAt: new Date(),
        validTo: result.validTo ?? null,
      });
    },
    async kundliRequest(): Promise<KundliRequest> {
      return {
        params: { dob: '1980-10-14', tob: '16:55:00', place: 'Pune,IN' },
        coords: { lat: 18.52, lon: 73.86, tz: 5.5 },
      };
    },
  };

  return repo;
}

beforeEach(() => clearChartDataCaches());

describe('D2 Hora catalog variants', () => {
  it('registers the 4 varga.d2.* entries at registration tier with unique purposes, attributes, fixedParams, and sortOrder 130..133', () => {
    const entries = D2_VARIANT_IDS.map((id) => CHART_TYPE_BY_ID.get(id)!);
    expect(entries.every(Boolean)).toBe(true);
    expect(entries.map((e) => e.sortOrder)).toEqual([130, 131, 132, 133]);
    expect(entries.every((e) => e.tier === 'registration' && e.radhaType === 'd2' && e.changeClass === 'natal' && e.variantKind === 'natal')).toBe(true);
    expect(entries.every((e) => e.served === false && e.calcVersion === null && e.legacyColumn === undefined)).toBe(true);

    expect(entries[0]).toMatchObject({ id: 'varga.d2.kashinath', fixedParams: { chart_method: 5, ayanamsa: 'LAHIRI' } });
    expect(entries[1]).toMatchObject({ id: 'varga.d2.kp', fixedParams: { chart_method: 1, ayanamsa: 'KP' } });
    expect(entries[2]).toMatchObject({ id: 'varga.d2.parashara_kp', fixedParams: { chart_method: 2, ayanamsa: 'KP' } });
    expect(entries[3]).toMatchObject({ id: 'varga.d2.kashinath_kp', fixedParams: { chart_method: 5, ayanamsa: 'KP' } });

    const purposes = entries.map((e) => e.attributes?.purpose);
    expect(purposes.every((p) => typeof p === 'string' && p.length > 0)).toBe(true);
    expect(new Set(purposes).size).toBe(4);
    expect(new Set(entries.map((e) => JSON.stringify(e.attributes))).size).toBe(4);

    // mergeChartTypes preserves code-only fixedParams and attributes when DB marks them served
    const merged = mergeChartTypes(D2_VARIANT_IDS.map((id) => asCatalogRow(id, { served: true, calc_version: '5' })));
    for (const id of D2_VARIANT_IDS) {
      const m = merged.find((t) => t.id === id)!;
      expect(m.served).toBe(true);
      expect(m.calcVersion).toBe('5');
      expect(m.fixedParams).toEqual(CHART_TYPE_BY_ID.get(id)!.fixedParams);
      expect(m.attributes).toEqual(CHART_TYPE_BY_ID.get(id)!.attributes);
    }

    // Legacy varga.d2 stays untouched and registration gate stays anchored at dasha.narayana
    expect(CHART_TYPE_BY_ID.get('varga.d2')).toMatchObject({ radhaType: 'd2', tier: 'registration', served: true, calcVersion: 'legacy', legacyColumn: 'd2', sortOrder: 101 });
    const plan = registrationPlan(merged);
    expect(plan.gate.at(-1)!.id).toBe('dasha.narayana');
    for (const id of D2_VARIANT_IDS) expect(plan.gate.some((t) => t.id === id)).toBe(true);
    // Strictly ascending sortOrder within each tier of the gate and across varga.d2 -> variants -> dasha.narayana
    for (const tier of ['first', 'registration'] as const) {
      const orders = plan.gate.filter((t) => t.tier === tier).map((t) => t.sortOrder);
      for (let i = 1; i < orders.length; i++) expect(orders[i]!).toBeGreaterThan(orders[i - 1]!);
    }
    const d2AndNarayana = plan.gate
      .filter((t) => t.id === 'varga.d2' || D2_VARIANT_IDS.includes(t.id as (typeof D2_VARIANT_IDS)[number]) || t.id === 'dasha.narayana')
      .map((t) => [t.id, t.sortOrder]);
    expect(d2AndNarayana).toEqual([
      ['varga.d2', 101],
      ['varga.d2.kashinath', 130],
      ['varga.d2.kp', 131],
      ['varga.d2.parashara_kp', 132],
      ['varga.d2.kashinath_kp', 133],
      ['dasha.narayana', 222],
    ]);
  });
});

describe('resolveItemAyanamsa & radhaRequestFields', () => {
  it('resolves trimmed uppercased fixedParams.ayanamsa or falls back', () => {
    expect(resolveItemAyanamsa({ fixedParams: { ayanamsa: ' kp ' } })).toBe('KP');
    expect(resolveItemAyanamsa({ fixedParams: { ayanamsa: '' } }, ' lahiri ')).toBe('LAHIRI');
    expect(resolveItemAyanamsa({ fixedParams: { chart_method: 5 } }, 'kp')).toBe('KP');
    expect(resolveItemAyanamsa({ fixedParams: { chart_method: 5 } }, '  ')).toBe('LAHIRI');
    expect(resolveItemAyanamsa(CHART_TYPE_BY_ID.get('varga.d2.kashinath')!)).toBe('LAHIRI');
    expect(resolveItemAyanamsa(CHART_TYPE_BY_ID.get('varga.d2.kp')!)).toBe('KP');
  });

  it('lifts ayanamsa to top-level and omits it from params, including empty-inner cases', () => {
    for (const id of D2_VARIANT_IDS) {
      const type = CHART_TYPE_BY_ID.get(id)!;
      const parsed = parseKey(id, CHART_TYPE_BY_ID);
      expect(radhaRequestFields(type, parsed.params)).toEqual({
        ayanamsa: type.fixedParams!.ayanamsa,
        params: { chart_method: type.fixedParams!.chart_method },
      });
    }

    expect(radhaRequestFields(CHART_TYPE_BY_ID.get('argala.d9')!, { varga: 9 })).toEqual({ params: { varga: 9 } });
    expect(radhaRequestFields(CHART_TYPE_BY_ID.get('annual.varsha')!, { year: 2026 })).toEqual({ year: 2026 });

    const onlyAyanamsa: ChartDataType = {
      id: 'varga.d1.kp',
      family: 'varga',
      radhaType: 'd1',
      changeClass: 'natal',
      tier: 'on_demand',
      variantKind: 'natal',
      served: true,
      calcVersion: '1',
      fixedParams: { ayanamsa: ' kp ' },
      sortOrder: 999,
      label: 'D1 KP',
    };
    const fields = radhaRequestFields(onlyAyanamsa, { ayanamsa: ' kp ' });
    expect(fields).toEqual({ ayanamsa: 'KP' });
    expect(fields).not.toHaveProperty('params');

    const annualOnlyAyanamsa: ChartDataType = {
      ...onlyAyanamsa,
      id: 'annual.varsha.kp',
      changeClass: 'annual',
      variantKind: 'year',
    };
    const annualFields = radhaRequestFields(annualOnlyAyanamsa, { year: 2026, ayanamsa: 'KP' });
    expect(annualFields).toEqual({ year: 2026, ayanamsa: 'KP' });
    expect(annualFields).not.toHaveProperty('params');
  });
});

describe('ensureChartData per-item ayanamsa', () => {
  it('reads, claims, fetches, and completes mixed LAHIRI and KP items under their own ayanamsa', async () => {
    const repo = mixedAyanamsaRepo({
      catalogRows: [
        ...D2_VARIANT_IDS.map((id) => asCatalogRow(id, { served: true, calc_version: '5' })),
        asCatalogRow('varga.d2', { served: true, calc_version: 'legacy' }),
      ],
    });
    const fetcher = vi.fn(async (_req: KundliRequest, radhaType: string, extra: Record<string, unknown>) => ({
      radhaType,
      extra,
    }));

    const out = await ensureChartData({ repo, fetcher }, 'k1', [...D2_VARIANT_IDS]);

    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(fetcher.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['d2', { ayanamsa: 'LAHIRI', params: { chart_method: 5 } }],
      ['d2', { ayanamsa: 'KP', params: { chart_method: 1 } }],
      ['d2', { ayanamsa: 'KP', params: { chart_method: 2 } }],
      ['d2', { ayanamsa: 'KP', params: { chart_method: 5 } }],
    ]);

    expect(repo.readCalls).toEqual([
      { keys: [{ dataType: 'varga.d2.kashinath', variant: '' }], ayanamsa: 'LAHIRI', statusOnly: false },
      {
        keys: [
          { dataType: 'varga.d2.kp', variant: '' },
          { dataType: 'varga.d2.parashara_kp', variant: '' },
          { dataType: 'varga.d2.kashinath_kp', variant: '' },
        ],
        ayanamsa: 'KP',
        statusOnly: false,
      },
    ]);
    expect(repo.claimCalls).toEqual([
      { key: { dataType: 'varga.d2.kashinath', variant: '' }, ayanamsa: 'LAHIRI' },
      { key: { dataType: 'varga.d2.kp', variant: '' }, ayanamsa: 'KP' },
      { key: { dataType: 'varga.d2.parashara_kp', variant: '' }, ayanamsa: 'KP' },
      { key: { dataType: 'varga.d2.kashinath_kp', variant: '' }, ayanamsa: 'KP' },
    ]);
    expect(repo.completeCalls).toEqual([
      { key: { dataType: 'varga.d2.kashinath', variant: '' }, ayanamsa: 'LAHIRI', status: 'ready' },
      { key: { dataType: 'varga.d2.kp', variant: '' }, ayanamsa: 'KP', status: 'ready' },
      { key: { dataType: 'varga.d2.parashara_kp', variant: '' }, ayanamsa: 'KP', status: 'ready' },
      { key: { dataType: 'varga.d2.kashinath_kp', variant: '' }, ayanamsa: 'KP', status: 'ready' },
    ]);
    for (const id of D2_VARIANT_IDS) expect(out[id]?.status).toBe('ready');

    // Second call hits DB rows under their respective ayanamsa with zero fetcher calls
    const second = await ensureChartData({ repo, fetcher }, 'k1', [...D2_VARIANT_IDS], { noFetch: true, statusOnly: true });
    for (const id of D2_VARIANT_IDS) expect(second[id]).toMatchObject({ status: 'ready', source: 'db' });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('gates legacy fallback and write-through strictly on LAHIRI and forwards opts.ayanamsa when non-LAHIRI', async () => {
    const repo = mixedAyanamsaRepo({
      catalogRows: [asCatalogRow('varga.d2', { served: true, calc_version: 'legacy' })],
      legacy: { d2: { legacy_lahiri: true } },
    });
    const fetcher = vi.fn(async (_req: KundliRequest, radhaType: string, extra: Record<string, unknown>) => ({
      radhaType,
      extra,
    }));

    // Asking for varga.d2 with opts.ayanamsa = 'KP' must NOT read kundlis.d2 (Lahiri legacy) and MUST forward ayanamsa: 'KP'
    const kpOut = await ensureChartData({ repo, fetcher }, 'k1', ['varga.d2'], { ayanamsa: 'KP' });
    expect(kpOut['varga.d2']).toMatchObject({ status: 'ready', source: 'radha' });
    expect(fetcher).toHaveBeenCalledWith(expect.anything(), 'd2', { ayanamsa: 'KP' });
    expect(repo.rows.has('varga.d2||LAHIRI')).toBe(false);
    expect(repo.rows.get('varga.d2||KP')?.status).toBe('ready');

    // Asking for varga.d2 with default LAHIRI uses legacy fallback and writes through to LAHIRI only
    const lahiriOut = await ensureChartData({ repo, fetcher }, 'k1', ['varga.d2']);
    expect(lahiriOut['varga.d2']).toMatchObject({ status: 'ready', source: 'legacy', payload: { legacy_lahiri: true } });
    expect(repo.rows.get('varga.d2||LAHIRI')).toMatchObject({ status: 'ready', calcVersion: 'legacy', payload: { legacy_lahiri: true } });
  });

  it('normalizes lowercase opts.ayanamsa ("lahiri" -> "LAHIRI", "kp" -> "KP")', async () => {
    const repo = mixedAyanamsaRepo({
      catalogRows: [asCatalogRow('varga.d2', { served: true, calc_version: 'legacy' })],
      legacy: { d2: { legacy_lahiri: true } },
    });
    const fetcher = vi.fn(async (_req: KundliRequest, radhaType: string, extra: Record<string, unknown>) => ({
      radhaType,
      extra,
    }));

    const kpOut = await ensureChartData({ repo, fetcher }, 'k1', ['varga.d2'], { ayanamsa: ' kp ' });
    expect(kpOut['varga.d2']).toMatchObject({ status: 'ready', source: 'radha' });
    expect(fetcher).toHaveBeenCalledWith(expect.anything(), 'd2', { ayanamsa: 'KP' });
    expect(repo.rows.get('varga.d2||KP')?.status).toBe('ready');

    const lahiriOut = await ensureChartData({ repo, fetcher }, 'k1', ['varga.d2'], { ayanamsa: 'lahiri' });
    expect(lahiriOut['varga.d2']).toMatchObject({ status: 'ready', source: 'legacy', payload: { legacy_lahiri: true } });
    expect(repo.rows.get('varga.d2||LAHIRI')).toMatchObject({ status: 'ready', calcVersion: 'legacy', payload: { legacy_lahiri: true } });
  });

  it('polls waiting rows grouped by per-item ayanamsa when another caller holds mixed locks', async () => {
    const repo = mixedAyanamsaRepo();
    const now = Date.now();
    repo.rows.set('varga.d2.kashinath||LAHIRI', {
      dataType: 'varga.d2.kashinath',
      variant: '',
      ayanamsa: 'LAHIRI',
      params: {},
      calcVersion: '5',
      payload: null,
      status: 'fetching',
      error: null,
      fetchStartedAt: new Date(now),
      fetchedAt: null,
      validTo: null,
    });
    repo.rows.set('varga.d2.kp||KP', {
      dataType: 'varga.d2.kp',
      variant: '',
      ayanamsa: 'KP',
      params: {},
      calcVersion: '5',
      payload: null,
      status: 'fetching',
      error: null,
      fetchStartedAt: new Date(now),
      fetchedAt: null,
      validTo: null,
    });

    setTimeout(() => {
      void repo.complete('k1', { dataType: 'varga.d2.kashinath', variant: '' }, 'LAHIRI', { status: 'ready', payload: { m: 5 }, calcVersion: '5' });
      void repo.complete('k1', { dataType: 'varga.d2.kp', variant: '' }, 'KP', { status: 'ready', payload: { m: 1 }, calcVersion: '5' });
    }, 10);

    const fetcher = vi.fn();
    const out = await ensureChartData({ repo, fetcher }, 'k1', ['varga.d2.kashinath', 'varga.d2.kp'], { pollMs: 5 });
    expect(fetcher).not.toHaveBeenCalled();
    expect(out['varga.d2.kashinath']).toMatchObject({ status: 'ready', source: 'db', payload: { m: 5 } });
    expect(out['varga.d2.kp']).toMatchObject({ status: 'ready', source: 'db', payload: { m: 1 } });
    // Both initial read and waiting poll loop issued separate LAHIRI and KP readRows calls
    const lahiriReads = repo.readCalls.filter((c) => c.ayanamsa === 'LAHIRI');
    const kpReads = repo.readCalls.filter((c) => c.ayanamsa === 'KP');
    expect(lahiriReads.length).toBeGreaterThanOrEqual(2);
    expect(kpReads.length).toBeGreaterThanOrEqual(2);
    expect(lahiriReads.every((c) => c.keys.every((k) => k.dataType === 'varga.d2.kashinath'))).toBe(true);
    expect(kpReads.every((c) => c.keys.every((k) => k.dataType === 'varga.d2.kp'))).toBe(true);
  });

  it('handles all 5 mixed D2 keys (varga.d2 + 4 variants) in a single ensureChartData call', async () => {
    const repo = mixedAyanamsaRepo({
      catalogRows: [
        asCatalogRow('varga.d2', { served: true, calc_version: 'legacy' }),
        ...D2_VARIANT_IDS.map((id) => asCatalogRow(id, { served: true, calc_version: '5' })),
      ],
    });
    const fetcher = vi.fn(async (_req: KundliRequest, radhaType: string, extra: Record<string, unknown>) => ({
      radhaType,
      extra,
    }));

    const fiveKeys = ['varga.d2', ...D2_VARIANT_IDS];
    const out = await ensureChartData({ repo, fetcher }, 'k1', fiveKeys);

    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(fetcher.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['d2', {}],
      ['d2', { ayanamsa: 'LAHIRI', params: { chart_method: 5 } }],
      ['d2', { ayanamsa: 'KP', params: { chart_method: 1 } }],
      ['d2', { ayanamsa: 'KP', params: { chart_method: 2 } }],
      ['d2', { ayanamsa: 'KP', params: { chart_method: 5 } }],
    ]);
    expect(repo.readCalls).toEqual([
      {
        keys: [
          { dataType: 'varga.d2', variant: '' },
          { dataType: 'varga.d2.kashinath', variant: '' },
        ],
        ayanamsa: 'LAHIRI',
        statusOnly: false,
      },
      {
        keys: [
          { dataType: 'varga.d2.kp', variant: '' },
          { dataType: 'varga.d2.parashara_kp', variant: '' },
          { dataType: 'varga.d2.kashinath_kp', variant: '' },
        ],
        ayanamsa: 'KP',
        statusOnly: false,
      },
    ]);
    expect(repo.claimCalls).toEqual([
      { key: { dataType: 'varga.d2', variant: '' }, ayanamsa: 'LAHIRI' },
      { key: { dataType: 'varga.d2.kashinath', variant: '' }, ayanamsa: 'LAHIRI' },
      { key: { dataType: 'varga.d2.kp', variant: '' }, ayanamsa: 'KP' },
      { key: { dataType: 'varga.d2.parashara_kp', variant: '' }, ayanamsa: 'KP' },
      { key: { dataType: 'varga.d2.kashinath_kp', variant: '' }, ayanamsa: 'KP' },
    ]);
    expect(repo.completeCalls).toEqual([
      { key: { dataType: 'varga.d2', variant: '' }, ayanamsa: 'LAHIRI', status: 'ready' },
      { key: { dataType: 'varga.d2.kashinath', variant: '' }, ayanamsa: 'LAHIRI', status: 'ready' },
      { key: { dataType: 'varga.d2.kp', variant: '' }, ayanamsa: 'KP', status: 'ready' },
      { key: { dataType: 'varga.d2.parashara_kp', variant: '' }, ayanamsa: 'KP', status: 'ready' },
      { key: { dataType: 'varga.d2.kashinath_kp', variant: '' }, ayanamsa: 'KP', status: 'ready' },
    ]);
    for (const id of fiveKeys) expect(out[id]?.status).toBe('ready');
  });
});

describe('mixed-ayanamsa pipeline, chart status, and sweep', () => {
  it('loadPipelineInput queries across requested ayanamsas and matches each item against its expected ayanamsa', async () => {
    const requested = [CHART_TYPE_BY_ID.get('varga.d2.kashinath')!, CHART_TYPE_BY_ID.get('varga.d2.kp')!];
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([
        { data_type: 'varga.d2.kashinath', variant: '', ayanamsa: 'LAHIRI', status: 'ready', calc_version: '5', fetch_started_at: null, fetched_at: new Date(), valid_to: null },
        // Stray LAHIRI row for varga.d2.kp should be ignored when KP row is absent
        { data_type: 'varga.d2.kp', variant: '', ayanamsa: 'LAHIRI', status: 'ready', calc_version: '5', fetch_started_at: null, fetched_at: new Date(), valid_to: null },
      ])
      .mockResolvedValueOnce([]);
    const prisma = {
      kundli: {
        findUnique: vi.fn().mockResolvedValue({ user_id: 'u1', digest_status: 'pending', queue_started_at: null, last_sync_error: null }),
      },
      kundliData: {
        findMany,
        findFirst: vi.fn().mockResolvedValue(null),
      },
      auth: {
        findUnique: vi.fn().mockResolvedValue({ is_active: true }),
      },
    } as unknown as PrismaClient;

    const loaded = await loadPipelineInput(prisma, 'k1', new Date(), {
      plan: async () => ({ requested, gate: [requested[0]!] }),
    });
    expect(loaded).not.toBeNull();
    expect(findMany.mock.calls[0]![0].where.ayanamsa).toEqual({ in: ['LAHIRI', 'KP'] });
    expect(loaded!.input.rows.map((r) => r.dataType)).toEqual(['varga.d2.kashinath']);
  });

  it('loadPipelineInput pairs failed row errors by (data_type, variant, ayanamsa)', async () => {
    const requested = [CHART_TYPE_BY_ID.get('varga.d2.kashinath')!, CHART_TYPE_BY_ID.get('varga.d2.kp')!];
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([
        { data_type: 'varga.d2.kashinath', variant: '', ayanamsa: 'LAHIRI', status: 'ready', calc_version: '5', fetch_started_at: null, fetched_at: new Date(), valid_to: null },
        { data_type: 'varga.d2.kp', variant: '', ayanamsa: 'KP', status: 'failed', calc_version: '5', fetch_started_at: null, fetched_at: new Date(), valid_to: null },
      ])
      .mockResolvedValueOnce([
        { data_type: 'varga.d2.kp', variant: '', ayanamsa: 'LAHIRI', error: '[failures=1 engine=5 digest=d1] stale lahiri error' },
        { data_type: 'varga.d2.kp', variant: '', ayanamsa: 'KP', error: '[failures=2 engine=5 digest=d1] kp failure' },
      ]);
    const prisma = {
      kundli: {
        findUnique: vi.fn().mockResolvedValue({ user_id: 'u1', digest_status: 'pending', queue_started_at: null, last_sync_error: null }),
      },
      kundliData: {
        findMany,
        findFirst: vi.fn().mockResolvedValue(null),
      },
      auth: {
        findUnique: vi.fn().mockResolvedValue({ is_active: true }),
      },
    } as unknown as PrismaClient;

    const loaded = await loadPipelineInput(prisma, 'k1', new Date(), {
      plan: async () => ({ requested, gate: [requested[0]!] }),
    });
    expect(loaded).not.toBeNull();
    const kpRow = loaded!.input.rows.find((r) => r.dataType === 'varga.d2.kp');
    expect(kpRow?.error).toBe('[failures=2 engine=5 digest=d1] kp failure');
  });

  it('getChartStatus counts settled rows per item ayanamsa', async () => {
    const catalogRows = BUILTIN_CHART_TYPES.map((t) =>
      D2_VARIANT_IDS.includes(t.id as (typeof D2_VARIANT_IDS)[number]) ? asCatalogRow(t.id, { served: true, calc_version: '5' }) : asCatalogRow(t.id)
    );
    const types = mergeChartTypes(catalogRows);
    const plan = registrationPlan(types);
    const findMany = vi.fn().mockResolvedValue([
      { data_type: 'varga.d2.kashinath', variant: '', ayanamsa: 'LAHIRI', status: 'ready' },
      { data_type: 'varga.d2.kp', variant: '', ayanamsa: 'KP', status: 'ready' },
      // Wrong ayanamsa for parashara_kp must not count as settled
      { data_type: 'varga.d2.parashara_kp', variant: '', ayanamsa: 'LAHIRI', status: 'ready' },
    ]);
    const prisma = {
      auth: { findUnique: vi.fn().mockResolvedValue({ profile_complete: true, kundli_added: false }) },
      kundli: { findFirst: vi.fn().mockResolvedValue({ id: 'k1', facts_status: 'pending', queue_started_at: null, last_sync_error: null }) },
      kundliData: { findMany },
    } as unknown as PrismaClient;
    const repo = {
      loadTypes: async () => catalogRows,
    } as unknown as ChartDataRepo;

    const status = await getChartStatus(prisma, 'u1', { repo });
    expect(findMany.mock.calls[0]![0].where.ayanamsa).toEqual({ in: ['LAHIRI', 'KP'] });
    expect(status.gate_total).toBe(plan.gate.length);
    expect(status.gate_done).toBe(2);
  });

  it('sweepWantList and findIncompleteKundlis include per-item ayanamsas and join d."ayanamsa" = w."ayanamsa"', async () => {
    const plan = registrationPlan(
      mergeChartTypes(D2_VARIANT_IDS.map((id) => asCatalogRow(id, { served: true, calc_version: '5' })))
    );
    const want = sweepWantList(plan);
    expect(want.ids).toHaveLength(want.ayanamsas.length);
    expect(want.ayanamsas[want.ids.indexOf('varga.d2.kashinath')]).toBe('LAHIRI');
    expect(want.ayanamsas[want.ids.indexOf('varga.d2.kp')]).toBe('KP');
    expect(want.ayanamsas[want.ids.indexOf('varga.d2.parashara_kp')]).toBe('KP');
    expect(want.ayanamsas[want.ids.indexOf('varga.d2.kashinath_kp')]).toBe('KP');

    const queryRaw = vi.fn(async () => [{ id: 'k1' }]);
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaClient;
    await findIncompleteKundlis(prisma, plan, 5, 15 * 60_000);
    const [strings, ...values] = queryRaw.mock.calls[0]! as unknown as [TemplateStringsArray, ...unknown[]];
    const sql = strings.join('?');
    expect(sql).toContain('AS w("data_type", "variant", "calc_version", "ayanamsa")');
    expect(sql).toContain('d."ayanamsa" = w."ayanamsa"');
    expect(values).toContainEqual(want.ayanamsas);
  });
});
