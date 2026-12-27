/**
 * WP4: "For Your Day" ("Likely on your mind today") — deterministic, fact-grounded daily acts.
 * Priority: (1) remembered beginnings dated today, (2) active Sankalpa picks, (3) confirmed person_facts,
 * (4) happy.week_focus. Chandra house may reorder within a tier, never invent. Never infers health,
 * money trouble, or relationships.
 */
import type { PrismaClient } from '@prisma/client';
import { closedDayGuidance, RESTRAINT, restraints, ruling } from '../luckyTimes/rules.js';
import { scenarioById, type Area } from '../luckyTimes/scenarios.js';
import { rangeOf, scenarioDay, type DayRow, type PersonalDay } from '../luckyTimes/windows.js';
import type { ForYourDayBlock, ForYourDayItem } from './types.js';

export type WeekFocusTopic = 'work' | 'purchase' | 'journey' | 'study' | 'none';

const WEEK_FOCUS_TOPICS = new Set<WeekFocusTopic>(['work', 'purchase', 'journey', 'study', 'none']);

const WEEK_FOCUS_ACT: Record<Exclude<WeekFocusTopic, 'none'>, string> = {
  work: 'work.start_project',
  purchase: 'money.invest_buy',
  journey: 'travel.set_out',
  study: 'study.exam_submit',
};

const GRAHA_NAMES: Record<string, string> = {
  Sun: 'Surya',
  Moon: 'Chandra',
  Mars: 'Mangala',
  Mercury: 'Budha',
  Jupiter: 'Guru',
  Venus: 'Shukra',
  Saturn: 'Shani',
};

const CHANDRA_HOUSE_AREAS: Record<number, readonly Area[]> = {
  2: ['money'],
  3: ['travel'],
  4: ['home'],
  5: ['study'],
  9: ['travel'],
  10: ['work', 'money'],
  11: ['work', 'money'],
  12: ['travel'],
};

const clock12 = (min: number): string => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

type OptionalPrisma = PrismaClient & {
  lifeEvent?: {
    findMany?: (args: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>;
  };
  luckyScenarioPick?: {
    findMany?: (args: Record<string, unknown>) => Promise<Array<{ scenario_id: string; shown?: boolean }>>;
  };
  personFact?: {
    findUnique?: (args: Record<string, unknown>) => Promise<{ value?: string; confirmed_at?: Date | null } | null>;
    findMany?: (args: Record<string, unknown>) => Promise<Array<{ key: string; value: string; confirmed_at?: Date | null }>>;
    upsert?: (args: Record<string, unknown>) => Promise<unknown>;
  };
};

interface Candidate {
  act: string;
  label: string;
  reason: string;
  tier: 1 | 2 | 3 | 4;
  area: Area;
  planned?: { id: string; from: number; to: number; windowName: string };
}

function isoDateOf(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string') return v.slice(0, 10);
  return '';
}

function windowNameFromReasons(reasonKeys: string[]): string {
  if (reasonKeys.includes('abhijit')) return 'Abhijit Muhurta';
  if (reasonKeys.includes('brahma')) return 'Brahma Muhurta';
  if (reasonKeys.includes('amrita')) return 'Amrit Kalam';
  const horaKey = reasonKeys.find((k) => k.startsWith('hora:'));
  if (horaKey) {
    const lord = horaKey.slice('hora:'.length);
    return `${GRAHA_NAMES[lord] ?? lord} Hora`;
  }
  return 'Clear window';
}

function buildCaution(row: DayRow, personal?: PersonalDay): string | null {
  const held = restraints(row, personal);
  const dayLong = held.find((r) => r.order === 5);
  const rk = rangeOf(row.rahu_kalam);
  const rkText = rk ? `Rahu Kaal ${clock12(rk.from)} to ${clock12(rk.to)} (avoid)` : null;
  if (dayLong) {
    return rkText ? `${RESTRAINT[dayLong.kind].line} ${rkText}.` : RESTRAINT[dayLong.kind].line;
  }
  if (rkText) return rkText;
  const top = held[0];
  return top ? `${RESTRAINT[top.kind].name} ${clock12(top.from)} to ${clock12(top.to)} (avoid)` : null;
}

async function loadFactsMap(db: OptionalPrisma, userId: string): Promise<Map<string, { value: string; confirmed: boolean }>> {
  const out = new Map<string, { value: string; confirmed: boolean }>();
  const rows = (await db.personFact?.findMany?.({ where: { user_id: userId } }).catch(() => [])) ?? [];
  for (const r of rows) {
    if (!r?.key) continue;
    out.set(r.key, { value: r.value, confirmed: Boolean(r.confirmed_at) });
  }
  return out;
}

function factsToActs(facts: Map<string, { value: string; confirmed: boolean }>): string[] {
  const acts: string[] = [];
  const push = (id: string) => {
    if (!acts.includes(id) && scenarioById(id)) acts.push(id);
  };

  const workStatus = facts.get('work.status');
  if (workStatus?.confirmed && workStatus.value !== 'declined') {
    if (workStatus.value === 'between_jobs') {
      push('work.send_resume');
      push('work.interview');
    } else if (workStatus.value === 'own_business') {
      push('work.sign_contract');
      push('work.start_project');
    } else if (workStatus.value === 'yes') {
      push('work.start_project');
      push('work.sign_contract');
    } else if (workStatus.value === 'studying') {
      push('study.exam_submit');
      push('work.send_resume');
    }
  }

  const selfFocus = facts.get('self.focus');
  if (selfFocus?.confirmed && selfFocus.value !== 'declined') {
    const tokens = selfFocus.value
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    for (const token of tokens) {
      if (token === 'career') push('work.start_project');
      else if (token === 'learning') push('study.exam_submit');
      else if (token === 'travel') push('travel.set_out');
      else if (token === 'home') push('home.start_routine');
      // Never infer health, money trouble, or relationships from profile facts.
    }
  }

  return acts;
}

export async function buildForYourDay(
  prisma: PrismaClient,
  userId: string,
  today: string,
  row: DayRow,
  personal?: PersonalDay,
): Promise<ForYourDayBlock> {
  const db = prisma as OptionalPrisma;

  const [lifeRows, pickRows, facts] = await Promise.all([
    db.lifeEvent?.findMany?.({ where: { user_id: userId, category: 'muhurta_beginning' } }).catch(() => []) ??
      Promise.resolve([]),
    db.luckyScenarioPick?.findMany?.({ where: { user_id: userId, shown: true } }).catch(() => []) ??
      Promise.resolve([]),
    loadFactsMap(db, userId),
  ]);

  const dismissed = new Set(
    (facts.get('happy.dismissed_acts')?.value ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const weekFocusRaw = facts.get('happy.week_focus')?.value?.trim() as WeekFocusTopic | undefined;
  const weekFocus = weekFocusRaw && WEEK_FOCUS_TOPICS.has(weekFocusRaw) ? weekFocusRaw : null;

  const candidates: Candidate[] = [];
  const seenActs = new Set<string>();
  const addCandidate = (c: Candidate) => {
    if (dismissed.has(c.act) || seenActs.has(c.act)) return;
    seenActs.add(c.act);
    candidates.push(c);
  };

  // Tier 1: Remembered beginnings dated today
  for (const ev of lifeRows) {
    if (ev.user_id !== userId) continue;
    if (isoDateOf(ev.date) !== today) continue;
    const attrs = (ev.attributes ?? {}) as Record<string, unknown>;
    if (attrs.outcome !== 'pending') continue;
    const act = typeof attrs.act === 'string' ? attrs.act : '';
    const actLabel = typeof attrs.actLabel === 'string' ? attrs.actLabel : scenarioById(act)?.label ?? '';
    const from = Number(attrs.fromMin);
    const to = Number(attrs.toMin);
    const windowName = typeof attrs.windowName === 'string' ? attrs.windowName : 'Chosen window';
    if (!act || !actLabel || !Number.isFinite(from) || !Number.isFinite(to)) continue;
    const rule = scenarioById(act);
    addCandidate({
      act,
      label: actLabel,
      reason: 'You planned this',
      tier: 1,
      area: rule?.area ?? 'work',
      planned: { id: String(ev.id), from: Math.round(from), to: Math.round(to), windowName },
    });
  }

  // Tier 2: Active Sankalpa picks
  for (const p of pickRows) {
    if (p.shown === false) continue;
    const rule = scenarioById(p.scenario_id);
    if (!rule) continue;
    addCandidate({
      act: rule.id,
      label: rule.label,
      reason: 'In your Sankalpa',
      tier: 2,
      area: rule.area,
    });
  }

  // Tier 3: Confirmed person_facts mapped to classical acts
  for (const act of factsToActs(facts)) {
    const rule = scenarioById(act);
    if (!rule) continue;
    addCandidate({
      act: rule.id,
      label: rule.label,
      reason: 'From your profile',
      tier: 3,
      area: rule.area,
    });
  }

  // Tier 4: User-selected week focus
  if (weekFocus && weekFocus !== 'none') {
    const act = WEEK_FOCUS_ACT[weekFocus];
    const rule = scenarioById(act);
    if (rule) {
      addCandidate({
        act: rule.id,
        label: rule.label,
        reason: 'You chose this focus',
        tier: 4,
        area: rule.area,
      });
    }
  }

  // Chandra house may reorder within the same priority tier, never invent.
  const chandraHouse = personal?.chandra_bala?.house_from_moon ?? personal?.houses?.Mo?.moon ?? null;
  const preferredAreas = chandraHouse ? (CHANDRA_HOUSE_AREAS[chandraHouse] ?? []) : [];
  candidates.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    const aBoost = preferredAreas.includes(a.area) ? 0 : 1;
    const bBoost = preferredAreas.includes(b.area) ? 0 : 1;
    return aBoost - bBoost;
  });

  const held = restraints(row, personal);
  const hasDayLongRestraint = held.some((r) => r.order === 5);
  const caution = buildCaution(row, personal);

  const items: ForYourDayItem[] = candidates.slice(0, 3).map((c) => {
    const rule = scenarioById(c.act);
    const sd = rule ? scenarioDay(row, rule, personal) : null;
    const windows: Array<{ name: string; from: number; to: number }> = [];

    if (c.planned) {
      const overlaps = held.some((r) => Math.min(c.planned!.to, r.to) - Math.max(c.planned!.from, r.from) > 0);
      if (!overlaps) {
        windows.push({ name: c.planned.windowName, from: c.planned.from, to: c.planned.to });
      }
    }

    if (!hasDayLongRestraint && sd?.windows?.length) {
      for (const w of sd.windows) {
        if (windows.some((x) => x.from === w.from && x.to === w.to)) continue;
        windows.push({ name: windowNameFromReasons(w.reasonKeys), from: w.from, to: w.to });
      }
    }

    return {
      act: c.act,
      label: c.label,
      reason: c.reason,
      ...(c.planned ? { planned: c.planned } : {}),
      windows,
      caution,
      clear: windows.length > 0 && !hasDayLongRestraint,
    };
  });

  const r = ruling(row, personal, clock12);
  const closedNote = r.verdict === 'none' ? (r.suits ?? closedDayGuidance(r.by)) : null;

  return {
    items,
    askFocus: items.length === 0 && !weekFocus,
    closedNote,
  };
}

export async function dismissForYourDay(prisma: PrismaClient, userId: string, act: string): Promise<void> {
  const clean = typeof act === 'string' ? act.trim() : '';
  if (!userId || !clean || !scenarioById(clean)) return;
  const db = prisma as OptionalPrisma;
  if (!db.personFact?.upsert) return;

  let current = '';
  if (db.personFact.findUnique) {
    const row = await db.personFact
      .findUnique({ where: { user_id_key: { user_id: userId, key: 'happy.dismissed_acts' } } })
      .catch(() => null);
    current = row?.value ?? '';
  } else if (db.personFact.findMany) {
    const rows = await db.personFact.findMany({ where: { user_id: userId } }).catch(() => []);
    current = rows.find((r) => r.key === 'happy.dismissed_acts')?.value ?? '';
  }

  const list = current
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.includes(clean)) list.push(clean);
  const value = list.join(',').slice(0, 120);
  const now = new Date();
  await db.personFact
    .upsert({
      where: { user_id_key: { user_id: userId, key: 'happy.dismissed_acts' } },
      create: { user_id: userId, key: 'happy.dismissed_acts', value, source: 'tapped', confirmed_at: now },
      update: { value, source: 'tapped', confirmed_at: now, updated_at: now },
    })
    .catch(() => undefined);
}

export async function seedForYourDay(
  prisma: PrismaClient,
  userId: string,
  topic: WeekFocusTopic,
): Promise<void> {
  if (!userId || !WEEK_FOCUS_TOPICS.has(topic)) return;
  const db = prisma as OptionalPrisma;
  if (!db.personFact?.upsert) return;
  const now = new Date();
  await db.personFact
    .upsert({
      where: { user_id_key: { user_id: userId, key: 'happy.week_focus' } },
      create: { user_id: userId, key: 'happy.week_focus', value: topic, source: 'tapped', confirmed_at: now },
      update: { value: topic, source: 'tapped', confirmed_at: now, updated_at: now },
    })
    .catch(() => undefined);
}

export async function seedAndBuildForYourDay(
  prisma: PrismaClient,
  userId: string,
  topic: WeekFocusTopic,
  row: DayRow,
  personal?: PersonalDay,
): Promise<ForYourDayBlock> {
  await seedForYourDay(prisma, userId, topic);
  return buildForYourDay(prisma, userId, row.date, row, personal);
}
