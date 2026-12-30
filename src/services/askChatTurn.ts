/**
 * Shared validation and persistence for GraphQL `ask` and REST `/api/chat/ask-stream`.
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import type { ChatTurnResult } from './chatLlmService.js';
import { deriveChatTitleFromQuestion } from '../lib/chatTitle.js';
import type { ReadingRunRecord } from '../reading/run.js';
import { prismaJournalWriter } from '../reading/oracle/journal.js';
import type { ChartStatus } from './chartStatusService.js';
import { cardThreadFor } from '../reading/cardChat/thread.js';

const isMissingColumnError = (err: unknown): boolean => {
  const e = err as { code?: string; meta?: { code?: string } } | null;
  return e?.code === 'P2022' || e?.code === '42703' || e?.meta?.code === '42703';
};

function analyticsFieldsFor(r?: ReadingRunRecord, isCard?: boolean) {
  const intent = r?.intent;
  return {
    kundli_id: r?.kundliId ?? null,
    question_type: intent?.analyticsQuestionType ?? null,
    question_subtype: intent?.questionSubtype ?? null,
    routed_flow: intent?.flowRoute ?? r?.flow ?? null,
    clarify_outcome: intent?.clarifyOutcome ?? null,
    question_source: isCard ? 'card_chat' : intent?.questionSource ?? 'general_chat',
  };
}

/** Observability row for one reading. A failure here must never fail the chat turn. */
async function persistReadingRun(
  db: PrismaClient,
  userId: string,
  chatId: string,
  messageId: string,
  r: ReadingRunRecord,
  isCard = false,
): Promise<void> {
  const baseData = {
    id: r.runId,
    user_id: userId,
    chat_id: chatId,
    message_id: messageId,
    status: r.status,
    question: r.question,
    intent: r.intent as unknown as Prisma.InputJsonValue,
    facts_version: r.factsVersion,
    dossier_hash: r.dossierHash,
    transit_snapshot_id: r.transitSnapshotId,
    pack_hashes: r.packHashes as unknown as Prisma.InputJsonValue,
    findings: (r.findings ?? undefined) as Prisma.InputJsonValue | undefined,
    windows: (r.windows ?? undefined) as Prisma.InputJsonValue | undefined,
    agreement: (r.agreement ?? undefined) as Prisma.InputJsonValue | undefined,
    answer: r.answer,
    thinking: r.thinking,
    models: r.models as unknown as Prisma.InputJsonValue,
    usage: r.usage as unknown as Prisma.InputJsonValue,
    cost_usd: r.costUsd,
    timings_ms: r.timingsMs as unknown as Prisma.InputJsonValue,
    cache: r.cache as unknown as Prisma.InputJsonValue,
    dropped_claims: r.droppedClaims,
    errors: r.errors as unknown as Prisma.InputJsonValue,
    prompt_version: r.promptVersion,
    completed_at: new Date(),
  };
  try {
    await db.readingRun.create({
      data: {
        ...baseData,
        ...analyticsFieldsFor(r, isCard),
      } as Prisma.ReadingRunUncheckedCreateInput,
    });
  } catch (err) {
    if (isMissingColumnError(err)) {
      await db.readingRun.create({ data: baseData }).catch((e2) => {
        console.error(JSON.stringify({ msg: 'reading run persist failed', runId: r.runId, error: (e2 as Error).message.slice(0, 300) }));
      });
      return;
    }
    console.error(JSON.stringify({ msg: 'reading run persist failed', runId: r.runId, error: (err as Error).message.slice(0, 300) }));
  }
}

/** `chart` is set when the only thing in the way is a chart still being built: the client shows it instead of an error. */
export type AskPreconditionResult = { ok: true } | { ok: false; error: string; chart?: ChartStatus };

export async function validateAskForUser(
  db: PrismaClient,
  userId: string
): Promise<AskPreconditionResult> {
  const user = await db.auth.findUnique({
    where: { id: userId },
    select: { id: true, kundli_added: true },
  });
  if (!user) return { ok: false, error: 'User not found' };
  if (!user.kundli_added) {
    const healed = await (await import('./kundliQueueService.js')).ensureUserGateReady(db, userId);
    if (healed.kundli_added) return { ok: true };
    await (await import('./kundliSyncWorker.js')).resumeChartBuild(db, userId);
    const chart = await (await import('./chartStatusService.js')).getChartStatus(db, userId).catch(() => undefined);
    return {
      ok: false,
      error: 'Your chart is still being prepared. Chat will open as soon as it is ready.',
      ...(chart ? { chart } : {}),
    };
  }
  return { ok: true };
}

/**
 * Resolves or creates the active chat, saves the message and ChatLog (same rules as GraphQL `ask`).
 * @param clientDeliverySse - `true` when this turn used POST `/api/chat/ask-stream` (matches web `VITE_CHAT_STREAM` on); `false` for GraphQL `ask`.
 */
export async function persistAskTurn(
  db: PrismaClient,
  userId: string,
  chatId: string | null | undefined,
  question: string,
  chatResult: ChatTurnResult,
  clientDeliverySse: boolean,
  /**
   * docs/reading-engine/85 §4 step 5: a card-chat turn goes to the card's thread (`chats.card_ref`), created under the
   * board's category with the card's title, without deactivating the person's other chats.
   */
  opts: { card?: { cardRef: string; category: string; title: string; newThread?: boolean } } = {}
): Promise<{ chatId: string; messageId: string }> {
  // deny topics never keep the text (src/reading/policy/declined.ts)
  question = chatResult.storedQuestion ?? question;
  let chat: { id: string } | null = null;
  if (opts.card) {
    chat = { id: await cardThreadFor(db, userId, { chatId, ...opts.card }) };
  } else if (chatId?.trim()) {
    chat = await db.chat.findFirst({
      where: { id: chatId.trim(), user_id: userId },
      select: { id: true },
    });
  }
  if (!chat) {
    await db.chat.updateMany({
      where: { user_id: userId },
      data: { is_active: false },
    });
    chat = await db.chat.create({
      data: { user_id: userId, is_active: true },
      select: { id: true },
    });
  }
  const priorMessageCount = await db.message.count({
    where: { chat_id: chat.id },
  });
  const analytics = analyticsFieldsFor(chatResult.reading, Boolean(opts.card));
  let message: { id: string };
  try {
    message = await db.message.create({
      data: {
        chat_id: chat.id,
        question,
        ai_answer: chatResult.answerText,
        ...analytics,
      } as Prisma.MessageUncheckedCreateInput,
    });
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
    message = await db.message.create({
      data: {
        chat_id: chat.id,
        question,
        ai_answer: chatResult.answerText,
      },
    });
  }
  if (priorMessageCount === 0 && !opts.card) {
    const title = deriveChatTitleFromQuestion(question);
    if (title) {
      await db.chat.update({
        where: { id: chat.id },
        data: { name: title },
      });
    }
  }
  await db.chatLog.create({
    data: {
      chat_id: chat.id,
      message_id: message.id,
      request_payload: chatResult.requestPayload as Prisma.InputJsonValue,
      response_payload: chatResult.responsePayload as Prisma.InputJsonValue,
      client_delivery_sse: clientDeliverySse,
    },
  });
  if (chatResult.reading) await persistReadingRun(db, userId, chat.id, message.id, chatResult.reading, Boolean(opts.card));
  // the oracle flow's journal writes its agent responses only now, after the Oracle and validator; awaited, because a
  // Lambda freezes once the response is sent. It never throws.
  if (chatResult.reading?.journal) await chatResult.reading.journal.flush(prismaJournalWriter(db), { chatId: chat.id, messageId: message.id });
  return { chatId: chat.id, messageId: message.id };
}
