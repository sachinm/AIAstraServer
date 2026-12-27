/**
 * The processors of phase 2 (docs/techniques/11 rev 4 §4.3, §4.5, §4.9): the chart job calls the v2 suppliers directly
 * and runs with SELF_V2_BUILD=0; nothing of the person is stored; requirements are recorded as found, run now or
 * missing (phase 3); a board slice holds engine rows only; no model call is made. Fakes only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLimiter } from '../../../../src/reading/llm/limiter.js';
import { jobSpec } from '../../../../src/reading/prep/order.js';
import { boardSliceOf } from '../../../../src/reading/prep/processors/board.js';
import { chartProcessor, frameDates, rolesDatedDates, withoutPerson } from '../../../../src/reading/prep/processors/chart.js';
import { lensProcessor } from '../../../../src/reading/prep/processors/lens.js';
import { luckyProcessor } from '../../../../src/reading/prep/processors/lucky.js';
import { selfProcessor } from '../../../../src/reading/prep/processors/self.js';
import type { ProcessorContext, ProcessorDeps } from '../../../../src/reading/prep/processors/types.js';
import { FAMILY_READERS, PHASE3_NOTE, RequirementLog, UNITS } from '../../../../src/reading/prep/requirements.js';
import type { RolesPackResult } from '../../../../src/reading/roles/pack.js';
import { ACTIVATION, ASOF, makeCtx, makeSubs, makeView } from '../self/v2agents/fixtures.js';
import { fakePrepPrisma } from './fakes.js';

// no model may be reached from a processor in this phase
vi.mock('../../../../src/reading/llm/gemini.js', async (orig) => ({
  ...(await orig<object>()),
  callGemini: () => {
    throw new Error('model call in phase 2');
  },
}));

const clock = { now: new Date('2026-11-09T12:00:00Z') };

const ROLES: RolesPackResult = {
  pack: {
    v: 'roles.v1',
    natal: { planets: {}, friendships: null, beneficsAndMalefics: null, yogas: [], taras: null, argala: {}, points: {}, upapada: null, badhaka: null, charaKarakas: [], optional: {} },
    dated: {
      systems: [
        {
          system: 'vimsottari',
          label: 'Vimshottari',
          verdict: 'always',
          levels: 'all',
          running: {
            period: { system: 'vimsottari', level: 1, lord: 'Ra', sign: null, from: '2018-03-01', to: '2036-03-01', houses: [10] },
            subPeriods: [],
            runningSub: { system: 'vimsottari', level: 2, lord: 'Ve', sign: null, from: '2025-11-16', to: '2028-11-16', houses: [6] },
          },
          next: null,
        },
      ],
      applicability: [],
    },
    missing: ['upapada_2nd'],
  },
  hash: 'h',
  natalHash: 'natal-h',
  datedHash: 'dated-h',
  asOf: ASOF,
} as unknown as RolesPackResult;

const deps: ProcessorDeps = {
  subTechniques: makeSubs().runSelfSubTechniques,
  loadDigest: async () => makeView(),
  activationFor: async () => ACTIVATION,
  rolesPack: async () => ROLES,
};

function ctxFor(prisma: unknown, dashboard: string, over: Partial<ProcessorDeps> = {}): ProcessorContext {
  const spec = jobSpec(dashboard)!;
  return { prisma: prisma as never, kundliId: 'k-v2', userId: 'u-v2', asOf: ASOF, job: { id: `job-${spec.seq}`, dashboard, seq: spec.seq }, spec, log: new RequirementLog(), limiter: createLimiter(12), deps: { ...deps, ...over } };
}

let saved: string | undefined;
beforeEach(() => {
  saved = process.env.SELF_V2_BUILD;
  process.env.SELF_V2_BUILD = '0';
});
afterEach(() => {
  if (saved === undefined) delete process.env.SELF_V2_BUILD;
  else process.env.SELF_V2_BUILD = saved;
});

describe('the chart job (job 0)', () => {
  it('runs with SELF_V2_BUILD=0 and stores every supplier output §4.9 names, with no model call', async () => {
    const p = fakePrepPrisma(clock);
    const c = ctxFor(p, 'chart');
    expect(await chartProcessor(c)).toEqual({ calls: 0, costUsd: 0 });
    const stored = p._prepared.map((r: { unit: string; scope_key: string }) => `${r.unit}|${r.scope_key}`).sort();
    expect(stored).toEqual(
      [`${UNITS.boardSlice}|self`, `${UNITS.datedFrame}|`, `${UNITS.natalCore}|`, `${UNITS.rolesDated}|`, `${UNITS.rolesNatal}|`, `${UNITS.subTechniques}|`].sort(),
    );
  });

  it('records what it made, and the phase 3 model units as missing with their input sizes', async () => {
    const p = fakePrepPrisma(clock);
    const c = ctxFor(p, 'chart');
    await chartProcessor(c);
    const reqs = c.log.list();
    expect(reqs.filter((r) => r.state === 'run_now')).toHaveLength(6);
    const missing = reqs.filter((r) => r.state === 'missing');
    expect(missing.map((r) => r.unit)).toEqual([...FAMILY_READERS.map((n) => UNITS.family(n)), UNITS.periodCell, UNITS.weave, UNITS.roles]);
    expect(missing.every((r) => r.note === PHASE3_NOTE)).toBe(true);
    expect(missing.find((r) => r.unit === UNITS.family('rasi'))!.chars).toBeGreaterThan(0);
    // a rerun finds every unit it made (resume at the first missing unit)
    const again = ctxFor(p, 'chart');
    await chartProcessor(again);
    expect(again.log.counts()).toEqual({ found: 6, run_now: 0, missing: 10 });
  });

  it('stores nothing of the person: no profile, no confirm, no profile hash', async () => {
    const p = fakePrepPrisma(clock);
    await chartProcessor(ctxFor(p, 'chart'));
    const all = JSON.stringify(p._prepared.map((r: { answer: unknown }) => r.answer));
    expect(all).not.toContain('profile-hash-1');
    expect(all).not.toContain('lastConfirms');
    expect(all).not.toContain('stuck.work_load"'); // the confirm's claim id, as an answer
    expect(withoutPerson(makeCtx()).sub.profile).toBeUndefined();
  });

  it('dated units carry the dates of the running period, natal ones the natal span', async () => {
    expect(frameDates(makeCtx())).toEqual({ from: '2025-11-16', to: '2028-11-16' });
    expect(rolesDatedDates(ROLES.pack.dated.systems, ASOF)).toEqual({ from: '2025-11-16', to: '2028-11-16' });
    const p = fakePrepPrisma(clock);
    await chartProcessor(ctxFor(p, 'chart'));
    const core = p._prepared.find((r: { unit: string }) => r.unit === UNITS.natalCore);
    expect(core.valid_from.toISOString().slice(0, 10)).toBe('1900-01-01');
  });

  it('waits (fails the attempt) while the digest is not ready', async () => {
    const p = fakePrepPrisma(clock);
    await expect(chartProcessor(ctxFor(p, 'chart', { subTechniques: makeSubs({ preparing: true }).runSelfSubTechniques }))).rejects.toThrow(/not ready/);
  });
});

describe('the board, lens, You and Lucky jobs', () => {
  it('a board slice holds the digest rows of its houses and charts, and no field the Node house layers compute', () => {
    const slice = boardSliceOf(makeView(), 'love', { houses: [7, 5], vargas: ['D1', 'D9'] });
    expect(slice.charts.map((c) => c.varga)).toEqual(['D1', 'D9']);
    expect(slice.charts[0]!.houses.map((h) => h.house)).toEqual([7, 5]);
    expect(slice.charts[0]!.planets.every((x) => x.house === 7 || x.house === 5)).toBe(true);
    const keys = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) (keys.add(k), walk(x));
    };
    walk(slice);
    for (const banned of ['grade', 'score', 'scores', 'confidence', 'verdict', 'votes', 'layers', 'strong', 'weak', 'assessment', 'split']) expect(keys.has(banned)).toBe(false);
  });

  it('a lens job records the chart units found, runs its board slice now, and its thread missing (phase 3)', async () => {
    const p = fakePrepPrisma(clock);
    await chartProcessor(ctxFor(p, 'chart'));
    const c = ctxFor(p, 'dating');
    await lensProcessor(c);
    expect(c.log.list().map((r) => [r.unit, r.scopeKey, r.state])).toEqual([
      [UNITS.natalCore, '', 'found'],
      [UNITS.datedFrame, '', 'found'],
      [UNITS.boardSlice, 'love', 'run_now'],
      [UNITS.lensThread, 'love.dating', 'missing'],
    ]);
    // the Love board's own job then finds the slice the lens job stored
    const love = ctxFor(p, 'love');
    const { boardProcessor } = await import('../../../../src/reading/prep/processors/board.js');
    await boardProcessor(love);
    expect(love.log.list()[0]).toMatchObject({ unit: UNITS.boardSlice, scopeKey: 'love', state: 'found' });
  });

  it('the You job finds the 12 briefs the chart job stored and declares its five threads', async () => {
    const p = fakePrepPrisma(clock);
    await chartProcessor(ctxFor(p, 'chart'));
    const c = ctxFor(p, 'self');
    await selfProcessor(c);
    expect(c.log.counts()).toEqual({ found: 3, run_now: 0, missing: 5 });
  });

  it('a lens job before the chart job names the chart units missing, and still completes', async () => {
    const p = fakePrepPrisma(clock);
    const c = ctxFor(p, 'business');
    await lensProcessor(c);
    expect(c.log.list().filter((r) => r.state === 'missing').map((r) => r.unit)).toEqual([UNITS.natalCore, UNITS.datedFrame, UNITS.lensThread]);
  });

  it('the Lucky slice stores the D1 planet cards as stored and the running periods, dated by them', async () => {
    const p = fakePrepPrisma(clock);
    const c = ctxFor(p, 'lucky');
    await luckyProcessor(c);
    const row = p._prepared[0];
    expect(row).toMatchObject({ unit: UNITS.boardSlice, scope: 'board', scope_key: 'lucky' });
    expect(row.answer.planets.length).toBeGreaterThan(0);
    expect(row.answer.running.map((r: { level: number }) => r.level)).toEqual([1, 2, 3]);
    expect(row.valid_from.toISOString().slice(0, 10)).toBe('2026-09-01');
  });
});
