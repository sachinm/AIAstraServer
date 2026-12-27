import { describe, expect, it } from 'vitest';
import { CONTACT_PLANETS, transitContactsParams, type TransitContactsPayload } from '../../../../src/reading/chartData/transitContacts.js';
import { overlayParamsKey, type EphemerisRepo, type OverlayKey } from '../../../../src/reading/transits/ephemerisCache.js';
import { multiYearChunks, pullKundliContacts } from '../../../../src/reading/transits/skyJobs.js';

function memEphemerisRepo(): EphemerisRepo & { overlays: Map<string, { payload: unknown; calcVersion: string | null }> } {
  const overlays = new Map<string, { payload: unknown; calcVersion: string | null }>();
  const ok = (k: OverlayKey) => `${k.kundliId}|${k.kind}|${k.paramsKey}`;
  return {
    overlays,
    async getSnapshot() { return null; },
    async putSnapshot() {},
    async getRange() { return null; },
    async putRange() {},
    async getOverlay(k) {
      const hit = overlays.get(ok(k));
      return hit ? { payload: hit.payload, calcVersion: hit.calcVersion, sourceHash: 'h', fetchedAt: new Date() } : null;
    },
    async putOverlay(k, row) {
      if (!row.overwrite && overlays.has(ok(k))) return;
      overlays.set(ok(k), { payload: row.payload, calcVersion: row.calcVersion });
    },
  };
}

describe('transitContacts adapter & pullKundliContacts', () => {
  it('supports all 9 planets and specialPoints in transitContactsParams', () => {
    expect(CONTACT_PLANETS).toHaveLength(9);
    const params = transitContactsParams({
      from: '2028-01-01',
      to: '2031-12-31',
      orb: 2,
      planets: ['Ju', 'Sa', 'Ra', 'Ke'],
      specialPoints: ['GL', 'SL'],
    });
    expect(params).toEqual({
      from: '2028-01-01',
      to: '2031-12-31',
      orb: 2,
      planets: ['Ju', 'Sa', 'Ra', 'Ke'],
      special_points: ['GL', 'SL'],
    });
  });

  it('preserves backward-compatible overlayParamsKey and appends sp= only when specialPoints is set', () => {
    expect(overlayParamsKey({ from: '2026-01-01', to: '2027-12-31', planets: ['Sa', 'Ju'], orb: 2 })).toBe('2026-01-01|2027-12-31|Ju,Sa|2');
    expect(overlayParamsKey({ from: '2026-01-01', to: '2027-12-31', planets: ['Sa', 'Ju'], orb: 2, specialPoints: ['SL', 'GL'] })).toBe('2026-01-01|2027-12-31|Ju,Sa|2|sp=GL,SL');
  });

  it('chunks 2028..2031 into two 2-year contacts overlays and refreshes on forceRefresh', async () => {
    expect(multiYearChunks('2028-01-01', '2031-12-31', 2)).toEqual([
      { from: '2028-01-01', to: '2029-12-31' },
      { from: '2030-01-01', to: '2031-12-31' },
    ]);
    const repo = memEphemerisRepo();
    let calls = 0;
    const fetchContacts = async (_id: string, opts: { from: string; to: string }): Promise<TransitContactsPayload> => {
      calls++;
      return { from: opts.from, to: opts.to, orb: 2, planets: ['Ju', 'Sa', 'Ra', 'Ke'], special_points: ['GL', 'SL'], contacts: [] };
    };
    const r1 = await pullKundliContacts('k1', { from: '2028-01-01', to: '2031-12-31', specialPoints: ['GL', 'SL'] }, { repo, fetchContacts });
    expect(r1.engineCalls).toBe(2);
    expect(r1.chunks.every((c) => c.state === 'fetched')).toBe(true);

    const r2 = await pullKundliContacts('k1', { from: '2028-01-01', to: '2031-12-31', specialPoints: ['GL', 'SL'] }, { repo, fetchContacts });
    expect(r2.engineCalls).toBe(0);
    expect(r2.chunks.every((c) => c.state === 'cached')).toBe(true);

    const r3 = await pullKundliContacts('k1', { from: '2028-01-01', to: '2031-12-31', specialPoints: ['GL', 'SL'], forceRefresh: true }, { repo, fetchContacts });
    expect(r3.engineCalls).toBe(2);
    expect(calls).toBe(4);
  });
});
