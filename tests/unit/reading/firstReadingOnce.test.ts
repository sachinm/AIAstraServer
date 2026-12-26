import { afterEach, describe, expect, it, vi } from 'vitest';
import { dropCachedAreaBuilds } from '../../../src/reading/digest/build.js';
import { queueSelfReadingBuild, type QueueDeps } from '../../../src/reading/self/buildEvent.js';

/** The first You reading is bought once: a digest finishing mid-build must not start another, and it waits for cards. */
type Row = { kundli_id: string; area: string; status: string; as_of: Date; result: unknown; error: string | null };

function fake(o: { cards?: string[] } = {}) {
  const rows: Row[] = [];
  const match = (r: Row, w: Record<string, unknown>): boolean =>
    Object.entries(w).every(([k, v]) => {
      const x = (r as unknown as Record<string, unknown>)[k];
      if (v && typeof v === 'object' && 'not' in v) return x !== (v as { not: unknown }).not;
      if (v && typeof v === 'object' && 'in' in v) return (v as { in: unknown[] }).in.includes(x);
      return x === v;
    });
  const key = (w: { kundli_id_area_as_of: { kundli_id: string; area: string } }) => (r: Row) =>
    r.kundli_id === w.kundli_id_area_as_of.kundli_id && r.area === w.kundli_id_area_as_of.area;
  const prisma = {
    areaBuild: {
      findFirst: vi.fn(async (q: { where: Record<string, unknown> }) => rows.find((r) => match(r, q.where)) ?? null),
      findUnique: vi.fn(async (q: { where: { kundli_id_area_as_of: { kundli_id: string; area: string } } }) => rows.find(key(q.where)) ?? null),
      upsert: vi.fn(async (q: { where: { kundli_id_area_as_of: { kundli_id: string; area: string } }; create: Row; update: Partial<Row> }) => {
        const r = rows.find(key(q.where));
        if (r) Object.assign(r, q.update);
        else rows.push({ ...q.create });
      }),
      deleteMany: vi.fn(async (q: { where: Record<string, unknown> }) => {
        for (let i = rows.length - 1; i >= 0; i -= 1) if (match(rows[i]!, q.where)) rows.splice(i, 1);
      }),
    },
    boardLayout: {
      findUnique: vi.fn(async () => (o.cards ? { cards: o.cards, options: {}, board_options: {}, sections: {}, template: null, updated_at: new Date(), created_at: new Date() } : null)),
    },
  };
  const invoke = vi.fn(async () => {});
  return { rows, invoke, deps: { prisma, invoke, readingGate: async () => ({ locked: false }) } as unknown as QueueDeps };
}

describe('the first You reading is bought once', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('a digest that finishes while the build runs does not start a second build', async () => {
    const { deps, invoke, rows } = fake();
    expect(await queueSelfReadingBuild(deps, 'u', 'k', 'self')).toBe('invoked');
    await dropCachedAreaBuilds(deps.prisma, 'k');
    expect(await queueSelfReadingBuild(deps, 'u', 'k', 'self')).toBe('already_building');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(1);
  });

  it('finished results are still dropped, the card state is kept', async () => {
    const { deps, rows } = fake();
    const as_of = new Date();
    rows.push({ kundli_id: 'k', area: 'career', status: 'ready', as_of, result: {}, error: null }, { kundli_id: 'k', area: 'self.cards', status: 'ready', as_of, result: {}, error: null });
    await dropCachedAreaBuilds(deps.prisma, 'k');
    expect(rows.map((r) => r.area)).toEqual(['self.cards']);
  });

  it('waits for five chosen cards', async () => {
    vi.stubEnv('SELF_V3_BUILD', '1');
    vi.stubEnv('READING_CLOCK_LAYER', '1');
    for (const cards of [undefined, ['diagnosis', 'drive', 'yogas']]) {
      const { deps, invoke } = fake(cards ? { cards } : {});
      expect(await queueSelfReadingBuild(deps, 'u', 'k', 'self')).toBe('skipped');
      expect(invoke).not.toHaveBeenCalled();
    }
    const { deps } = fake({ cards: ['diagnosis', 'drive', 'yogas', 'mind', 'chapter'] });
    expect(await queueSelfReadingBuild(deps, 'u', 'k', 'self')).toBe('invoked');
  });
});
