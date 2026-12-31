/**
 * Clarify service: the glue between the HTTP endpoints, the classifier, the state machine, the store and the reading.
 *
 * Track B of file 13 starts here: the user's dossier and transit chart are loaded (and cached in process) the moment
 * the question arrives, while the clarifier talks to the user. The headline card for chart-aware questions is read
 * from that load with a short budget, so a slow database never delays the first question.
 */
import type { PrismaClient } from '@prisma/client';
import {
  getClarifyReviewRateLimit,
  isClarifyUrgencyBypassEnabled,
  isReadingPersonGateEnabled,
} from '../../config/env.js';
import { classifyRules, classifierThreshold, type ClassifierResult, type Slots } from '../buckets/classifier.js';
import { BUCKETS, isBucketId, type BucketId } from '../buckets/taxonomy.js';
import { startPrefetch } from '../data/store.js';
import { runIntake, clarifyTextFor, humanDate, siblingFocusPoint, siblingMention } from '../nodes/intake.js';
import { birthPlaceFor, PrismaUserLocationStore, type LocationLookup, type UserLocationStore } from '../../services/userLocation.js';
import type { Intent, Usage } from '../types.js';
import { horizonRange, type SubjectId } from '../packs/frames.js';
import {
  absorbAnswer,
  applyDefaults,
  assumptionText,
  childAgeAsk,
  clarifyMode,
  confirmClarify,
  openCriteria,
  parseHorizonValue,
  parseSibling,
  propose,
  startClarify,
  type Ask,
  type ClarifyCardRef,
  type ClarifyMode,
  type ClarifyState,
  type HeadlineCard,
} from './machine.js';
import {
  judgePrashna,
  planAiClarifyTurn,
  resolveFreeText,
  reviewQuestionWithModel,
  type ClarifyPurposeQuestion,
  type ClarifySuggestionChip,
  type DecomposedSubQuestion,
} from './planner.js';
import {
  detectUtilityQuery,
  inferQuestionRoutingBaseline,
  isClarifyFlowRoute,
  isLookupSlice,
  isQuestionType,
  isRoutableTechnique,
  type ClarifyFlowRoute,
  type ClarifyOutcome,
  type LookupSlice,
  type QuestionSource,
  type QuestionType,
  type RoutableChatTechnique,
} from './questionTypes.js';
import type { ClarifyClientContextV2, ClarifyUrgency } from './types.js';
import { detectUrgency, isSkipAllReply } from './urgency.js';
import { clarifyModelConfig } from '../llm/bedrock.js';
import type { ClarifyStore } from './store.js';
import { guidanceFor } from '../coach/content.js';
import { BUILTIN_TOPICS, declinedFor, loadDeclinedTopics, userRoleOf, type DeclinedTopic } from '../policy/declined.js';
import { roleCan } from '../../auth/roles.js';
import { loadAgentPrompts } from '../prompts/registry.js';
import { inferRealWant } from './realWant.js';
import { confirmedFacts } from '../../profile/facts.js';
import { withAgentRun } from '../../agents/registry.js';
import { EMPTY_PERSON, personForModel, type PersonForModel } from '../person/modelContext.js';

export const CARD_BUDGET_MS = 300;

export type ClarifyEvent =
  | { type: 'clarify'; runId: string; criterion: Ask['criterion']; question: string; chips: Ask['chips']; allowFreeText: boolean; turn: number; understanding: string; guidance?: string }
  | { type: 'propose'; runId: string; exactQuery: string; assumed: string | null; slots: ClarifyState['slots'] };

export interface ClarifyStepResult {
  runId: string;
  state: ClarifyState;
  /** null when no interaction is needed (READY): the caller reads straight away */
  event: ClarifyEvent | null;
  usage: Usage[];
  ms: number;
  /** Set when the question or answer is a topic the app does not discuss: show `declined.reply`, nothing else */
  declined?: DeclinedTopic;
}

async function headlineCard(
  prisma: PrismaClient,
  userId: string,
  asOf: string,
): Promise<{ card: HeadlineCard | null; kundliId: string | null }> {
  const load = startPrefetch(prisma, userId, { asOf });
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), CARD_BUDGET_MS));
  const data = await Promise.race([load, timeout]);
  const kundliId = data?.kundliId ?? null;
  const cur = data?.dossier?.dasha?.vimshottari?.current;
  if (!cur) return { card: null, kundliId };
  return { card: { md: cur.md, ad: cur.ad, pd: cur.pd, adEnd: cur.ad_end }, kundliId };
}

function understandingLine(s: ClarifyState): string {
  return s.bucket === 'unknown' ? 'I could not tell which area of life this is about.' : `You are asking about ${BUCKETS[s.bucket].displayName.toLowerCase()}.`;
}

async function eventFor(
  runId: string,
  s: ClarifyState,
  usage: Usage[],
  prisma?: PrismaClient | null,
  store?: ClarifyStore,
  userId?: string,
  kundliId?: string | null,
  person?: PersonForModel,
): Promise<{ event: ClarifyEvent | null; state: ClarifyState }> {
  if (s.status === 'ASKING' && s.pending) {
    const owner = userId ? { userId, ...(kundliId ? { kundliId } : {}) } : undefined;
    const planned = await planAiClarifyTurn(s, prisma, owner, person);
    const ask = planned.ask ?? s.pending;
    if (planned.usage) usage.push(planned.usage);
    if (store && userId && planned.state !== s) {
      await store.save(userId, runId, planned.state).catch(() => {});
    }
    // a question with no life area also gets one line on how to ask (coach/content.ts)
    const guide = ask.criterion === 'bucket' ? guidanceFor(s.bucket, s.bucket === 'unknown' ? 'no_subject' : null) : null;
    return {
      state: planned.state,
      event: {
        type: 'clarify',
        runId,
        criterion: ask.criterion,
        question: ask.question,
        chips: ask.chips,
        allowFreeText: ask.allowFreeText,
        turn: planned.state.turns.length,
        understanding: understandingLine(planned.state),
        ...(guide ? { guidance: guide.text } : {}),
      },
    };
  }
  if (s.status === 'PROPOSED' && s.exactQuery) {
    return {
      state: s,
      event: { type: 'propose', runId, exactQuery: s.exactQuery, assumed: assumptionText(s), slots: s.slots },
    };
  }
  return { state: s, event: null };
}

/**
 * Users whose location answer could not be stored in this process (store failed after a working read). They are not
 * asked again here, so a broken store never turns into the same question on every timing question.
 */
const locationUnsaved = new Set<string>();

/** For tests. */
export function clearLocationMemo(): void {
  locationUnsaved.clear();
}

/**
 * docs/techniques/13 §2.4: with READING_PERSON_GATE on, the person Clarify's model reads comes from the gate (role
 * `clarify`; no place, no birth time); a failed read sends nothing personal. Off: undefined, and every prompt is today's.
 */
async function gatedPerson(prisma: PrismaClient | null, userId: string, asOf: string): Promise<PersonForModel | undefined> {
  if (!isReadingPersonGateEnabled()) return undefined;
  if (!prisma) return { ...EMPTY_PERSON, lines: [], fieldsSent: [] };
  return personForModel(prisma, { userId }, 'clarify', { asOf });
}

async function lookupLocation(store: UserLocationStore, userId: string): Promise<LocationLookup> {
  try {
    return await store.get(userId);
  } catch {
    return { status: 'unavailable' };
  }
}

export interface ClarifyLocationOptions {
  /** where the current location lives (defaults to the `user_current_location` table) */
  locationStore?: UserLocationStore;
}

/**
 * What a card already says about a question asked on it (docs/reading-engine/85 §4 step 2): its life area (one of the
 * board's buckets; the question's own bucket when it is one of them), the period on screen, and the card as the
 * sub-area. Pre-filled, so the clarifier asks only for a fact the card cannot know.
 */
export interface ClarifySeed {
  /** the board's buckets, the default first */
  buckets: readonly BucketId[];
  horizon: NonNullable<Slots['horizon']>;
  /** the card itself as the sub-area, when the question names none */
  subBucket: NonNullable<Slots['sub_bucket']>;
  cardChat: ClarifyCardRef;
}

/** The rules' classification with the card's subject and period filled in: nothing about them is left missing. */
export function seedClassification(c: ClassifierResult, seed: ClarifySeed): ClassifierResult {
  const bucket = seed.buckets.includes(c.bucket) ? c.bucket : (seed.buckets[0] ?? c.bucket);
  const sameBucket = bucket === c.bucket;
  const slots: Slots = { ...c.slots, horizon: seed.horizon, sub_bucket: (sameBucket ? c.slots.sub_bucket : undefined) ?? seed.subBucket };
  return {
    ...c,
    bucket,
    subBucket: sameBucket ? c.subBucket : null,
    alsoBuckets: [],
    confidence: 1,
    slots,
    missing: [],
    // a question with no life area of its own ("what does this mean?") has the card's
    unanswerable: c.unanswerable === 'no_subject' ? null : c.unanswerable,
  };
}

/** Question arrives: classify (rules), prewarm data, decide whether to ask. */
export async function beginClarify(
  prisma: PrismaClient,
  store: ClarifyStore,
  userId: string,
  question: string,
  opts: { asOf?: string; mode?: ClarifyMode; seed?: ClarifySeed; userRole?: string | null } & ClarifyLocationOptions = {},
): Promise<ClarifyStepResult> {
  const t0 = Date.now();
  const asOf = opts.asOf ?? new Date().toISOString().slice(0, 10);
  const mode = opts.mode ?? clarifyMode();
  // the gate runs before the classifier, the data load and any model
  const declined = await declinedFor(prisma, userId, question, { role: opts.userRole });
  // a question about the person's own child with no stated age: confirm 18+ first (file 18), unless clarifying is off
  const needsChildAge = declined?.id === 'child_age_unconfirmed' && mode !== 'never';
  if (declined && !needsChildAge) return { runId: '', state: startClarify('', asOf, classifyRules('', asOf), { mode: 'never', threshold: 1 }), event: null, usage: [], ms: Date.now() - t0, declined };
  const seed = opts.seed ?? null;
  const cls = seed ? seedClassification(classifyRules(question, asOf), seed) : classifyRules(question, asOf);
  const needsCard = !seed && mode !== 'never' && cls.missing.includes('horizon');
  // the stored current location is read alongside the card (own short budget; a missing table reads as unavailable)
  const locStore = opts.locationStore ?? new PrismaUserLocationStore(prisma);
  const [cardRes, loc, facts, person] = await Promise.all([
    needsCard
      ? headlineCard(prisma, userId, asOf)
      : // a card's answer reads the stored card, not the reading data: nothing to prefetch for it
        seed
        ? Promise.resolve({ card: null, kundliId: null })
        : (startPrefetch(prisma, userId, { asOf }), Promise.resolve({ card: null, kundliId: null })),
    mode !== 'never' ? lookupLocation(locStore, userId) : Promise.resolve<LocationLookup>({ status: 'unavailable' }),
    mode !== 'never' ? confirmedFacts(prisma, userId).catch(() => ({})) : Promise.resolve<Record<string, string>>({}),
    gatedPerson(prisma, userId, asOf),
  ]);
  const card = cardRes.card;
  const kundliId = cardRes.kundliId;
  // timing is stated in local terms: ask once where the person lives, only when the answer can be kept
  const needsLocation = cls.questionKind === 'timing' && loc.status === 'none' && !locationUnsaved.has(userId);
  const birthPlace = needsLocation ? await birthPlaceFor(prisma, userId) : null;
  const location = loc.status === 'found' ? loc.location : null;
  const initialState = startClarify(question, asOf, cls, {
    mode,
    threshold: classifierThreshold(),
    card,
    needsChildAge,
    location,
    needsLocation,
    birthPlace,
    facts,
    ...(seed ? { cardChat: seed.cardChat } : {}),
  });
  const runId = await store.create(userId, initialState);
  const usage: Usage[] = [];
  void loadAgentPrompts(prisma);
  const { event, state } = await withAgentRun(
    prisma,
    'reading.clarify',
    {
      userId,
      ...(kundliId ? { kundliId } : {}),
      technique: 'general.clarify',
      task: 'clarify-begin',
      input: { bucket: initialState.bucket, mode, knownFactsCount: Object.keys(facts).length, ...(seed ? { card: `${seed.cardChat.board}.${seed.cardChat.id}` } : {}), ...(person ? { fieldsSent: person.fieldsSent } : {}) },
    },
    async () => {
      const res = await eventFor(runId, initialState, usage, prisma, store, userId, kundliId, person);
      const u = usage[0];
      return {
        value: res,
        ...(u?.model ? { model: u.model } : {}),
        ...(u
          ? {
              usage: {
                promptTokens: u.promptTokens,
                cachedTokens: u.cachedTokens,
                outputTokens: u.outputTokens,
                thoughtTokens: u.thoughtTokens,
              },
            }
          : {}),
        output: {
          status: res.state.status,
          turnsCount: res.state.turns.length,
          pendingCriterion: res.state.pending?.criterion ?? null,
          driver: res.state.driver ?? 'rules',
        },
      };
    },
  );
  return { runId, state, event, usage, ms: Date.now() - t0 };
}

/** The user tapped a chip, typed an answer, or clicked Skip All on Q1 (skips entire remaining set). */
export async function answerClarify(
  prisma: PrismaClient,
  store: ClarifyStore,
  userId: string,
  runId: string,
  value: string,
  viaChip: boolean,
  opts: { tz?: string | null; skipAll?: boolean } & ClarifyLocationOptions = {},
): Promise<ClarifyStepResult | { error: 'not_found' | 'not_asking' | 'abandoned' }> {
  const t0 = Date.now();
  const s = await store.get(userId, runId);
  if (!s) return { error: 'not_found' };
  if (s.status === 'ABANDONED') return { error: 'abandoned' };
  if (s.status !== 'ASKING' || !s.pending) return { error: 'not_asking' };

  // One-click or typed "skip all" on Q1 immediately skips ALL remaining questions (never prompts Q2/Q3),
  // except on the non-dismissible child_age safety gate.
  if (s.pending.criterion !== 'child_age' && (opts.skipAll === true || (!viaChip && isSkipAllReply(value)))) {
    const open = openCriteria(s, s.bucket === 'unknown' ? 0.2 : 0.9, classifierThreshold());
    const defaulted = open.length ? applyDefaults(s, open) : s;
    const skipped: ClarifyState = {
      ...defaulted,
      status: 'READY',
      pending: null,
      dismissed: true,
      skipAll: true,
      clarifyOutcome: 'suggested_skipped_all',
      updatedAt: Date.now(),
    };
    await store.save(userId, runId, skipped);
    return { runId, state: skipped, event: null, usage: [], ms: Date.now() - t0 };
  }
  // typed answers pass the same gate as questions; a declined answer ends the conversation and is not stored
  if (!viaChip) {
    const declined = await declinedFor(prisma, userId, value);
    if (declined) {
      const ended: ClarifyState = { ...s, status: 'ABANDONED', pending: null, updatedAt: Date.now() };
      await store.save(userId, runId, ended);
      return { runId, state: ended, event: null, usage: [], ms: Date.now() - t0, declined };
    }
  }
  const usage: Usage[] = [];
  const tz = opts.tz ?? null;
  const person = await gatedPerson(prisma, userId, s.asOf);
  let next = absorbAnswer(s, value, { viaChip, threshold: classifierThreshold(), tz });
  // the rules could not read the free text: let the model map it to a closed value, then apply that as a chip
  const last = next.turns[next.turns.length - 1];
  const lastAnswered = next.turns.find((t) => t.answer && t.ask.criterion === s.pending!.criterion && t.answer.value === value.slice(0, 300));
  if (!viaChip && lastAnswered && lastAnswered.answer && !lastAnswered.answer.resolved) {
    const r = await resolveFreeText(s, s.pending.criterion, value, prisma, { userId }, person);
    if (r.usage) usage.push(r.usage);
    if (r.value) next = absorbAnswer(s, r.value, { viaChip: true, threshold: classifierThreshold(), tz });
  }
  void last;
  // the person said where they live: keep it for every later reading (a failed write never breaks this one)
  if (next.locationAnswered && !s.locationAnswered && next.location) {
    const locStore = opts.locationStore ?? new PrismaUserLocationStore(prisma);
    const saved = await locStore.save(userId, next.location).catch(() => false);
    if (!saved) locationUnsaved.add(userId);
  }
  await store.save(userId, runId, next);
  if (next.childAge === 'minor') {
    const topics = await loadDeclinedTopics(null);
    return { runId, state: next, event: null, usage, ms: Date.now() - t0, declined: topics.find((x) => x.id === 'minors') };
  }
  const { event, state: finalState } = await withAgentRun(
    prisma,
    'reading.clarify',
    {
      userId,
      technique: 'general.clarify',
      task: 'clarify-answer',
      input: { bucket: next.bucket, criterion: s.pending.criterion, viaChip: viaChip ? 1 : 0, ...(person ? { fieldsSent: person.fieldsSent } : {}) },
    },
    async () => {
      const res = await eventFor(runId, next, usage, prisma, store, userId, undefined, person);
      const u = usage[usage.length - 1];
      return {
        value: res,
        ...(u?.model ? { model: u.model } : {}),
        ...(u
          ? {
              usage: {
                promptTokens: u.promptTokens,
                cachedTokens: u.cachedTokens,
                outputTokens: u.outputTokens,
                thoughtTokens: u.thoughtTokens,
              },
            }
          : {}),
        output: {
          status: res.state.status,
          turnsCount: res.state.turns.length,
          pendingCriterion: res.state.pending?.criterion ?? null,
          driver: res.state.driver ?? 'rules',
        },
      };
    },
  );
  return { runId, state: finalState, event, usage, ms: Date.now() - t0 };
}

/** The user confirmed the exact query (or edited/skipped it). Returns the intent the reading must use. */
export async function confirmAndBuildIntent(
  store: ClarifyStore,
  userId: string,
  runId: string,
  edits: { horizon?: string; bucket?: string; skip?: boolean; skipAll?: boolean } = {},
): Promise<{ state: ClarifyState; intent: Intent | null; event: ClarifyEvent | null } | { error: 'not_found' | 'abandoned' | 'not_ready' }> {
  const s = await store.get(userId, runId);
  if (!s) return { error: 'not_found' };
  if (s.status === 'ABANDONED') return { error: 'abandoned' };
  const skipRequested = edits.skip === true || edits.skipAll === true;
  // Allow 1-click "Skip all & ask as is" from ASKING in legacy/CardChat (except non-dismissible child_age gate)
  let base = s;
  if (skipRequested && s.status === 'ASKING') {
    if (s.pending?.criterion === 'child_age') return { error: 'not_ready' };
    const open = openCriteria(s, s.bucket === 'unknown' ? 0.2 : 0.9, classifierThreshold());
    base = { ...propose(applyDefaults(s, open), Date.now()), dismissed: true, skipAll: true, clarifyOutcome: 'suggested_skipped_all' };
  }
  if (base.status !== 'PROPOSED' && base.status !== 'READY' && base.status !== 'CONFIRMED') return { error: 'not_ready' };
  let next = base.status === 'CONFIRMED' ? base : confirmClarify(base, { horizon: edits.horizon, bucket: edits.bucket });
  if (skipRequested) next = { ...next, dismissed: true, skipAll: true, clarifyOutcome: 'suggested_skipped_all' };
  // prashna eligibility: the rules decided at confirmation; an unsure rule may ask the optional model once
  if (next.status === 'CONFIRMED' && base.status !== 'CONFIRMED' && next.prashna?.rule === 'unsure') {
    // no database here: with the gate on nothing personal is sent (an empty person), never today's facts and places
    const { result } = await judgePrashna(next, next.prashna, null, { userId }, isReadingPersonGateEnabled() ? { lines: [], fieldsSent: [] } : undefined);
    next = { ...next, prashna: result };
  }
  await store.save(userId, runId, next);
  if (next.status !== 'CONFIRMED') {
    const { event, state: updatedState } = await eventFor(runId, next, [], null, store, userId, undefined, isReadingPersonGateEnabled() ? { lines: [], fieldsSent: [] } : undefined);
    return { state: updatedState, intent: null, event };
  }
  return { state: next, intent: await intentFromState(next, runId), event: null };
}

/**
 * A card's clarify run, ready to answer (docs/reading-engine/85): the state marked CONFIRMED and saved, nothing else.
 * No intent and no prashna: the card chat answers on the card's stored context, not through the reading.
 */
export async function confirmCardClarify(store: ClarifyStore, userId: string, runId: string): Promise<{ state: ClarifyState & { cardChat: ClarifyCardRef } } | { error: 'not_found' | 'abandoned' | 'not_ready' | 'not_card' }> {
  const s = await store.get(userId, runId);
  if (!s) return { error: 'not_found' };
  if (!s.cardChat) return { error: 'not_card' };
  if (s.status === 'ABANDONED') return { error: 'abandoned' };
  if (s.status !== 'PROPOSED' && s.status !== 'READY' && s.status !== 'CONFIRMED') return { error: 'not_ready' };
  const now = Date.now();
  const next: ClarifyState = s.status === 'CONFIRMED' ? s : { ...s, status: 'CONFIRMED', pending: null, confirmedAt: now, updatedAt: now };
  if (next !== s) await store.save(userId, runId, next);
  return { state: next as ClarifyState & { cardChat: ClarifyCardRef } };
}

/**
 * The confirmed clarify state as a reading intent: the rules intake of the original question, with the clarified
 * horizon and the bucket's frame, and the clarified context preserved as secondary guidance (never replacing question).
 */
export async function intentFromState(s: ClarifyState, runId?: string): Promise<Intent> {
  const base = (await runIntake(s.question, s.asOf, { mode: 'rules' })).intent;
  const b = BUCKETS[s.bucket];
  const subFrame = s.subBucket ? b.subBuckets.find((x) => x.id === s.subBucket)?.frame : undefined;
  const frame: SubjectId = subFrame ?? b.frames[0] ?? 'general_life_direction';
  const horizon = s.slots.horizon?.value ?? base.horizon;
  const hz = horizonRange(horizon, s.asOf);
  const isPast = hz.to < s.asOf;
  const subjects = [{ id: frame, weight: 1 }];
  const nextSubjects = [...new Set(base.subjects.map((x) => x.id))].filter((id) => id !== frame && id !== 'general_life_direction');
  // the sibling the person chose narrows which house the specialists judge first (3rd younger, 11th elder)
  const focusPoints = s.sibling ? [...new Set([...base.focusPoints, siblingFocusPoint(s.sibling.rank, s.sibling.noun)])] : base.focusPoints;
  return {
    ...base,
    subjects,
    ...(nextSubjects.length ? { nextSubjects } : {}),
    focusPoints,
    ...(s.location?.place ? { currentLocation: { place: s.location.place, tz: s.location.tz ?? null } } : {}),
    horizon,
    ...(s.bucket === 'chart_technical' ? { format: 'direct' as const } : {}),
    confidence: 1,
    clarifyText: s.exactQuery ?? clarifyTextFor(subjects.map((x) => x.id), horizon, s.asOf),
    // doc 28 §5: the prashna is cast for the moment the person confirmed the question
    ...(s.status === 'CONFIRMED' && s.prashna ? { prashna: { eligible: s.prashna.eligible, askedAt: new Date(s.confirmedAt ?? s.updatedAt).toISOString(), source: s.prashna.source } } : {}),
    ...(s.flowRoute ? { flowRoute: s.flowRoute } : {}),
    ...(s.questionType ? { analyticsQuestionType: s.questionType } : {}),
    ...(s.questionSubtype ? { questionSubtype: s.questionSubtype } : {}),
    ...(s.selectedTechniques?.length ? { selectedTechniques: s.selectedTechniques } : {}),
    ...(s.lookupSlices?.length ? { lookupSlices: s.lookupSlices } : {}),
    ...(s.clarifyOutcome ? { clarifyOutcome: s.clarifyOutcome } : {}),
    questionSource: s.questionSource ?? (s.cardChat ? 'card_chat' : 'general_chat'),
    classification: base.classification
      ? { ...base.classification, bucket: s.bucket, subBucket: s.subBucket, slots: s.slots, missing: [], source: 'rules' }
      : undefined,
    clarified: {
      ...(runId ? { runId } : {}),
      originalQuestion: s.question,
      ...(s.synthesizedIntent ? { synthesizedIntent: s.synthesizedIntent } : {}),
      userClarificationNote: s.userClarificationNote ?? null,
      dismissed: s.dismissed === true,
      skipAll: s.skipAll === true,
      ...(s.urgency ? { urgency: s.urgency } : {}),
      ...(s.decomposedQuestions?.length ? { decomposedQuestions: s.decomposedQuestions } : {}),
      ...(s.answeredQuestions?.length ? { answeredQuestions: s.answeredQuestions } : {}),
      turns: s.turns.map((t) => ({ criterion: t.ask.criterion, question: t.ask.question, answer: t.answer?.value ?? '' })),
      assumed: Object.fromEntries(Object.entries(s.assumed).filter((e): e is [string, string] => typeof e[1] === 'string')),
      exactQuery: s.exactQuery,
      realWant: inferRealWant(s.question, s.bucket, { isPast }),
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Non-blocking inline Clarify Banner review (`POST /api/chat/clarify-review`, docs/reading-engine/98)
// ---------------------------------------------------------------------------------------------------------------------

const reviewRateWindows = new Map<string, number[]>();

/** Per-user sliding-window rate limiter for unbilled AI clarify reviews (fails open to `proceed` on exceed). */
export function checkClarifyReviewRateLimit(userId: string, now = Date.now()): boolean {
  const { max, windowMs } = getClarifyReviewRateLimit();
  const cutoff = now - windowMs;
  const stamps = (reviewRateWindows.get(userId) ?? []).filter((t) => t > cutoff);
  if (stamps.length >= max) {
    reviewRateWindows.set(userId, stamps);
    return false;
  }
  stamps.push(now);
  reviewRateWindows.set(userId, stamps);
  return true;
}

/** Test seam. */
export function clearClarifyReviewRateLimits(): void {
  reviewRateWindows.clear();
}

export type ClarifyReviewOutcome =
  | {
      action: 'proceed';
      runId: string;
      reason: string;
      urgency: ClarifyUrgency;
      ackLine?: string;
      synthesizedIntent: string;
      questionType: QuestionType;
      questionSubtype: string;
      flowRoute: ClarifyFlowRoute;
      selectedTechniques: RoutableChatTechnique[];
      lookupSlices: LookupSlice[];
      decomposedQuestions: DecomposedSubQuestion[];
      detected: { bucket: BucketId; timeDirection: 'past' | 'present' | 'future' | 'life' | 'unspecified'; isTechnicalAstrology: boolean };
      usage: Usage[];
      ms: number;
    }
  | {
      action: 'suggest';
      runId: string;
      reason: string;
      urgency: 'normal';
      synthesizedIntent: string;
      questionType: QuestionType;
      questionSubtype: string;
      flowRoute: ClarifyFlowRoute;
      selectedTechniques: RoutableChatTechnique[];
      lookupSlices: LookupSlice[];
      reflection: string;
      confirmPrompt: string;
      decomposedQuestions: DecomposedSubQuestion[];
      questions: ClarifyPurposeQuestion[];
      /** Backward-compatible single suggestion & flat chips */
      suggestion: string;
      chips: ClarifySuggestionChip[];
      detected: { bucket: BucketId; timeDirection: 'past' | 'present' | 'future' | 'life' | 'unspecified'; isTechnicalAstrology: boolean };
      usage: Usage[];
      ms: number;
    }
  | {
      action: 'safety_gate';
      runId: string;
      criterion: 'child_age';
      question: string;
      chips: Ask['chips'];
      questionType: QuestionType;
      flowRoute: ClarifyFlowRoute;
      usage: Usage[];
      ms: number;
    }
  | {
      action: 'declined';
      runId: '';
      declined: DeclinedTopic;
      questionType: QuestionType;
      flowRoute: 'policy_decline_lane';
      usage: Usage[];
      ms: number;
    };

function timeDirectionOf(
  h: ClarifyState['slots']['horizon'] | undefined,
  asOf: string,
  question?: string,
): 'past' | 'present' | 'future' | 'life' | 'unspecified' {
  if (!h) {
    if (question && /\b(was|were|did|had|happened|earlier|ago|years?\s+back|months?\s+back|past|rough\s+patch)\b/i.test(question)) {
      return 'past';
    }
    return 'unspecified';
  }
  if (h.value === 'life') return 'life';
  if (h.value === 'now') return 'present';
  if (typeof h.value === 'string') return 'future';
  if (h.value.to < asOf) return 'past';
  if (h.value.from < asOf && h.value.to >= asOf) return 'past';
  return 'future';
}

function ruleBannerSuggestion(
  s: ClarifyState,
  cls: ReturnType<typeof classifyRules>,
  timeDir: 'past' | 'present' | 'future' | 'life' | 'unspecified',
): {
  reflection: string;
  confirmPrompt: string;
  questions: ClarifyPurposeQuestion[];
  decomposedQuestions: DecomposedSubQuestion[];
  suggestion: string;
  chips: ClarifySuggestionChip[];
  reason: string;
} | null {
  const confirmPrompt = 'Confirm to get your answer right away, or pick any optional detail below.';
  if (s.siblingNoun && !s.sibling) {
    const chips: ClarifySuggestionChip[] = [
      { label: `Elder ${s.siblingNoun}`, append: `about my elder ${s.siblingNoun}`, slot: 'sibling', value: `elder_${s.siblingNoun}` },
      { label: `Younger ${s.siblingNoun}`, append: `about my younger ${s.siblingNoun}`, slot: 'sibling', value: `younger_${s.siblingNoun}` },
      { label: `All ${s.siblingNoun}s`, append: `about all my ${s.siblingNoun}s`, slot: 'sibling', value: 'all' },
    ];
    const reflection = `Sounds like you're checking on how things look for your ${s.siblingNoun}.`;
    return {
      reason: 'ambiguous_sibling',
      reflection,
      confirmPrompt,
      decomposedQuestions: [],
      questions: [
        {
          id: 'c1',
          slot: 'sibling',
          question: `Is this about an elder ${s.siblingNoun} or a younger ${s.siblingNoun}?`,
          purpose: 'Elder and younger siblings are read from different houses in Vedic astrology.',
          chips,
        },
      ],
      suggestion: reflection,
      chips,
    };
  }
  if (s.bucket === 'unknown') {
    const areaChips: ClarifySuggestionChip[] = [
      { label: 'Career & work', append: 'focused on my career', slot: 'bucket', value: 'career_job' },
      { label: 'Love & marriage', append: 'focused on relationships', slot: 'bucket', value: 'love_relationships' },
      { label: 'Money & wealth', append: 'focused on money and finances', slot: 'bucket', value: 'money_wealth' },
      { label: 'Overall outlook', append: 'for an overall outlook', slot: 'bucket', value: 'time_window_outlook' },
    ];
    const horizonChips: ClarifySuggestionChip[] = [
      { label: 'Past 2 years', append: 'looking back over the past 2 years', slot: 'horizon', value: 'past_2y' },
      { label: 'Next 6 months', append: 'over the next 6 months', slot: 'horizon', value: '6m' },
      { label: 'Next 12 months', append: 'over the next 12 months', slot: 'horizon', value: '1y' },
    ];
    const reflection =
      timeDir === 'past'
        ? 'Sounds like you want to understand what drove a difficult chapter in your past.'
        : 'Sounds like you would like a clear picture of what is unfolding for you.';
    return {
      reason: 'unknown_area',
      reflection,
      confirmPrompt,
      decomposedQuestions: [],
      questions: [
        {
          id: 'c1',
          slot: 'bucket',
          question: 'Which area of life is top of mind right now?',
          purpose: 'Focuses the reading on the exact houses and divisional chart.',
          chips: areaChips,
        },
        {
          id: 'c2',
          slot: 'horizon',
          question: timeDir === 'past' ? 'Roughly which years or past period felt hardest?' : 'How far ahead (or back) should we look?',
          purpose: 'Aligns your active Dasha period and transit windows.',
          chips:
            timeDir === 'past'
              ? [
                  { label: 'Past 1–2 years', append: 'over the past 2 years', slot: 'horizon', value: 'past_2y' },
                  { label: '3–5 years ago', append: '3 to 5 years ago', slot: 'horizon', value: 'past_5y' },
                ]
              : horizonChips,
        },
      ],
      suggestion: reflection,
      chips: areaChips,
    };
  }
  if (s.alsoBuckets.length >= 1 && (s.alsoBuckets.length >= 2 || /\b(and|also|plus|as\s+well\s+as)\b/i.test(s.question))) {
    const picks = [s.bucket, ...s.alsoBuckets.filter((b) => b !== 'time_window_outlook')].slice(0, 3);
    const chips = picks.map((b) => ({
      label: BUCKETS[b].displayName,
      append: `focusing on ${BUCKETS[b].displayName.toLowerCase()} first`,
      slot: 'bucket' as const,
      value: b,
    }));
    const decomposedQuestions: DecomposedSubQuestion[] = picks.map((b, i) => ({
      id: `q${i + 1}`,
      text: `${BUCKETS[b].displayName} aspect of your question`,
      bucket: b,
      questionType: 'life_present_situation',
      flowRoute: 'life_reading_targeted',
      timeDirection: timeDir,
    }));
    const reflection = `Sounds like you're asking about ${picks.length} separate areas: ${picks.map((b) => BUCKETS[b].displayName.toLowerCase()).join(', ')}.`;
    return {
      reason: 'multi_area',
      reflection,
      confirmPrompt,
      decomposedQuestions,
      questions: [
        {
          id: 'c1',
          slot: 'bucket',
          question: 'Would you like to prioritize one area first, or answer all of them together?',
          purpose: 'Helps keep each part of your reading focused and detailed.',
          chips,
        },
      ],
      suggestion: reflection,
      chips,
    };
  }
  if (cls.missing.includes('horizon')) {
    const pastOnly = timeDir === 'past' || /\b(was|were|did|happened|earlier|ago|back|past|rough patch)\b/i.test(s.question);
    const chips: ClarifySuggestionChip[] = pastOnly
      ? [
          { label: 'Past 1–2 years', append: 'looking back over the past 2 years', slot: 'horizon', value: 'past_2y' },
          { label: '3–5 years ago', append: 'looking back 3 to 5 years ago', slot: 'horizon', value: 'past_5y' },
          { label: 'Earlier chapter', append: 'looking at an earlier past chapter', slot: 'horizon', value: 'past_10y' },
        ]
      : [
          { label: 'Past 2 years', append: 'looking back over the past 2 years', slot: 'horizon', value: 'past_2y' },
          { label: 'Next 6 months', append: 'over the next 6 months', slot: 'horizon', value: '6m' },
          { label: 'Next 12 months', append: 'over the next 12 months', slot: 'horizon', value: '1y' },
        ];
    if (!pastOnly && s.card?.md && s.card.ad && s.card.adEnd) {
      chips.unshift({
        label: `Until ${humanDate(s.card.adEnd)}`,
        append: `until ${humanDate(s.card.adEnd)}`,
        slot: 'horizon',
        value: `range:${s.asOf}:${s.card.adEnd}`,
      });
    }
    const areaName = BUCKETS[s.bucket].displayName.toLowerCase();
    const reflection = pastOnly
      ? `Sounds like you want to understand what was behind that past stretch in your ${areaName}.`
      : `Sounds like you want an honest check-in on your ${areaName}.`;
    return {
      reason: 'missing_horizon',
      reflection,
      confirmPrompt,
      decomposedQuestions: [],
      questions: [
        {
          id: 'c1',
          slot: 'horizon',
          question: pastOnly ? 'Which past years or timeframe should we examine?' : 'Which timeframe would be most helpful to look at?',
          purpose: pastOnly
            ? 'Lets us inspect the exact past Dasha and annual chart for those years.'
            : 'Aligns your running Dasha period and upcoming transit windows.',
          chips: chips.slice(0, 4),
        },
      ],
      suggestion: reflection,
      chips: chips.slice(0, 4),
    };
  }
  return null;
}

/**
 * Parent General Reading silent-first router & optional reflective triage (`POST /api/chat/clarify-review`, Clarify v2).
 * - Default behavior = SILENT `proceed` (0 questions) with exact `questionType`, `flowRoute`, and `selectedTechniques`.
 * - Declined topics & child_age safety gates always run first ($0).
 * - Utility date/panchang (`utility_panchang_lane`), glossary (`utility_panchang_lane`), technical Vedic chart lookups
 *   (`technical_chart_lane`), impatient/urgent prompts (`urgency_bypass`), synastry (`synastry_lane`), and clear
 *   past/present/future questions ALL fast-pass to `proceed` in < 5ms ($0.00).
 * - Only broad/ambiguous or compound prompts run one bounded AI call (failing open to `proceed` on timeout/error/rate-limit).
 */
export async function reviewClarify(
  prisma: PrismaClient,
  store: ClarifyStore,
  userId: string,
  question: string,
  opts: { asOf?: string; mode?: ClarifyMode; source?: QuestionSource; userRole?: string | null } & ClarifyLocationOptions = {},
): Promise<ClarifyReviewOutcome> {
  const t0 = Date.now();
  const q = question.trim();
  const asOf = opts.asOf ?? new Date().toISOString().slice(0, 10);
  const mode = opts.mode ?? clarifyMode();
  const source: QuestionSource = opts.source ?? 'general_chat';
  const effectiveRole = await userRoleOf(prisma, userId, opts.userRole);
  const canViewCharts = roleCan(effectiveRole, 'view_chart_placements');
  const chartExtractionTopic = async (): Promise<DeclinedTopic> => {
    const topics = await loadDeclinedTopics(prisma).catch(() => BUILTIN_TOPICS);
    return topics.find((t) => t.id === 'chart_extraction') ?? BUILTIN_TOPICS.find((t) => t.id === 'chart_extraction')!;
  };

  // 0. Declined topics & minors safety gate (non-dismissible)
  const declined = await declinedFor(prisma, userId, q, { role: effectiveRole });
  if (declined && declined.id !== 'child_age_unconfirmed') {
    return {
      action: 'declined',
      runId: '',
      declined,
      questionType: 'general_or_off_topic',
      flowRoute: 'policy_decline_lane',
      usage: [],
      ms: Date.now() - t0,
    };
  }
  const cls = classifyRules(q, asOf);
  const threshold = classifierThreshold();
  const timeDir = timeDirectionOf(cls.slots.horizon, asOf, q);
  const baseline = inferQuestionRoutingBaseline(q, cls, timeDir);

  if (baseline.flowRoute === 'technical_chart_lane' && !canViewCharts) {
    return {
      action: 'declined',
      runId: '',
      declined: await chartExtractionTopic(),
      questionType: 'general_or_off_topic',
      flowRoute: 'policy_decline_lane',
      usage: [],
      ms: Date.now() - t0,
    };
  }

  if (declined?.id === 'child_age_unconfirmed') {
    const state = startClarify(q, asOf, cls, { mode: 'when_missing', threshold, needsChildAge: true });
    const saved: ClarifyState = {
      ...state,
      reviewAction: 'safety_gate',
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      clarifyOutcome: 'safety_gate',
      questionSource: source,
    };
    const runId = await store.create(userId, saved);
    const ask = saved.pending ?? childAgeAsk(saved);
    return {
      action: 'safety_gate',
      runId,
      criterion: 'child_age',
      question: ask.question,
      chips: ask.chips,
      questionType: baseline.questionType,
      flowRoute: baseline.flowRoute,
      usage: [],
      ms: Date.now() - t0,
    };
  }

  const detectedBase = {
    bucket: cls.bucket,
    timeDirection: timeDir,
    isTechnicalAstrology: cls.bucket === 'chart_technical' || baseline.flowRoute === 'technical_chart_lane',
  };

  // 1a. Deterministic Urgency / Impatient / High-Demand Customer Bypass (<1ms, $0.00)
  const urgencyCheck = isClarifyUrgencyBypassEnabled() ? detectUrgency(q) : { urgent: false, reason: null, ackLine: null };
  if (urgencyCheck.urgent) {
    void startPrefetch(prisma, userId, { asOf }).catch(() => null);
    const state: ClarifyState = {
      ...startClarify(q, asOf, cls, { mode: 'never', threshold }),
      status: 'READY',
      reviewAction: 'proceed',
      driver: 'rules',
      urgency: 'high',
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      synthesizedIntent: q.slice(0, 200),
      clarifyOutcome: 'urgency_bypass',
      questionSource: source,
    };
    const runId = await store.create(userId, state);
    return {
      action: 'proceed',
      runId,
      reason: `user_urgency_bypass:${urgencyCheck.reason}`,
      urgency: 'high',
      ...(urgencyCheck.ackLine ? { ackLine: urgencyCheck.ackLine } : {}),
      synthesizedIntent: q.slice(0, 200),
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      decomposedQuestions: [],
      detected: detectedBase,
      usage: [],
      ms: Date.now() - t0,
    };
  }

  // 1b. Deterministic Silent-First Fast-Pass ($0.00, <5ms)
  const utilMatch = detectUtilityQuery(q);
  const sib = siblingMention(q);
  const ambiguousSibling = Boolean(sib?.ambiguous);
  const qMarkCount = (q.match(/\?/g) ?? []).length;
  const distinctAlso = cls.alsoBuckets.filter((b) => b !== 'time_window_outlook');
  const looksCompound = distinctAlso.length >= 2 || (distinctAlso.length >= 1 && (qMarkCount >= 2 || /\b(and|also|plus|as\s+well\s+as)\b/i.test(q)));
  const onlyFutureSubBucketMissing =
    timeDir === 'past' && cls.missing.length > 0 && cls.missing.every((m) => m === 'sub_bucket');

  const fastPassReason =
    mode === 'never'
      ? 'clarify_mode_never'
      : utilMatch
        ? 'utility_date_panchang'
        : cls.unanswerable && cls.unanswerable !== 'no_subject'
          ? 'policy_template'
          : cls.bucket === 'chart_technical' || cls.bucket === 'explain_term'
            ? 'clear_technical_query'
            : cls.bucket === 'compatibility'
              ? 'clear_synastry'
              : cls.confidence >= threshold &&
                  (cls.missing.length === 0 || onlyFutureSubBucketMissing) &&
                  !looksCompound &&
                  !ambiguousSibling
                ? 'clear_scoped'
                : null;

  if (fastPassReason) {
    if (baseline.flowRoute !== 'utility_panchang_lane') {
      void startPrefetch(prisma, userId, { asOf }).catch(() => null);
    }
    const state: ClarifyState = {
      ...startClarify(q, asOf, cls, { mode: 'never', threshold }),
      status: 'READY',
      reviewAction: 'proceed',
      driver: 'rules',
      urgency: 'normal',
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      synthesizedIntent: q.slice(0, 200),
      clarifyOutcome: 'silent_routed',
      questionSource: source,
    };
    const runId = await store.create(userId, state);
    return {
      action: 'proceed',
      runId,
      reason: fastPassReason,
      urgency: 'normal',
      synthesizedIntent: q.slice(0, 200),
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      decomposedQuestions: [],
      detected: detectedBase,
      usage: [],
      ms: Date.now() - t0,
    };
  }

  // 2. Per-user sliding-window rate limit on unbilled AI review (fails open to proceed)
  if (!checkClarifyReviewRateLimit(userId)) {
    const state: ClarifyState = {
      ...startClarify(q, asOf, cls, { mode: 'never', threshold }),
      status: 'READY',
      reviewAction: 'proceed',
      driver: 'rules',
      urgency: 'normal',
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      synthesizedIntent: q.slice(0, 200),
      clarifyOutcome: 'fail_open',
      questionSource: source,
    };
    const runId = await store.create(userId, state);
    return {
      action: 'proceed',
      runId,
      reason: 'rate_limited_fail_open',
      urgency: 'normal',
      synthesizedIntent: q.slice(0, 200),
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      decomposedQuestions: [],
      detected: detectedBase,
      usage: [],
      ms: Date.now() - t0,
    };
  }

  // 3. Track B zero-LLM prefetch (dossier headline card + person_facts + stored location)
  const locStore = opts.locationStore ?? new PrismaUserLocationStore(prisma);
  const [cardRes, loc, facts] = await Promise.all([
    headlineCard(prisma, userId, asOf),
    lookupLocation(locStore, userId),
    confirmedFacts(prisma, userId).catch(() => ({})),
  ]);
  const location = loc.status === 'found' ? loc.location : null;
  const baseState = startClarify(q, asOf, cls, {
    mode: 'never',
    threshold,
    card: cardRes.card,
    location,
    facts,
  });
  void loadAgentPrompts(prisma);
  const usage: Usage[] = [];

  const result = await withAgentRun(
    prisma,
    'reading.clarify',
    {
      userId,
      ...(cardRes.kundliId ? { kundliId: cardRes.kundliId } : {}),
      technique: 'general.clarify',
      task: 'clarify-review',
      input: { bucket: cls.bucket, confidence: cls.confidence, knownFactsCount: Object.keys(facts).length },
    },
    async () => {
      const cfg = clarifyModelConfig();
      const owner = { userId, ...(cardRes.kundliId ? { kundliId: cardRes.kundliId } : {}) };
      const ai =
        cfg.provider !== 'off'
          ? await reviewQuestionWithModel(baseState, cls, prisma, owner)
          : { review: null, usage: null, driver: 'rules' as const };
      if (ai.usage) usage.push(ai.usage);

      let action: 'proceed' | 'suggest' = 'proceed';
      let reason = 'default_proceed';
      let urgency: ClarifyUrgency = 'normal';
      let ackLine = '';
      let synthesizedIntent = q.slice(0, 200);
      let questionType: QuestionType = baseline.questionType;
      let questionSubtype = baseline.questionSubtype;
      let flowRoute: ClarifyFlowRoute = baseline.flowRoute;
      let selectedTechniques: RoutableChatTechnique[] = baseline.selectedTechniques;
      let lookupSlices: LookupSlice[] = baseline.lookupSlices;
      let reflection = '';
      let confirmPrompt = '';
      let decomposedQuestions: DecomposedSubQuestion[] = [];
      let questions: ClarifyPurposeQuestion[] = [];
      let suggestion = '';
      let chips: ClarifySuggestionChip[] = [];
      let detected = detectedBase;
      let driver: ClarifyState['driver'] = 'rules';
      let clarifyOutcome: ClarifyOutcome = 'silent_routed';

      if (ai.review) {
        driver = 'ai';
        action = ai.review.action;
        reason = ai.review.reason;
        urgency = ai.review.urgency;
        ackLine = ai.review.ackLine;
        synthesizedIntent = ai.review.synthesizedIntent;
        questionType = ai.review.questionType;
        questionSubtype = ai.review.questionSubtype;
        flowRoute = ai.review.flowRoute;
        selectedTechniques = ai.review.selectedTechniques;
        lookupSlices = ai.review.lookupSlices;
        reflection = ai.review.reflection;
        confirmPrompt = ai.review.confirmPrompt;
        decomposedQuestions = ai.review.decomposedQuestions;
        questions = ai.review.questions;
        suggestion = ai.review.suggestion;
        chips = ai.review.chips;
        detected = ai.review.detected;
        clarifyOutcome = urgency === 'high' ? 'urgency_bypass' : action === 'suggest' ? 'suggested_applied' : 'silent_routed';
      } else if (ai.driver === 'fail_open') {
        driver = 'machine_fallback';
        action = 'proceed';
        reason = 'model_fail_open';
        clarifyOutcome = 'fail_open';
      } else {
        const ruleTip = ruleBannerSuggestion(baseState, cls, timeDir);
        if (ruleTip) {
          action = 'suggest';
          reason = ruleTip.reason;
          reflection = ruleTip.reflection;
          confirmPrompt = ruleTip.confirmPrompt;
          decomposedQuestions = ruleTip.decomposedQuestions;
          questions = ruleTip.questions;
          suggestion = ruleTip.suggestion;
          chips = ruleTip.chips;
          clarifyOutcome = 'suggested_applied';
        } else {
          action = 'proceed';
          reason = 'rules_proceed';
          clarifyOutcome = 'silent_routed';
        }
      }

      const firstSlot = questions[0]?.slot ?? chips[0]?.slot;
      const pendingCriterion =
        firstSlot === 'horizon' ? 'horizon' : firstSlot === 'bucket' ? 'bucket' : firstSlot === 'sibling' ? 'sibling' : 'sub_bucket';

      const persisted: ClarifyState = {
        ...baseState,
        bucket: detected.bucket,
        status: action === 'suggest' ? 'ASKING' : 'READY',
        reviewAction: action,
        driver,
        urgency,
        questionType,
        questionSubtype,
        flowRoute,
        selectedTechniques,
        lookupSlices,
        synthesizedIntent,
        decomposedQuestions,
        clarifyOutcome,
        questionSource: source,
        pending:
          action === 'suggest'
            ? {
                criterion: pendingCriterion,
                question: reflection || suggestion,
                chips: chips.map((c) => ({ label: c.label, value: c.value })),
                allowFreeText: true,
              }
            : null,
        turns:
          action === 'suggest'
            ? [
                {
                  ask: {
                    criterion: pendingCriterion,
                    question: reflection || suggestion,
                    chips: chips.map((c) => ({ label: c.label, value: c.value })),
                    allowFreeText: true,
                  },
                  at: Date.now(),
                },
              ]
            : [],
      };
      const runId = await store.create(userId, persisted);
      const u = usage[0];
      return {
        value: {
          action,
          runId,
          reason,
          urgency,
          ackLine,
          synthesizedIntent,
          questionType,
          questionSubtype,
          flowRoute,
          selectedTechniques,
          lookupSlices,
          reflection,
          confirmPrompt,
          decomposedQuestions,
          questions,
          suggestion,
          chips,
          detected,
        },
        ...(u?.model ? { model: u.model } : {}),
        ...(u
          ? {
              usage: {
                promptTokens: u.promptTokens,
                cachedTokens: u.cachedTokens,
                outputTokens: u.outputTokens,
                thoughtTokens: u.thoughtTokens,
              },
            }
          : {}),
        output: {
          action,
          reason,
          qKind: questionType,
          flowRoute,
          promptsCount: questions.length,
          decomposedCount: decomposedQuestions.length,
          chipsCount: chips.length,
          driver,
          bucket: detected.bucket,
        },
      };
    },
  );

  if (result.flowRoute === 'technical_chart_lane' && !canViewCharts) {
    return {
      action: 'declined',
      runId: '',
      declined: await chartExtractionTopic(),
      questionType: 'general_or_off_topic',
      flowRoute: 'policy_decline_lane',
      usage,
      ms: Date.now() - t0,
    };
  }

  if (result.action === 'suggest') {
    return {
      action: 'suggest',
      runId: result.runId,
      reason: result.reason,
      urgency: 'normal',
      synthesizedIntent: result.synthesizedIntent,
      questionType: result.questionType,
      questionSubtype: result.questionSubtype,
      flowRoute: result.flowRoute,
      selectedTechniques: result.selectedTechniques,
      lookupSlices: result.lookupSlices,
      reflection: result.reflection,
      confirmPrompt: result.confirmPrompt,
      decomposedQuestions: result.decomposedQuestions,
      questions: result.questions,
      suggestion: result.suggestion,
      chips: result.chips,
      detected: result.detected,
      usage,
      ms: Date.now() - t0,
    };
  }
  return {
    action: 'proceed',
    runId: result.runId,
    reason: result.reason,
    urgency: result.urgency,
    ...(result.ackLine ? { ackLine: result.ackLine } : {}),
    synthesizedIntent: result.synthesizedIntent,
    questionType: result.questionType,
    questionSubtype: result.questionSubtype,
    flowRoute: result.flowRoute,
    selectedTechniques: result.selectedTechniques,
    lookupSlices: result.lookupSlices,
    decomposedQuestions: result.decomposedQuestions,
    detected: result.detected,
    usage,
    ms: Date.now() - t0,
  };
}

export type ClarifyClientContext = ClarifyClientContextV2;

/**
 * Builds the reading Intent when the user proceeds from the inline Clarify banner (either dismissing it
 * or enriching with optional chips / extra text). Always keeps `originalQuestion` as the primary question
 * and passes any clarified details as structured secondary context.
 */
export async function buildIntentWithClarifyContext(
  prisma: PrismaClient,
  store: ClarifyStore,
  userId: string,
  question: string,
  ctx: ClarifyClientContext,
  asOf = new Date().toISOString().slice(0, 10),
): Promise<{ intent: Intent; state: ClarifyState | null; clarifyRunId?: string; childAgeConfirmed: boolean; declined?: DeclinedTopic }> {
  const originalQuestion = (ctx.originalQuestion?.trim() || question.trim()).slice(0, 2000);
  const addedNote = ctx.addedContextText?.trim().slice(0, 1000) || '';
  if (addedNote) {
    const declinedNote = await declinedFor(prisma, userId, addedNote);
    if (declinedNote) {
      return {
        intent: (await runIntake(originalQuestion, asOf, { mode: 'rules' })).intent,
        state: null,
        childAgeConfirmed: false,
        declined: declinedNote,
      };
    }
  }

  let state: ClarifyState | null = ctx.runId ? await store.get(userId, ctx.runId) : null;
  if (!state) {
    const cls = classifyRules(addedNote ? `${originalQuestion} ${addedNote}` : originalQuestion, asOf);
    const timeDir = timeDirectionOf(cls.slots.horizon, asOf);
    const baseline = inferQuestionRoutingBaseline(originalQuestion, cls, timeDir);
    state = {
      ...startClarify(originalQuestion, asOf, cls, { mode: 'never', threshold: classifierThreshold() }),
      questionType: baseline.questionType,
      questionSubtype: baseline.questionSubtype,
      flowRoute: baseline.flowRoute,
      selectedTechniques: baseline.selectedTechniques,
      lookupSlices: baseline.lookupSlices,
      synthesizedIntent: originalQuestion.slice(0, 200),
      questionSource: 'general_chat',
    };
  }

  const clarifyOutcome: ClarifyOutcome = ctx.sessionOptOut
    ? 'session_opt_out'
    : ctx.dismissed || ctx.skipAll
      ? 'suggested_skipped_all'
      : ctx.urgency === 'high' || state.urgency === 'high'
        ? 'urgency_bypass'
        : (ctx.selectedChips?.length || ctx.answeredQuestions?.length || addedNote)
          ? 'suggested_applied'
          : state.clarifyOutcome ?? 'silent_routed';

  const next: ClarifyState = {
    ...state,
    question: originalQuestion,
    slots: { ...state.slots },
    alsoBuckets: [...state.alsoBuckets],
    turns: [...state.turns],
    dismissed: ctx.dismissed === true || ctx.skipAll === true,
    skipAll: ctx.skipAll === true,
    urgency: ctx.urgency ?? state.urgency ?? 'normal',
    questionType: isQuestionType(ctx.questionType) ? ctx.questionType : state.questionType,
    questionSubtype: ctx.questionSubtype ?? state.questionSubtype,
    flowRoute: isClarifyFlowRoute(ctx.flowRoute) ? ctx.flowRoute : state.flowRoute,
    selectedTechniques: ctx.selectedTechniques?.filter(isRoutableTechnique) ?? state.selectedTechniques,
    lookupSlices: ctx.lookupSlices?.filter(isLookupSlice) ?? state.lookupSlices,
    synthesizedIntent: ctx.synthesizedIntent ?? state.synthesizedIntent ?? null,
    decomposedQuestions: ctx.decomposedQuestions ?? state.decomposedQuestions,
    answeredQuestions: ctx.answeredQuestions ?? state.answeredQuestions,
    clarifyOutcome,
    questionSource: state.questionSource ?? 'general_chat',
    userClarificationNote: addedNote || null,
    ...(ctx.childAge ? { childAge: ctx.childAge } : {}),
  };

  // Re-run pure horizon/slot extraction over addedNote so typed dates like "in 2022" or "next 6 months" bind structurally
  if (addedNote) {
    const extraCls = classifyRules(addedNote, next.asOf);
    if (extraCls.slots.horizon) next.slots.horizon = extraCls.slots.horizon;
    if (extraCls.slots.sub_bucket && next.bucket !== 'unknown') {
      next.slots.sub_bucket = extraCls.slots.sub_bucket;
      next.subBucket = extraCls.slots.sub_bucket.value;
    }
    if (extraCls.slots.subject_person) next.slots.subject_person = extraCls.slots.subject_person;
    if (next.bucket === 'unknown' && extraCls.bucket !== 'unknown') next.bucket = extraCls.bucket;
  }

  // Apply optional selected chips
  const selected = Array.isArray(ctx.selectedChips) ? ctx.selectedChips.slice(0, 6) : [];
  for (const chip of selected) {
    const slot = String(chip.slot ?? '').trim();
    const val = String(chip.value ?? '').trim();
    const label = String(chip.label ?? val).trim();
    if (!val) continue;
    if (slot === 'horizon') {
      const h = parseHorizonValue(val, next.asOf);
      if (h) next.slots.horizon = { value: h, text: label };
    } else if (slot === 'bucket' && isBucketId(val) && val !== 'unknown') {
      next.bucket = val;
      next.alsoBuckets = next.alsoBuckets.filter((x) => x !== val);
    } else if (slot === 'sub_bucket' && BUCKETS[next.bucket]?.subBuckets.some((x) => x.id === val)) {
      next.subBucket = val;
      next.slots.sub_bucket = { value: val, text: label };
    } else if (slot === 'sibling') {
      const parsedSib = parseSibling(val, next.siblingNoun ?? 'sibling');
      if (parsedSib) next.sibling = parsedSib;
    } else if (slot === 'subject_person') {
      next.slots.subject_person = { value: val as NonNullable<ClarifyState['slots']['subject_person']>['value'], text: label };
    }
    next.turns.push({
      ask: { criterion: (slot === 'context' ? 'sub_bucket' : slot) as Ask['criterion'], question: state.pending?.question ?? 'Optional detail', chips: [], allowFreeText: true },
      answer: { value: label, viaChip: true, resolved: true },
      at: Date.now(),
    });
  }

  // Fill any still-open defaults quietly when dismissed or not selected
  const open = openCriteria(next, next.bucket === 'unknown' ? 0.2 : 0.9, classifierThreshold());
  const defaulted = open.length ? applyDefaults(next, open) : next;
  const confirmed = confirmClarify({ ...defaulted, status: 'PROPOSED', pending: null }, {}, Date.now());
  const finalState: ClarifyState = {
    ...confirmed,
    dismissed: ctx.dismissed === true,
    userClarificationNote: addedNote || null,
  };
  if (ctx.runId) {
    await store.save(userId, ctx.runId, finalState).catch(() => {});
  }
  const intent = await intentFromState(finalState, ctx.runId);
  return {
    intent,
    state: finalState,
    ...(ctx.runId ? { clarifyRunId: ctx.runId } : {}),
    childAgeConfirmed: finalState.childAge === 'adult',
  };
}

/**
 * One part of a multi-part question, read on its own with a fresh budget: the rules intake of the original question,
 * narrowed to `focus`, with the parts still to come in `nextSubjects`. The bucket classification of the whole question
 * is dropped so the answer format follows this part, not the first one.
 */
export async function intentForFocus(question: string, asOf: string, focus: SubjectId, parts: readonly SubjectId[]): Promise<Intent> {
  const base = (await runIntake(question, asOf, { mode: 'rules' })).intent;
  const nextSubjects = [...new Set(parts)].filter((id) => id !== focus && id !== 'general_life_direction');
  return {
    ...base,
    subjects: [{ id: focus, weight: 1 }],
    ...(nextSubjects.length ? { nextSubjects } : {}),
    confidence: 1,
    clarifyText: clarifyTextFor([focus], base.horizon, asOf),
    classification: undefined,
  };
}
