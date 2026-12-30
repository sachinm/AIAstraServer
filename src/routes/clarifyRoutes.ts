/**
 * HTTP surface of the clarify agent (docs/reading-engine/17-clarify-agent.md §8).
 *
 *   POST /api/chat/ask-stream     { question, chatId?, clarify: true }  → SSE clarify | propose | (normal reading)
 *   POST /api/chat/answer         { runId, value, viaChip, tz? }        → JSON clarify | propose | declined
 *                                 (tz: browser IANA timezone, used with the "Where are you living now?" answer)
 *   POST /api/chat/confirm-stream { runId, chatId?, edits?, lat?, lon?, tz? } → SSE reading with the confirmed intent
 *                                 (a card's clarify run: the card's answer instead, see cardChatRoutes.ts)
 *                                 (lat/lon/tz: optional browser location where the question is asked, for the prashna;
 *                                 tz in hours or IANA; rounded to two decimals; absent -> the birth place)
 *
 * Clarifying happens only when the client says it can render the card (`clarify: true`), so older clients keep
 * today's behaviour. Every entry passes the declined-topics gate first (src/reading/policy/declined.ts).
 */
import type express from 'express';
import type { PrismaClient } from '@prisma/client';
import { getChatLlmProvider, isClarifyPrewarmLlmEnabled } from '../config/env.js';
import { isReadingEngineEnabled, readingFlow } from '../reading/config.js';
import { prewarmOracleReaders } from '../reading/oracle/prewarmReaders.js';
import { answerClarify, beginClarify, confirmAndBuildIntent, reviewClarify } from '../reading/clarify/service.js';
import { PrismaClarifyStore, type ClarifyStore } from '../reading/clarify/store.js';
import { prewarmNatalLayers, prewarmWithCap } from '../reading/clarify/prewarm.js';
import { chatWithConfiguredProvider } from '../services/chatLlmService.js';
import { persistAskTurn, validateAskForUser } from '../services/askChatTurn.js';
import { partsFromEvent, questionGate, quotaBody, wasDeclined, type QuestionTicket } from '../billing/questionGate.js';
import { logChatProviderError, publicCodeFromChatProviderError, publicMessageFromChatProviderError } from '../services/publicChatError.js';
import { normalizeTimeZone, type UserLocationStore } from '../services/userLocation.js';
import { parseClientPlace } from '../reading/chartData/place.js';
import { randomUUID } from 'node:crypto';
import { withRunTrace } from '../reading/metrics/trace.js';
import type { RequireUser } from '../auth/requestAuth.js';
import { SSE_CACHE_CONTROL } from '../lib/noStore.js';
import { handleCardConfirm, type CardChatRouteDeps } from './cardChatRoutes.js';

/** The longest `POST /api/chat/prewarm` holds its request. */
const ORACLE_PREWARM_CAP_MS = 6_000;

export interface ClarifyRouteDeps {
  prisma: PrismaClient;
  /** writes the 401 itself and returns null (src/auth/requestAuth.ts) */
  requireUser: RequireUser;
  store?: ClarifyStore;
  /** where the current location is kept (defaults to the `user_current_location` table) */
  locationStore?: UserLocationStore;
  /** docs/reading-engine/85: test seams of a card's clarify run answered on confirm-stream (the card chat's own) */
  card?: Omit<CardChatRouteDeps, 'prisma' | 'requireUser'>;
}

/** Opens an SSE response with the same headers and keep-alive pings as ask-stream. */
export function openSse(req: express.Request, res: express.Response): { write: (obj: unknown) => void; end: () => void } {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', SSE_CACHE_CONTROL);
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.status(200);
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
  req.socket?.setNoDelay?.(true);
  const flush = () => (res as express.Response & { flush?: () => void }).flush?.();
  const write = (obj: unknown) => {
    res.write(`data: ${JSON.stringify(obj)}\n\n`);
    flush();
  };
  const ping = setInterval(() => {
    try {
      res.write(': ping\n\n');
      flush();
    } catch {
      /* client gone */
    }
  }, Math.max(5000, Math.min(60_000, Number(process.env.CHAT_SSE_PING_MS) || 12_000)));
  return {
    write,
    end: () => {
      clearInterval(ping);
      res.end();
    },
  };
}

export function clarifyAvailable(): boolean {
  return getChatLlmProvider() === 'gemini' && isReadingEngineEnabled();
}

/**
 * Called by ask-stream when the client sent `clarify: true`. Returns true when it answered the request itself
 * (a clarify or propose event was sent and the stream closed); false when the reading should run as usual.
 */
export async function clarifyOnAsk(deps: ClarifyRouteDeps, userId: string, question: string, sse: { write: (o: unknown) => void }): Promise<boolean> {
  if (!clarifyAvailable()) return false;
  const store = deps.store ?? new PrismaClarifyStore(deps.prisma);
  // no question on this trace: declined topics are decided inside the clarifier and must not keep their text
  const r = await withRunTrace(
    deps.prisma,
    { runId: randomUUID(), userId, kind: 'clarify', flow: 'clarify' },
    () => beginClarify(deps.prisma, store, userId, question, deps.locationStore ? { locationStore: deps.locationStore } : {}),
    (out) => ({ status: 'done', clarifyRunId: out.runId ?? null })
  );
  // declined topics fall through: the chat path answers them with the fixed reply and stores them correctly
  if (r.declined || !r.event) return false;
  sse.write({ type: 'start' });
  sse.write(r.event);
  sse.write({ type: 'done', status: 'clarifying', runId: r.runId, ms: r.ms });
  // Track B speculative LLM prewarm is opt-in (CLARIFY_PREWARM_LLM=1) so abandoned clarify turns do not waste model spend
  if (isClarifyPrewarmLlmEnabled()) {
    await withRunTrace(deps.prisma, { runId: randomUUID(), userId, kind: 'prewarm', flow: readingFlow(), clarifyRunId: r.runId }, () =>
      prewarmWithCap(readingFlow() === 'oracle' ? prewarmOracleReaders(deps.prisma, userId, r.state, r.runId) : prewarmNatalLayers(deps.prisma, userId, r.state))
    );
  }
  return true;
}

export function registerClarifyRoutes(app: express.Express, deps: ClarifyRouteDeps): void {
  const store = (): ClarifyStore => deps.store ?? new PrismaClarifyStore(deps.prisma);

  /**
   * Non-blocking single-turn Clarify review (docs/reading-engine/98).
   * Never reserves or deducts a question credit; fails open to `proceed` on any model timeout/error.
   */
  app.post('/api/chat/clarify-review', async (req, res) => {
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    const { question } = req.body as { question?: unknown };
    if (typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'question is required' });
    }
    const pre = await validateAskForUser(deps.prisma, userId);
    if (!pre.ok) {
      return res.status(pre.chart ? 409 : 400).json({ error: pre.error, ...(pre.chart ? { code: 'chart_not_ready', chart: pre.chart } : {}) });
    }
    const gate = questionGate(deps.prisma);
    const allowed = await gate.check(userId);
    if (!allowed.ok) return res.status(402).json(quotaBody(allowed.usage));
    if (!clarifyAvailable()) {
      return res.json({ action: 'proceed', runId: '', reason: 'clarify_unavailable', detected: { bucket: 'unknown', timeDirection: 'unspecified', isTechnicalAstrology: false }, ms: 0 });
    }
    try {
      const out = await withRunTrace(
        deps.prisma,
        { runId: randomUUID(), userId, kind: 'clarify', flow: 'clarify' },
        () => reviewClarify(deps.prisma, store(), userId, question.trim(), deps.locationStore ? { locationStore: deps.locationStore } : {}),
        (r) => ({ status: 'done', clarifyRunId: r.runId || null }),
      );
      if (out.action === 'declined') {
        return res.json({
          action: 'declined',
          category: out.declined.category,
          reply: out.declined.reply,
          questionType: out.questionType,
          flowRoute: out.flowRoute,
          ms: out.ms,
        });
      }
      if (out.action === 'safety_gate') {
        return res.json({
          action: 'safety_gate',
          runId: out.runId,
          criterion: out.criterion,
          question: out.question,
          chips: out.chips,
          questionType: out.questionType,
          flowRoute: out.flowRoute,
          ms: out.ms,
        });
      }
      if (out.action === 'suggest') {
        return res.json({
          action: 'suggest',
          runId: out.runId,
          reason: out.reason,
          urgency: out.urgency,
          synthesizedIntent: out.synthesizedIntent,
          questionType: out.questionType,
          questionSubtype: out.questionSubtype,
          flowRoute: out.flowRoute,
          selectedTechniques: out.selectedTechniques,
          lookupSlices: out.lookupSlices,
          reflection: out.reflection,
          confirmPrompt: out.confirmPrompt,
          decomposedQuestions: out.decomposedQuestions,
          questions: out.questions,
          suggestion: out.suggestion,
          chips: out.chips,
          detected: out.detected,
          ms: out.ms,
        });
      }
      return res.json({
        action: 'proceed',
        runId: out.runId,
        reason: out.reason,
        urgency: out.urgency,
        ...(out.ackLine ? { ackLine: out.ackLine } : {}),
        synthesizedIntent: out.synthesizedIntent,
        questionType: out.questionType,
        questionSubtype: out.questionSubtype,
        flowRoute: out.flowRoute,
        selectedTechniques: out.selectedTechniques,
        lookupSlices: out.lookupSlices,
        decomposedQuestions: out.decomposedQuestions,
        detected: out.detected,
        ms: out.ms,
      });
    } catch (e) {
      logChatProviderError('clarify-review', e);
      // Fail open so a clarifier error never blocks a reading
      return res.json({ action: 'proceed', runId: '', reason: 'review_error_fail_open', detected: { bucket: 'unknown', timeDirection: 'unspecified', isTechnicalAstrology: false }, ms: 0 });
    }
  });

  app.post('/api/chat/answer', async (req, res) => {
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const { runId, value, viaChip, tz, skipAll } = req.body as {
      runId?: string;
      value?: string;
      viaChip?: boolean;
      tz?: unknown;
      skipAll?: boolean;
    };
    if (!runId || (skipAll !== true && (typeof value !== 'string' || !value.trim()))) {
      return res.status(400).json({ error: 'runId and value are required' });
    }
    try {
      // tz: the browser's IANA timezone, sent with the "Where are you living now?" answer (validated before storing)
      const r = await withRunTrace(deps.prisma, { runId: randomUUID(), userId, kind: 'clarify', flow: 'clarify', clarifyRunId: runId }, () =>
        answerClarify(deps.prisma, store(), userId, runId, typeof value === 'string' ? value : 'skip', viaChip === true, {
          tz: normalizeTimeZone(tz),
          skipAll: skipAll === true,
          ...(deps.locationStore ? { locationStore: deps.locationStore } : {}),
        })
      );
      if ('error' in r) return res.status(r.error === 'not_found' ? 404 : 409).json({ error: r.error });
      if (r.declined) return res.json({ type: 'declined', runId, category: r.declined.category, reply: r.declined.reply });
      return res.json(r.event ?? { type: 'ready', runId, skippedAll: r.state.skipAll === true });
    } catch (e) {
      logChatProviderError('clarify-answer', e);
      return res.status(500).json({ error: 'clarify_failed' });
    }
  });

  /**
   * Runs the readers for a clarify run whose answers are in (doc 39 §4.3). A request of its own, so a Lambda stays alive for
   * it. The web sends it without waiting when a `propose` event arrives. Safe to call twice and harmless to skip.
   */
  app.post('/api/chat/prewarm', async (req, res) => {
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const { runId } = req.body as { runId?: string };
    if (!runId) return res.status(400).json({ error: 'runId is required' });
    const state = await store().get(userId, runId);
    if (!state) return res.status(404).json({ error: 'not_found' });
    if (readingFlow() !== 'oracle') return res.json({ ran: [], cached: [], skipped: [] });
    const report = await withRunTrace(deps.prisma, { runId: randomUUID(), userId, kind: 'prewarm', flow: 'oracle', clarifyRunId: runId }, () =>
      Promise.race([prewarmOracleReaders(deps.prisma, userId, state, runId), new Promise<null>((r) => setTimeout(() => r(null), ORACLE_PREWARM_CAP_MS))])
    );
    return res.json(report ? { ran: report.ran, cached: report.cached, skipped: report.skipped } : { ran: [], cached: [], skipped: ['time_cap'] });
  });

  app.post('/api/chat/confirm-stream', async (req, res) => {
    const userId = await deps.requireUser(req, res);
    if (!userId) return;
    const { runId, chatId, edits, skip, skipAll } = req.body as {
      runId?: string;
      chatId?: string | null;
      edits?: { horizon?: string; bucket?: string };
      skip?: boolean;
      skipAll?: boolean;
    };
    if (!runId) return res.status(400).json({ error: 'runId is required' });
    // a card's first question (docs/reading-engine/85): the card's answer, under the send's own cardchat key
    const pending = await store().get(userId, runId).catch(() => null);
    if (pending?.cardChat) {
      const card = deps.card ?? {};
      return handleCardConfirm(
        { prisma: deps.prisma, requireUser: deps.requireUser, ...card, clarify: { store: store(), ...(deps.locationStore ? { locationStore: deps.locationStore } : {}), ...(card.clarify ?? {}) } },
        req,
        res,
        userId,
        runId,
      );
    }
    const pre = await validateAskForUser(deps.prisma, userId);
    if (!pre.ok) return res.status(pre.chart ? 409 : 400).json({ error: pre.error, ...(pre.chart ? { code: 'chart_not_ready', chart: pre.chart } : {}) });
    const gate = questionGate(deps.prisma);
    const allowed = await gate.check(userId);
    if (!allowed.ok) return res.status(402).json(quotaBody(allowed.usage));
    const c = await confirmAndBuildIntent(store(), userId, runId, {
      ...(edits ?? {}),
      ...(skip === true ? { skip: true } : {}),
      ...(skipAll === true ? { skipAll: true } : {}),
    });
    if ('error' in c) return res.status(c.error === 'not_found' ? 404 : 409).json({ error: c.error });
    // where the question is asked (optional browser location, rounded to two decimals); absent -> the birth place
    const questionPlace = parseClientPlace(req.body);
    if (c.intent && questionPlace) c.intent.questionPlace = questionPlace;
    const sse = openSse(req, res);
    let ticket: QuestionTicket | null = null;
    try {
      sse.write({ type: 'start' });
      if (!c.intent) {
        // an edit re-proposes
        if (c.event) sse.write(c.event);
        sse.write({ type: 'done', status: 'clarifying', runId });
        return;
      }
      const held = await gate.reserve(userId, { key: `clarify:${runId}` });
      if (!held.ok) {
        sse.write({ type: 'error', code: 'quota_exhausted', usage: held.usage, message: 'Question limit reached' });
        return;
      }
      ticket = held.ticket;
      const usageNow = await gate.getStatus(userId);
      if (usageNow) sse.write({ type: 'usage', usage: usageNow });
      let openParts: string[] = [];
      const result = await chatWithConfiguredProvider(deps.prisma, userId, c.state.question, {
        intent: c.intent,
        clarifyRunId: runId,
        childAgeConfirmed: c.state.childAge === 'adult',
        onDelta: (delta) => {
          if (delta) sse.write({ type: 'token', delta });
        },
        onEvent: (event) => {
          openParts = partsFromEvent(event) ?? openParts;
          sse.write(event);
        },
      });
      const { chatId: finalChatId, messageId } = await persistAskTurn(deps.prisma, userId, chatId ?? null, c.state.question, result, true);
      if (wasDeclined(result)) await gate.release(ticket);
      else await gate.commit(ticket, { chatId: finalChatId, messageId, openParts });
      const usage = await gate.getStatus(userId);
      sse.write({ type: 'done', chatId: finalChatId, answer: result.answerText, clarifyRunId: runId, ...(result.reading ? { runId: result.reading.runId } : {}), ...(usage ? { usage } : {}) });
    } catch (e) {
      logChatProviderError('confirm-stream', e);
      if (ticket) await gate.release(ticket);
      const usage = await gate.getStatus(userId);
      const code = publicCodeFromChatProviderError(e);
      sse.write({ type: 'error', message: publicMessageFromChatProviderError(e), ...(code ? { code } : {}), ...(usage ? { usage } : {}) });
    } finally {
      sse.end();
    }
  });
}
