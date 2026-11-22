/**
 * An in-memory stand-in for the three M57 tables (docs/techniques/11 rev 4 phase 2): `reading_prep_jobs`,
 * `reading_prep_leases`, `reading_prepared`, with the Prisma calls the queue and the store make, and the two one-statement
 * claims emulated as the database runs them (one at a time, the row re-checked). No database, no model.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Clock {
  now: Date;
}

type R = Record<string, any>;

const cmp = (a: any, b: any): number => (a instanceof Date ? a.getTime() : a) - (b instanceof Date ? b.getTime() : b);

/** A Prisma `where` on plain columns: equality, null, { lt, lte, gt, gte, in, not }, OR. */
export function matches(row: R, where: R | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return (v as R[]).some((w) => matches(row, w));
    if (k === 'AND') return (v as R[]).every((w) => matches(row, w));
    const x = row[k];
    if (v === null) return x === null || x === undefined;
    if (v instanceof Date) return x instanceof Date && x.getTime() === v.getTime();
    if (typeof v === 'object') {
      if ('in' in v && !(v.in as unknown[]).includes(x)) return false;
      if ('not' in v && (v.not instanceof Date ? x instanceof Date && x.getTime() === v.not.getTime() : x === v.not)) return false;
      if ('lt' in v && !(x != null && cmp(x, v.lt) < 0)) return false;
      if ('lte' in v && !(x != null && cmp(x, v.lte) <= 0)) return false;
      if ('gt' in v && !(x != null && cmp(x, v.gt) > 0)) return false;
      if ('gte' in v && !(x != null && cmp(x, v.gte) >= 0)) return false;
      if ('startsWith' in v && !(typeof x === 'string' && x.startsWith(v.startsWith))) return false;
      return true;
    }
    return x === v;
  });
}

export function fakePrepPrisma(clock: Clock, o: { kundlis?: Array<{ id: string; user_id: string }>; pipeline?: Array<{ kundli_id: string; stage: string; updated_at?: Date }> } = {}) {
  const jobs: R[] = [];
  const leases: R[] = [];
  const prepared: R[] = [];
  let seq = 0;
  const id = (p: string) => `${p}-${++seq}`;

  const prisma: any = {
    _jobs: jobs,
    _leases: leases,
    _prepared: prepared,
    kundli: { findUnique: async ({ where }: R) => (o.kundlis ?? [{ id: 'k1', user_id: 'u1' }]).find((k) => k.id === where.id) ?? null },
    kundliPipeline: { findMany: async ({ where }: R) => (o.pipeline ?? []).filter((p) => matches(p, where)).map((p) => ({ kundli_id: p.kundli_id })) },
    readingPrepJob: {
      async createMany({ data, skipDuplicates }: R) {
        let count = 0;
        for (const d of data as R[]) {
          const dup = jobs.find((j) => j.kundli_id === d.kundli_id && j.dashboard === d.dashboard && j.pass === d.pass);
          if (dup) {
            if (skipDuplicates) continue;
            throw Object.assign(new Error('unique'), { code: 'P2002' });
          }
          jobs.push({ id: id('job'), priority: 100, attempts: 0, lease_until: null, claimed_by: null, started_at: null, finished_at: null, settled_at: null, calls: 0, cost_usd: 0, error: null, requirements: [], created_at: clock.now, updated_at: clock.now, ...d });
          count += 1;
        }
        return { count };
      },
      async findMany({ where, orderBy, distinct, take }: R = {}) {
        let rows = jobs.filter((j) => matches(j, where));
        if (orderBy?.seq) rows = [...rows].sort((a, b) => a.seq - b.seq);
        if (orderBy?.created_at) rows = [...rows].sort((a, b) => cmp(a.created_at, b.created_at));
        if (distinct?.includes('kundli_id')) rows = rows.filter((r, i) => rows.findIndex((x) => x.kundli_id === r.kundli_id) === i);
        return (take ? rows.slice(0, take) : rows).map((r) => ({ ...r }));
      },
      async findFirst({ where }: R) {
        return jobs.find((j) => matches(j, where)) ?? null;
      },
      async updateMany({ where, data }: R) {
        const hit = jobs.filter((j) => matches(j, where));
        for (const j of hit) Object.assign(j, data);
        return { count: hit.length };
      },
    },
    readingPrepLease: {
      async deleteMany({ where }: R) {
        const before = leases.length;
        for (let i = leases.length - 1; i >= 0; i--) if (matches(leases[i]!, where)) leases.splice(i, 1);
        return { count: before - leases.length };
      },
      async findMany({ where }: R) {
        return leases.filter((l) => matches(l, where)).map((l) => ({ ...l }));
      },
    },
    readingPrepared: {
      async findUnique({ where }: R) {
        const k = where.reading_prepared_key;
        return prepared.find((r) => matches(r, k)) ?? null;
      },
      async findFirst({ where }: R) {
        const hits = prepared.filter((r) => matches(r, where)).sort((a, b) => cmp(b.created_at, a.created_at));
        return hits[0] ?? null;
      },
      async upsert({ where, create }: R) {
        const found = prepared.find((r) => matches(r, where.reading_prepared_key));
        if (found) return found;
        const row = { id: id('prep'), created_at: new Date(clock.now.getTime() + prepared.length), ...create };
        prepared.push(row);
        return row;
      },
      async deleteMany({ where }: R) {
        const before = prepared.length;
        for (let i = prepared.length - 1; i >= 0; i--) if (matches(prepared[i]!, where)) prepared.splice(i, 1);
        return { count: before - prepared.length };
      },
    },
    /** the two one-statement claims of src/reading/prep/queue.ts, run as the database would: one at a time */
    async $queryRaw(strings: TemplateStringsArray, ...values: any[]) {
      const sql = strings.join('?');
      const now = clock.now;
      if (/UPDATE "reading_prep_jobs"/.test(sql)) {
        const [leaseMs, owner, kundliId, pass] = values;
        const free = jobs
          .filter((j) => j.kundli_id === kundliId && j.pass === pass && j.status === 'queued' && (!j.lease_until || j.lease_until < now))
          .sort((a, b) => a.priority - b.priority || a.seq - b.seq)[0];
        if (!free || free.status !== 'queued') return [];
        Object.assign(free, { status: 'running', attempts: free.attempts + 1, lease_until: new Date(now.getTime() + Number(leaseMs)), claimed_by: owner, started_at: now, updated_at: now });
        return [{ id: free.id, kundli_id: free.kundli_id, dashboard: free.dashboard, seq: free.seq, attempts: free.attempts }];
      }
      if (/INSERT INTO "reading_prep_leases"/.test(sql)) {
        const [kundliId, owner, leaseMs, , maxCharts] = values;
        const others = leases.filter((l) => l.lease_until > now && l.kundli_id !== kundliId).length;
        const row = leases.find((l) => l.kundli_id === kundliId);
        if (!row) {
          if (others >= maxCharts) return [];
          leases.push({ kundli_id: kundliId, owner, lease_until: new Date(now.getTime() + Number(leaseMs)) });
          return [{ kundli_id: kundliId }];
        }
        if (row.lease_until < now || row.owner === owner) {
          Object.assign(row, { owner, lease_until: new Date(now.getTime() + Number(leaseMs)) });
          return [{ kundli_id: kundliId }];
        }
        return [];
      }
      throw new Error(`fake: unexpected raw SQL ${sql.slice(0, 60)}`);
    },
  };
  return prisma;
}
