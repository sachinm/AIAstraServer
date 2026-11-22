/**
 * The preparation queue's dry run (docs/techniques/11 rev 4 §8 step 9, phase 2): every job of one chart, in queue order,
 * run through its processor against the stored rows, with each unit it needs or makes, where it was found, and the size
 * of what it holds or would be given. Makes NO model call and NO engine call, and writes NOTHING:
 *   - every write on every model is swallowed (counted), `$executeRaw` too, and a raw UPDATE/INSERT/DELETE is refused;
 *   - prepared answers made during the run live in memory only, so later jobs see the chart job's units as a real run
 *     would;
 *   - the clock's pressure inventory is read as stored, never pulled (SELF_V2_PRESSURE_PULL=0).
 *
 *   DOTENV_CONFIG_PATH=<server .env> npx tsx scripts/prep-replay.ts --dry <kundliIdPrefix>
 *
 * Prints one JSON object (jobs, units, sizes, swallowed writes). No value from the chart is printed: unit names, states,
 * dates and sizes only.
 */
import 'dotenv/config';

process.env.SELF_V2_PRESSURE_PULL = '0';

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const PREFIX = argv.filter((a) => a !== '--dry')[0] ?? '';
if (!DRY || !/^[0-9a-f-]{4,36}$/i.test(PREFIX)) {
  console.error('usage: npx tsx scripts/prep-replay.ts --dry <kundliIdPrefix>   (only the dry run exists)');
  process.exit(2);
}

const { PrismaClient } = await import('@prisma/client');
const { PREP_JOBS } = await import('../src/reading/prep/order.js');
const { PROCESSORS } = await import('../src/reading/prep/processors/index.js');
const { RequirementLog } = await import('../src/reading/prep/requirements.js');
const { createLimiter } = await import('../src/reading/llm/limiter.js');

const WRITES = new Set(['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'updateManyAndReturn', 'upsert', 'delete', 'deleteMany']);
const swallowed: string[] = [];

type Row = Record<string, unknown> & { kundli_id: string; unit: string; scope: string; scope_key: string; valid_from: Date; valid_to: Date; input_hash: string; created_at: Date };
const mem: Row[] = [];
const sameDay = (a: unknown, b: unknown) => a instanceof Date && b instanceof Date && a.getTime() === b.getTime();

const raw = new PrismaClient();

/** The prepared store for the run: what this run made (memory) first, then what is stored (read only). */
function memoryStore(real: unknown) {
  const r = real as { findUnique?: (q: unknown) => Promise<Row | null>; findFirst?: (q: unknown) => Promise<Row | null> } | undefined;
  return {
    async findUnique(q: { where: { reading_prepared_key: Record<string, unknown> } }) {
      const k = q.where.reading_prepared_key;
      const hit = mem.find((x) => x.kundli_id === k.kundli_id && x.unit === k.unit && x.scope === k.scope && x.scope_key === k.scope_key && sameDay(x.valid_from, k.valid_from) && sameDay(x.valid_to, k.valid_to) && x.input_hash === k.input_hash);
      return hit ?? (await r?.findUnique?.(q).catch(() => null)) ?? null;
    },
    async findFirst(q: { where: { kundli_id: string; unit: string; scope_key: string; valid_from: { lte: Date }; valid_to: { gte: Date } } }) {
      const w = q.where;
      const hits = mem.filter((x) => x.kundli_id === w.kundli_id && x.unit === w.unit && x.scope_key === w.scope_key && x.valid_from <= w.valid_from.lte && x.valid_to >= w.valid_to.gte);
      return hits[hits.length - 1] ?? (await r?.findFirst?.(q).catch(() => null)) ?? null;
    },
    async upsert(q: { create: Record<string, unknown> }) {
      swallowed.push('readingPrepared.upsert (kept in memory)');
      const row = { ...q.create, id: `dry-${mem.length + 1}`, created_at: new Date() } as Row;
      mem.push(row);
      return row;
    },
    async deleteMany() {
      swallowed.push('readingPrepared.deleteMany');
      return { count: 0 };
    },
  };
}

function dry<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, prop) {
      const v = Reflect.get(target, prop);
      if (prop === 'readingPrepared') return memoryStore(v);
      if (prop === '$executeRaw' || prop === '$executeRawUnsafe') return async () => (swallowed.push(String(prop)), 0);
      if (prop === '$queryRaw' || prop === '$queryRawUnsafe') {
        return (strings: TemplateStringsArray | string, ...values: unknown[]) => {
          const sql = (typeof strings === 'string' ? strings : strings.join('?')).trim();
          if (/^(update|insert|delete|with)\b/i.test(sql)) {
            swallowed.push(`${String(prop)} (write refused)`);
            return Promise.resolve([]);
          }
          return (v as (...a: unknown[]) => unknown).call(target, strings, ...values);
        };
      }
      if (prop === '$transaction') return async () => (swallowed.push('$transaction'), []);
      if (typeof prop === 'string' && !prop.startsWith('$') && v && typeof v === 'object') {
        return new Proxy(v as object, {
          get(dt, op) {
            const f = Reflect.get(dt, op);
            if (typeof op === 'string' && WRITES.has(op)) return async () => (swallowed.push(`${prop}.${op}`), { count: 0 });
            return typeof f === 'function' ? f.bind(dt) : f;
          },
        });
      }
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}

const prisma = dry(raw);
const asOf = new Date().toISOString().slice(0, 10);
try {
  const found = await raw.kundli.findMany({ where: { id: { startsWith: PREFIX } }, select: { id: true, user_id: true }, take: 2 });
  if (found.length !== 1) throw new Error(found.length ? `prefix ${PREFIX} matches more than one chart` : `no chart id starts with ${PREFIX}`);
  const { id: kundliId, user_id: userId } = found[0]!;
  const jobs: unknown[] = [];
  for (const spec of PREP_JOBS) {
    const log = new RequirementLog();
    const t0 = performance.now();
    let error: string | null = null;
    try {
      await PROCESSORS[spec.kind]({
        prisma,
        kundliId,
        userId,
        asOf,
        job: { id: `dry-${spec.seq}`, dashboard: spec.dashboard, seq: spec.seq },
        spec,
        log,
        limiter: createLimiter(1),
        deps: {},
      });
    } catch (e) {
      error = (e as Error).message.split('\n')[0]!.slice(0, 200);
    }
    const units = log.list().map((r) => ({ unit: r.unit, scope: r.scope, scopeKey: r.scopeKey, state: r.state, validFrom: r.validFrom ?? null, validTo: r.validTo ?? null, chars: r.chars ?? null, estTokens: r.estTokens ?? null, note: r.note ?? null }));
    jobs.push({ seq: spec.seq, dashboard: spec.dashboard, kind: spec.kind, after: spec.after, lenses: spec.lenses, ms: Math.round(performance.now() - t0), error, counts: log.counts(), units });
  }
  console.log(JSON.stringify({ kundli: `${kundliId.slice(0, 8)}…`, asOf, modelCalls: 0, engineCalls: 0, jobs, swallowedWrites: swallowed.length, swallowed: [...new Set(swallowed)] }, null, 2));
} catch (e) {
  console.error(`prep-replay: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await raw.$disconnect();
}
