/**
 * HTTP surface of Lucky times / Happy Hours and first-party analytics (docs/reading-engine/49 §4.2, SPEC.md §2.3).
 * Lucky routes are mounted only when LUCKY_ENABLED=1; otherwise plain 404s. The analytics route is always mounted.
 */
import type express from 'express';
import type { PrismaClient } from '@prisma/client';
import type { RequireUser } from '../auth/requestAuth.js';
import { MAX_EVENTS_PER_CALL, recordEvents } from '../analytics/events.js';
import { questionGate, quotaBody } from '../billing/questionGate.js';
import { recordOutcome, saveBeginning } from '../reading/happyHours/beginnings.js';
import { resolveHappyHoursAiAccess } from '../reading/happyHours/copilot.js';
import {
  dismissForYourDay,
  seedAndBuildForYourDay,
  type WeekFocusTopic,
} from '../reading/happyHours/forYourDay.js';
import type { BeginningOutcome } from '../reading/happyHours/types.js';
import { askPanchang } from '../reading/luckyTimes/ask.js';
import { getDay, getMonth, hereOf, hinduToday, rowsFor } from '../reading/luckyTimes/panchangDay.js';
import { scenarioById } from '../reading/luckyTimes/scenarios.js';
import {
  addPick,
  getRange,
  getSetup,
  patchPick,
  personalDays,
  removePick,
  resolveBirthCertainty,
  resolveMoonBoundary,
  sanitizePersonalDay,
  setDevicePlace,
  setPlace,
  type EngineFetch,
  type LuckyDeps,
} from '../reading/luckyTimes/service.js';

export interface LuckyRouteDeps {
  prisma: PrismaClient;
  requireUser: RequireUser;
  /** default: LUCKY_ENABLED=1 */
  enabled?: boolean;
  engine?: EngineFetch | null;
  natalFor?: LuckyDeps['natalFor'];
  /** the chart's functional natures from the digest; null until the digest reader is wired (doc 54 §6) */
  functionalNatureOf?: LuckyDeps['functionalNatureOf'];
  /** the chart's running dasha lords from the activation calendar (doc 53 §4.6) */
  runningDashaLordsOf?: LuckyDeps['runningDashaLordsOf'];
  /** optional moon boundary checker for unknown birth time (WP1.3) */
  moonBoundaryFor?: LuckyDeps['moonBoundaryFor'];
  now?: () => Date;
}

export function isLuckyEnabled(): boolean {
  return process.env.LUCKY_ENABLED?.trim() === '1';
}

const VALID_OUTCOMES = new Set<Exclude<BeginningOutcome, 'pending'>>([
  'well',
  'not_as_hoped',
  'skipped',
  'opt_out',
]);
const VALID_TOPICS = new Set<WeekFocusTopic>(['work', 'purchase', 'journey', 'study', 'none']);

const noStore = (res: express.Response) => {
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
};

const fail = (res: express.Response, e: unknown) => {
  console.error('[lucky]', (e as Error).message);
  return res.status(500).json({ error: 'lucky_failed' });
};

function hasQuotaDelegates(prisma: PrismaClient): boolean {
  const p = prisma as unknown as { billingAccount?: unknown; questionUsage?: unknown } | null;
  return Boolean(p?.billingAccount && p?.questionUsage);
}

export function registerLuckyRoutes(app: express.Express, deps: LuckyRouteDeps): void {
  app.post('/api/analytics/events', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const events = (req.body as { events?: unknown })?.events;
    if (Array.isArray(events) && events.length > MAX_EVENTS_PER_CALL) {
      return res.status(400).json({ error: 'too_many_events', max: MAX_EVENTS_PER_CALL });
    }
    try {
      await recordEvents(deps.prisma, userId, (req.body as { session?: unknown })?.session, events);
      return res.status(204).end();
    } catch (e) {
      console.error('[analytics]', (e as Error).message);
      return res.status(204).end();
    }
  });

  if (!(deps.enabled ?? isLuckyEnabled())) return;
  const svc: LuckyDeps = {
    prisma: deps.prisma,
    engine: deps.engine ?? null,
    natalFor: deps.natalFor,
    functionalNatureOf: deps.functionalNatureOf ?? null,
    ...(deps.runningDashaLordsOf !== undefined ? { runningDashaLordsOf: deps.runningDashaLordsOf } : {}),
    ...(deps.moonBoundaryFor !== undefined ? { moonBoundaryFor: deps.moonBoundaryFor } : {}),
    now: deps.now,
  };

  app.get('/api/lucky/setup', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      const [setup, quotaStatus, aiAccess] = await Promise.all([
        getSetup(svc, userId),
        hasQuotaDelegates(deps.prisma)
          ? questionGate(deps.prisma, deps.now ? { now: deps.now } : undefined).getStatus(userId).catch(() => null)
          : Promise.resolve(null),
        resolveHappyHoursAiAccess(deps.prisma, userId, deps.now ? { now: deps.now } : undefined),
      ]);
      return res.json({
        ...setup,
        quota: quotaStatus ? { remaining: quotaStatus.remaining, limit: quotaStatus.limit } : null,
        aiEnabled: aiAccess.enabled,
      });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.put('/api/lucky/place', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const at = req.body as { lat?: unknown; lon?: unknown; tz?: unknown } | undefined;
    if (at?.lat !== undefined) {
      try {
        const name = await setDevicePlace(svc, userId, at);
        return name ? res.json({ place: name }) : res.status(400).json({ error: 'bad_location' });
      } catch (e) {
        return fail(res, e);
      }
    }
    const place = (req.body as { place?: unknown })?.place;
    if (typeof place !== 'string') return res.status(400).json({ error: 'unknown_place' });
    try {
      return (await setPlace(svc, userId, place)) ? res.status(204).end() : res.status(400).json({ error: 'unknown_place' });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.post('/api/lucky/picks', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const scenario = (req.body as { scenario?: unknown })?.scenario;
    if (typeof scenario !== 'string') return res.status(400).json({ error: 'unknown_scenario' });
    try {
      const r = await addPick(svc, userId, scenario);
      if (r.status === 'unknown') return res.status(400).json({ error: 'unknown_scenario' });
      if (r.status === 'exists') return res.status(409).json({ error: 'already_added' });
      return res.status(201).json(r.status === 'ok' ? { pick: r.pick } : {});
    } catch (e) {
      return fail(res, e);
    }
  });

  app.patch('/api/lucky/picks/:scenario', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      const r = await patchPick(svc, userId, req.params.scenario, (req.body ?? {}) as { shown?: unknown; answers?: unknown });
      if (r.status !== 'ok') return res.status(404).json({ error: 'not_found' });
      return res.json({ pick: r.pick });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.delete('/api/lucky/picks/:scenario', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      return (await removePick(svc, userId, req.params.scenario)) ? res.status(204).end() : res.status(404).json({ error: 'not_found' });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.get('/api/lucky/day', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      const r = await getDay(svc, userId, { date: req.query.date });
      return res.status(r.status === 'ok' ? 200 : r.status === 'no_place' ? 409 : 503).json(r.status === 'ok' ? r : { error: r.status });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.get('/api/lucky/month', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      const r = await getMonth(svc, userId, { from: req.query.from, days: req.query.days });
      return r.status === 'ok' ? res.json(r) : res.status(409).json({ error: r.status });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.post('/api/lucky/ask', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      const r = await askPanchang(svc, userId, (req.body ?? {}) as Record<string, unknown>);
      if (r.status === 'quota_exhausted') return res.status(402).json(quotaBody(r.usage));
      if (r.status === 'ok') return res.status(200).json(r);
      return res.status(r.status === 'no_place' ? 409 : r.status === 'empty' ? 400 : 503).json({ error: r.status });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.post('/api/lucky/beginnings', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const act = typeof raw.act === 'string' ? raw.act.trim() : '';
    const actLabel = typeof raw.actLabel === 'string' ? raw.actLabel.trim() : '';
    const date = typeof raw.date === 'string' ? raw.date.trim() : '';
    const fromMin = typeof raw.fromMin === 'number' ? raw.fromMin : typeof raw.from === 'number' ? raw.from : NaN;
    const toMin = typeof raw.toMin === 'number' ? raw.toMin : typeof raw.to === 'number' ? raw.to : NaN;
    const windowName = typeof raw.windowName === 'string' ? raw.windowName.trim() : '';

    if (
      !act ||
      !actLabel ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(fromMin) ||
      !Number.isFinite(toMin) ||
      toMin <= fromMin ||
      !windowName
    ) {
      return res.status(400).json({ error: 'invalid_input' });
    }

    try {
      const here = await hereOf(svc, userId);
      if (!here) return res.status(409).json({ error: 'no_place' });
      const [rows, natal, certainty] = await Promise.all([
        rowsFor(svc, userId, here, [date]),
        deps.natalFor ? deps.natalFor(userId).catch(() => null) : Promise.resolve(null),
        resolveBirthCertainty(svc.prisma, userId),
      ]);
      const dayRow = rows.get(date);
      if (!dayRow) return res.status(503).json({ error: 'not_ready' });
      let personal;
      if (natal) {
        const moonBoundary = await resolveMoonBoundary(svc, userId, certainty);
        const pMap = await personalDays(svc, userId, here.preset, [date], natal, { certainty, moonBoundary });
        personal = sanitizePersonalDay(pMap.get(date), certainty, moonBoundary);
      }
      const saved = await saveBeginning(
        svc.prisma,
        userId,
        { act, actLabel, date, fromMin, toMin, windowName },
        { dayRow, ...(personal ? { personal } : {}) },
      );
      if (!saved.ok) return res.status(400).json({ error: saved.error });
      return res.status(201).json({ id: saved.id, saved: true });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.patch('/api/lucky/beginnings/:id/outcome', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const outcome = (req.body as { outcome?: unknown })?.outcome;
    if (typeof outcome !== 'string' || !VALID_OUTCOMES.has(outcome as Exclude<BeginningOutcome, 'pending'>)) {
      return res.status(400).json({ error: 'invalid_outcome' });
    }
    try {
      const ok = await recordOutcome(svc.prisma, userId, req.params.id, outcome as Exclude<BeginningOutcome, 'pending'>);
      return ok ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'not_found' });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.post('/api/lucky/for-your-day/dismiss', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const act = typeof (req.body as { act?: unknown })?.act === 'string' ? (req.body as { act: string }).act.trim() : '';
    if (!act || !scenarioById(act)) {
      return res.status(400).json({ error: 'invalid_act' });
    }
    try {
      await dismissForYourDay(svc.prisma, userId, act);
      return res.status(204).end();
    } catch (e) {
      return fail(res, e);
    }
  });

  app.post('/api/lucky/for-your-day/seed', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const topic = (req.body as { topic?: unknown })?.topic;
    if (typeof topic !== 'string' || !VALID_TOPICS.has(topic as WeekFocusTopic)) {
      return res.status(400).json({ error: 'invalid_topic' });
    }
    try {
      const here = await hereOf(svc, userId);
      if (!here) return res.status(409).json({ error: 'no_place' });
      const now = await hinduToday(svc, userId, here);
      const row = (await rowsFor(svc, userId, here, [now.date])).get(now.date);
      if (!row) return res.status(503).json({ error: 'not_ready' });
      const [natal, certainty] = await Promise.all([
        deps.natalFor ? deps.natalFor(userId).catch(() => null) : Promise.resolve(null),
        resolveBirthCertainty(svc.prisma, userId),
      ]);
      const moonBoundary = await resolveMoonBoundary(svc, userId, certainty);
      const pMap = await personalDays(svc, userId, here.preset, [now.date], natal, { certainty, moonBoundary });
      const personal = sanitizePersonalDay(pMap.get(now.date), certainty, moonBoundary);
      const forYourDay = await seedAndBuildForYourDay(svc.prisma, userId, topic as WeekFocusTopic, row, personal);
      return res.status(200).json({ forYourDay });
    } catch (e) {
      return fail(res, e);
    }
  });

  app.get('/api/lucky/range', async (req, res) => {
    noStore(res);
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    try {
      const r = await getRange(svc, userId, { from: req.query.from as string | undefined, to: req.query.to as string | undefined });
      if (r.status === 'no_place') return res.status(409).json({ error: 'no_place' });
      return res.json(r);
    } catch (e) {
      return fail(res, e);
    }
  });
}
