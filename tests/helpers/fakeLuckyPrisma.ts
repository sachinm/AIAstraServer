/**
 * In-memory stand-in for the Prisma delegates Lucky times, Happy Hours, Billing/QuestionGate, the agent registry
 * and analytics use (docs/reading-engine/49, WP1). Backwards-compatible with all existing luckyTimes tests.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DAY_TABLE_PLACES, dayTablePlaceKey } from '../../src/reading/luckyTimes/places.js';

type Row = Record<string, any>;
const iso = (d: Date) => d.toISOString().slice(0, 10);

function sameVal(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function cmpVal(a: unknown, b: unknown): number {
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function matchesCond(val: unknown, cond: unknown): boolean {
  if (cond === undefined) return true;
  if (cond === null || typeof cond !== 'object' || cond instanceof Date) {
    return sameVal(val, cond);
  }
  const c = cond as Record<string, unknown>;
  if ('equals' in c && !sameVal(val, c.equals)) return false;
  if ('not' in c) {
    if (c.not === null) {
      if (val === null || val === undefined) return false;
    } else if (sameVal(val, c.not)) {
      return false;
    }
  }
  if ('in' in c && Array.isArray(c.in) && !c.in.some((x) => sameVal(val, x))) return false;
  if ('notIn' in c && Array.isArray(c.notIn) && c.notIn.some((x) => sameVal(val, x))) return false;
  if ('lt' in c && (val == null || cmpVal(val, c.lt) >= 0)) return false;
  if ('lte' in c && (val == null || cmpVal(val, c.lte) > 0)) return false;
  if ('gt' in c && (val == null || cmpVal(val, c.gt) <= 0)) return false;
  if ('gte' in c && (val == null || cmpVal(val, c.gte) < 0)) return false;
  if ('contains' in c && (typeof val !== 'string' || !val.includes(String(c.contains)))) return false;
  if ('startsWith' in c && (typeof val !== 'string' || !val.startsWith(String(c.startsWith)))) return false;
  if ('has' in c && (!Array.isArray(val) || !val.includes(c.has))) return false;
  return true;
}

function matchesWhere(row: Row, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (v === undefined) continue;
    if (k === 'OR' && Array.isArray(v)) {
      if (!v.some((sub) => matchesWhere(row, sub as Record<string, unknown>))) return false;
      continue;
    }
    if (k === 'AND' && Array.isArray(v)) {
      if (!v.every((sub) => matchesWhere(row, sub as Record<string, unknown>))) return false;
      continue;
    }
    if (k === 'NOT' && v && typeof v === 'object') {
      if (matchesWhere(row, v as Record<string, unknown>)) return false;
      continue;
    }
    if (!matchesCond(row[k] ?? null, v)) return false;
  }
  return true;
}

function applySelect<T extends Row | null>(row: T, select?: Record<string, boolean>): T {
  if (!row || !select) return row;
  const out: Row = {};
  for (const [k, on] of Object.entries(select)) {
    if (on) out[k] = row[k] ?? null;
  }
  return out as T;
}

function sortRows(rows: Row[], orderBy?: Record<string, 'asc' | 'desc'> | Array<Record<string, 'asc' | 'desc'>>): Row[] {
  if (!orderBy) return rows;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [field, dir] of Object.entries(spec)) {
        const cmp = cmpVal(a[field] ?? '', b[field] ?? '');
        if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
      }
    }
    return 0;
  });
}

function applyDataUpdate(row: Row, data: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      const op = v as Record<string, unknown>;
      if (typeof op.increment === 'number') {
        row[k] = (Number(row[k]) || 0) + op.increment;
        continue;
      }
      if (typeof op.decrement === 'number') {
        row[k] = (Number(row[k]) || 0) - op.decrement;
        continue;
      }
    }
    row[k] = v;
  }
}

export function fakeLuckyPrisma(opts: { seedSanJose?: boolean } = {}) {
  const prefs = new Map<string, Row>();
  const picks: Row[] = [];
  const dayTables: Row[] = [];
  const overlays: Row[] = [];
  const registry = new Map<string, Row>();
  const runs: Row[] = [];
  const events: Row[] = [];
  const auths = new Map<string, Row>();
  const kundlis: Row[] = [];
  const personFacts: Row[] = [];
  const lifeEvents: Row[] = [];
  const declinedTopics: Row[] = [];
  const techniqueOutputs = new Map<string, Row>();
  const billingAccounts = new Map<string, Row>();
  const questionUsages: Row[] = [];
  let seq = 0;

  if (opts.seedSanJose !== false) {
    const fx = JSON.parse(fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8')) as { days: Row[] };
    const key = dayTablePlaceKey(DAY_TABLE_PLACES.sanjose!);
    for (const d of fx.days) dayTables.push({ place_key: key, ayanamsa: 'LAHIRI', date: new Date(`${d.date}T00:00:00Z`), payload: d, calc_version: '1' });
  }

  const prisma = {
    auth: {
      findUnique: async ({ where, select }: any) => applySelect(auths.get(where.id) ?? null, select),
      upsert: async ({ where, create, update }: any) => {
        const prev = auths.get(where.id);
        const next = prev ? { ...prev, ...update } : { birth_time_certainty: 'exact', role: 'user', ...create };
        auths.set(where.id, next);
        return next;
      },
      update: async ({ where, data }: any) => {
        const prev = auths.get(where.id) ?? { id: where.id, birth_time_certainty: 'exact', role: 'user' };
        const next = { ...prev, ...data };
        auths.set(where.id, next);
        return next;
      },
    },
    kundli: {
      findFirst: async ({ where, orderBy, select }: any) => {
        const matched = sortRows(kundlis.filter((k) => matchesWhere(k, where)), orderBy);
        return applySelect(matched[0] ?? null, select);
      },
      findUnique: async ({ where, select }: any) => applySelect(kundlis.find((k) => k.id === where.id) ?? null, select),
    },
    personFact: {
      findMany: async ({ where }: any) => personFacts.filter((f) => matchesWhere(f, where)),
      findUnique: async ({ where, select }: any) => {
        const k = where.user_id_key;
        const hit = personFacts.find((f) => f.user_id === k.user_id && f.key === k.key) ?? null;
        return applySelect(hit, select);
      },
      upsert: async ({ where, create, update }: any) => {
        const k = where.user_id_key;
        const idx = personFacts.findIndex((f) => f.user_id === k.user_id && f.key === k.key);
        if (idx >= 0) {
          applyDataUpdate(personFacts[idx]!, update);
          return personFacts[idx]!;
        }
        const row = { updated_at: new Date(), confirmed_at: null, ...create };
        personFacts.push(row);
        return row;
      },
      deleteMany: async ({ where }: any) => {
        const before = personFacts.length;
        for (let i = personFacts.length - 1; i >= 0; i--) {
          if (matchesWhere(personFacts[i]!, where)) personFacts.splice(i, 1);
        }
        return { count: before - personFacts.length };
      },
    },
    lifeEvent: {
      findMany: async ({ where, orderBy, take }: any) => {
        const list = sortRows(lifeEvents.filter((e) => matchesWhere(e, where)), orderBy);
        return typeof take === 'number' ? list.slice(0, take) : list;
      },
      findFirst: async ({ where, orderBy }: any) => {
        const list = sortRows(lifeEvents.filter((e) => matchesWhere(e, where)), orderBy);
        return list[0] ?? null;
      },
      findUnique: async ({ where }: any) => lifeEvents.find((e) => e.id === where.id) ?? null,
      create: async ({ data }: any) => {
        const row: Row = {
          id: `le${++seq}`,
          date_precision: 'day',
          place: null,
          attributes: {},
          source: 'user',
          created_at: new Date(Date.now() + seq),
          ...data,
        };
        lifeEvents.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = lifeEvents.find((e) => e.id === where.id);
        if (!row) {
          const err = new Error('Record to update not found') as Error & { code?: string };
          err.code = 'P2025';
          throw err;
        }
        applyDataUpdate(row, data);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of lifeEvents) {
          if (matchesWhere(row, where)) {
            applyDataUpdate(row, data);
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const before = lifeEvents.length;
        for (let i = lifeEvents.length - 1; i >= 0; i--) {
          if (matchesWhere(lifeEvents[i]!, where)) lifeEvents.splice(i, 1);
        }
        return { count: before - lifeEvents.length };
      },
    },
    declinedTopic: {
      findMany: async ({ where }: any = {}) => declinedTopics.filter((d) => matchesWhere(d, where)),
    },
    techniqueOutput: {
      findUnique: async ({ where }: any) => techniqueOutputs.get(where.cache_key) ?? null,
      findFirst: async ({ where, orderBy }: any) => {
        const list = sortRows([...techniqueOutputs.values()].filter((r) => matchesWhere(r, where)), orderBy);
        return list[0] ?? null;
      },
      create: async ({ data }: any) => {
        if (techniqueOutputs.has(data.cache_key)) {
          const err = new Error('Unique constraint failed') as Error & { code?: string };
          err.code = 'P2002';
          throw err;
        }
        const row = { hit_count: 0, last_hit_at: null, created_at: new Date(), ...data };
        techniqueOutputs.set(data.cache_key, row);
        return row;
      },
      upsert: async ({ where, create, update }: any) => {
        const prev = techniqueOutputs.get(where.cache_key);
        if (prev) {
          applyDataUpdate(prev, update);
          return prev;
        }
        const row = { hit_count: 0, last_hit_at: null, created_at: new Date(), ...create };
        techniqueOutputs.set(where.cache_key, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of techniqueOutputs.values()) {
          if (matchesWhere(row, where)) {
            applyDataUpdate(row, data);
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [k, row] of techniqueOutputs.entries()) {
          if (matchesWhere(row, where)) {
            techniqueOutputs.delete(k);
            count += 1;
          }
        }
        return { count };
      },
    },
    billingAccount: {
      findUnique: async ({ where }: any) => billingAccounts.get(where.user_id) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const prev = billingAccounts.get(where.user_id);
        if (prev) {
          applyDataUpdate(prev, update);
          return prev;
        }
        const row: Row = {
          desired_plan: 'free',
          desired_interval: null,
          desired_at: null,
          is_paid: false,
          paid_plan: null,
          paid_interval: null,
          paid_since: null,
          paid_until: null,
          payment_ref: null,
          billing_country: null,
          question_quota: null,
          questions_used_this_month: 0,
          usage_month_start: null,
          created_at: new Date(),
          updated_at: new Date(),
          ...create,
        };
        billingAccounts.set(where.user_id, row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of billingAccounts.values()) {
          if (matchesWhere(row, where)) {
            applyDataUpdate(row, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    questionUsage: {
      findUnique: async ({ where }: any) => {
        const k = where.user_id_key;
        return questionUsages.find((u) => u.user_id === k.user_id && u.key === k.key) ?? null;
      },
      findFirst: async ({ where, orderBy }: any) => {
        const list = sortRows(questionUsages.filter((u) => matchesWhere(u, where)), orderBy);
        return list[0] ?? null;
      },
      findMany: async ({ where, select, orderBy }: any) => {
        const list = sortRows(questionUsages.filter((u) => matchesWhere(u, where)), orderBy);
        return list.map((u) => applySelect(u, select));
      },
      count: async ({ where }: any) => questionUsages.filter((u) => matchesWhere(u, where)).length,
      create: async ({ data }: any) => {
        if (questionUsages.some((u) => u.user_id === data.user_id && u.key === data.key)) {
          const err = new Error('Unique constraint failed') as Error & { code?: string };
          err.code = 'P2002';
          throw err;
        }
        const row: Row = {
          id: `qu${++seq}`,
          status: 'reserved',
          open_parts: [],
          chat_id: null,
          message_id: null,
          created_at: new Date(Date.now() + seq),
          settled_at: null,
          ...data,
        };
        questionUsages.push(row);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of questionUsages) {
          if (matchesWhere(row, where)) {
            applyDataUpdate(row, data);
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        const before = questionUsages.length;
        for (let i = questionUsages.length - 1; i >= 0; i--) {
          if (matchesWhere(questionUsages[i]!, where)) questionUsages.splice(i, 1);
        }
        return { count: before - questionUsages.length };
      },
    },
    luckyPref: {
      findUnique: async ({ where }: any) => prefs.get(where.user_id) ?? null,
      upsert: async ({ where, create, update }: any) => {
        const r = prefs.get(where.user_id);
        const next = r ? { ...r, ...update } : { ...create };
        prefs.set(where.user_id, next);
        return next;
      },
    },
    luckyScenarioPick: {
      findMany: async ({ where }: any) => picks.filter((p) => p.user_id === where.user_id && (where.shown === undefined || p.shown === where.shown)),
      findUnique: async ({ where }: any) => picks.find((p) => p.user_id === where.user_id_scenario_id.user_id && p.scenario_id === where.user_id_scenario_id.scenario_id) ?? null,
      create: async ({ data }: any) => {
        const r = { id: `p${++seq}`, shown: true, answers: {}, created_at: new Date(Date.now() + seq), ...data };
        picks.push(r);
        return r;
      },
      update: async ({ where, data }: any) => {
        const r = picks.find((p) => p.id === where.id)!;
        Object.assign(r, data);
        return r;
      },
      deleteMany: async ({ where }: any) => {
        const before = picks.length;
        for (let i = picks.length - 1; i >= 0; i--) if (picks[i]!.user_id === where.user_id && picks[i]!.scenario_id === where.scenario_id) picks.splice(i, 1);
        return { count: before - picks.length };
      },
    },
    dayTable: {
      findMany: async ({ where }: any) =>
        dayTables
          .filter((r) => r.place_key === where.place_key && r.date >= where.date.gte && r.date <= where.date.lte)
          .sort((a, b) => a.date.getTime() - b.date.getTime()),
      upsert: async ({ where, create, update }: any) => {
        const k = where.place_key_date_ayanamsa;
        const r = dayTables.find((x) => x.place_key === k.place_key && iso(x.date) === iso(k.date));
        if (r) Object.assign(r, update);
        else dayTables.push({ ...create, ayanamsa: 'LAHIRI' });
        return r ?? create;
      },
    },
    kundliDayOverlay: {
      findUnique: async ({ where }: any) => {
        const k = where.kundli_id_place_key_month;
        return overlays.find((o) => o.kundli_id === k.kundli_id && o.place_key === k.place_key && iso(o.month) === iso(k.month)) ?? null;
      },
      upsert: async ({ create }: any) => {
        overlays.push(create);
        return create;
      },
    },
    chartDataType: { findUnique: async () => ({ calc_version: '1' }) },
    agentRegistry: {
      upsert: async ({ where, create, update }: any) => {
        registry.set(where.id, { ...(registry.get(where.id) ?? create), ...update });
        return registry.get(where.id);
      },
    },
    agentRun: {
      create: async ({ data }: any) => {
        runs.push(data);
        return data;
      },
    },
    analyticsEvent: {
      createMany: async ({ data }: any) => {
        events.push(...data);
        return { count: data.length };
      },
    },
  };
  return {
    prisma: prisma as any,
    prefs,
    picks,
    dayTables,
    overlays,
    registry,
    runs,
    events,
    auths,
    kundlis,
    personFacts,
    lifeEvents,
    declinedTopics,
    techniqueOutputs,
    billingAccounts,
    questionUsages,
  };
}
