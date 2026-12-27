/**
 * WP1.4: "How did it go?" — owner-only ledger of remembered beginnings (`life_events`, category `'muhurta_beginning'`).
 * Never allows a beginning overlapping Rahu Kaal or any active restraint, and asks once after the window passes.
 */
import type { PrismaClient } from '@prisma/client';
import { restraints } from '../luckyTimes/rules.js';
import type { DayRow, PersonalDay } from '../luckyTimes/windows.js';
import type { BeginningOutcome, PendingFollowUp } from './types.js';

const CATEGORY = 'muhurta_beginning';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_OUTCOMES = new Set<Exclude<BeginningOutcome, 'pending'>>([
  'well',
  'not_as_hoped',
  'skipped',
  'opt_out',
]);

interface BeginningAttrs {
  act?: string;
  actLabel?: string;
  fromMin?: number;
  toMin?: number;
  windowName?: string;
  outcome?: BeginningOutcome;
  askedAt?: string | null;
  outcomeAt?: string | null;
}

type OptionalPrisma = PrismaClient & {
  lifeEvent?: {
    create?: (args: Record<string, unknown>) => Promise<{ id: string }>;
    findMany?: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
    findFirst?: (args: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
    update?: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
  personFact?: {
    findUnique?: (args: Record<string, unknown>) => Promise<{ value?: string } | null>;
    findMany?: (args: Record<string, unknown>) => Promise<Array<{ key?: string; value?: string }>>;
    upsert?: (args: Record<string, unknown>) => Promise<unknown>;
  };
  kundli?: {
    findFirst?: (args: Record<string, unknown>) => Promise<{ id: string } | null>;
  };
  luckyPref?: {
    findUnique?: (args: Record<string, unknown>) => Promise<{ place_key?: string } | null>;
  };
};

function isoDateOf(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string') return v.slice(0, 10);
  return '';
}

function asAttrs(v: unknown): BeginningAttrs {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as BeginningAttrs) : {};
}

export async function saveBeginning(
  prisma: PrismaClient,
  userId: string,
  input: {
    act: string;
    actLabel: string;
    date: string;
    fromMin: number;
    toMin: number;
    windowName: string;
  },
  opts?: { dayRow?: DayRow; personal?: PersonalDay },
): Promise<{ ok: true; id: string } | { ok: false; error: 'invalid_input' | 'restraint_overlap' }> {
  const act = typeof input?.act === 'string' ? input.act.trim().slice(0, 80) : '';
  const actLabel = typeof input?.actLabel === 'string' ? input.actLabel.trim().slice(0, 120) : '';
  const date = typeof input?.date === 'string' ? input.date.trim() : '';
  const windowName = typeof input?.windowName === 'string' ? input.windowName.trim().slice(0, 120) : '';
  const fromMin = Number(input?.fromMin);
  const toMin = Number(input?.toMin);

  if (
    !userId ||
    !act ||
    !actLabel ||
    !DATE_RE.test(date) ||
    !windowName ||
    !Number.isFinite(fromMin) ||
    !Number.isFinite(toMin) ||
    fromMin < 0 ||
    toMin > 2880 ||
    toMin <= fromMin
  ) {
    return { ok: false, error: 'invalid_input' };
  }

  if (opts?.dayRow) {
    const held = restraints(opts.dayRow, opts.personal);
    for (const r of held) {
      if (Math.min(toMin, r.to) - Math.max(fromMin, r.from) > 0) {
        return { ok: false, error: 'restraint_overlap' };
      }
    }
  }

  const db = prisma as OptionalPrisma;
  if (!db.lifeEvent?.create) return { ok: false, error: 'invalid_input' };

  const [kundli, pref] = await Promise.all([
    db.kundli?.findFirst?.({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, select: { id: true } })
      .catch(() => null) ?? Promise.resolve(null),
    db.luckyPref?.findUnique?.({ where: { user_id: userId } }).catch(() => null) ?? Promise.resolve(null),
  ]);

  const created = await db.lifeEvent.create({
    data: {
      user_id: userId,
      kundli_id: kundli?.id ?? 'user_only',
      category: CATEGORY,
      date: new Date(`${date}T00:00:00Z`),
      date_precision: 'day',
      place: pref?.place_key ?? null,
      source: 'user',
      attributes: {
        act,
        actLabel,
        fromMin: Math.round(fromMin),
        toMin: Math.round(toMin),
        windowName,
        outcome: 'pending',
        askedAt: null,
        outcomeAt: null,
      },
    },
  });

  return { ok: true, id: created.id };
}

async function isOptedOut(db: OptionalPrisma, userId: string): Promise<boolean> {
  if (db.personFact?.findUnique) {
    const row = await db.personFact
      .findUnique({ where: { user_id_key: { user_id: userId, key: 'happy.followup_opt_out' } } })
      .catch(() => null);
    if (row) return row.value === 'yes';
  }
  if (db.personFact?.findMany) {
    const rows = await db.personFact.findMany({ where: { user_id: userId } }).catch(() => []);
    const row = rows.find((r) => r.key === 'happy.followup_opt_out');
    return row?.value === 'yes';
  }
  return false;
}

export async function getPendingFollowUp(
  prisma: PrismaClient,
  userId: string,
  today: string,
  nowMin: number,
): Promise<PendingFollowUp | null> {
  const db = prisma as OptionalPrisma;
  if (!userId || !db.lifeEvent?.findMany) return null;
  if (await isOptedOut(db, userId)) return null;

  const rows = await db.lifeEvent
    .findMany({ where: { user_id: userId, category: CATEGORY }, orderBy: { date: 'asc' } })
    .catch(() => []);

  for (const row of rows) {
    if (row.user_id !== userId) continue;
    const attrs = asAttrs(row.attributes);
    if (attrs.outcome !== 'pending' || attrs.askedAt != null) continue;
    const dateStr = isoDateOf(row.date);
    if (!DATE_RE.test(dateStr)) continue;
    const fromMin = Number(attrs.fromMin);
    const toMin = Number(attrs.toMin);
    if (!Number.isFinite(fromMin) || !Number.isFinite(toMin)) continue;
    const eligible = dateStr < today || (dateStr === today && toMin < nowMin - 30);
    if (!eligible) continue;

    const act = typeof attrs.act === 'string' ? attrs.act : 'beginning';
    const actLabel = typeof attrs.actLabel === 'string' ? attrs.actLabel : 'your beginning';
    const windowName = typeof attrs.windowName === 'string' ? attrs.windowName : 'your chosen window';
    const weekday = new Date(`${dateStr}T00:00:00Z`).toLocaleDateString('en-US', {
      weekday: 'long',
      timeZone: 'UTC',
    });
    return {
      id: String(row.id),
      act,
      actLabel,
      date: dateStr,
      windowName,
      from: Math.round(fromMin),
      to: Math.round(toMin),
      prompt: `On ${weekday} you planned ${actLabel} in ${windowName}. How did it go?`,
    };
  }

  return null;
}

export async function recordOutcome(
  prisma: PrismaClient,
  userId: string,
  id: string,
  outcome: Exclude<BeginningOutcome, 'pending'>,
): Promise<boolean> {
  if (!userId || !id || !VALID_OUTCOMES.has(outcome)) return false;
  const db = prisma as OptionalPrisma;
  if (!db.lifeEvent?.update) return false;

  let existing: Record<string, unknown> | null = null;
  if (db.lifeEvent.findFirst) {
    existing = await db.lifeEvent
      .findFirst({ where: { id, user_id: userId, category: CATEGORY } })
      .catch(() => null);
  } else if (db.lifeEvent.findMany) {
    const rows = await db.lifeEvent
      .findMany({ where: { user_id: userId, category: CATEGORY } })
      .catch(() => []);
    existing = rows.find((r) => r.id === id) ?? null;
  }

  if (!existing || existing.user_id !== userId || existing.category !== CATEGORY) return false;

  const now = new Date();
  const nowIso = now.toISOString();
  const prevAttrs = asAttrs(existing.attributes);
  await db.lifeEvent.update({
    where: { id: String(existing.id) },
    data: {
      attributes: {
        ...prevAttrs,
        outcome,
        askedAt: prevAttrs.askedAt ?? nowIso,
        outcomeAt: nowIso,
      },
    },
  });

  if (outcome === 'opt_out' && db.personFact?.upsert) {
    await db.personFact
      .upsert({
        where: { user_id_key: { user_id: userId, key: 'happy.followup_opt_out' } },
        create: { user_id: userId, key: 'happy.followup_opt_out', value: 'yes', source: 'tapped', confirmed_at: now },
        update: { value: 'yes', source: 'tapped', confirmed_at: now, updated_at: now },
      })
      .catch(() => undefined);
  }

  return true;
}
