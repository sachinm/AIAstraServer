/**
 * Clarify Agent v2 Benchmark Runner, Live Prompt Prober & DB Persister.
 *
 * Shared by:
 *   1. CLI (`evals/clarify/run.ts` — writes responses.jsonl, responses-full.md, scorecard.md, report.json, and optional DB)
 *   2. Admin Lab (`POST /api/admin-lab/clarify-benchmark/run` and `/probe` — HMAC-signed staff calls from `aiadastra_admin`)
 *
 * Synthetic golden prompts only (zero customer PII). Logs EVERY verbatim Clarify agent response & cheap-lane lookup answer.
 */
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { clearClassifierCache } from '../buckets/classifier.js';
import { clearIntakeCache } from '../nodes/intake.js';
import { clearReadingCaches } from '../data/store.js';
import { clearDeclinedTopicsCache } from '../policy/declined.js';
import { clearClarifyCache } from './planner.js';
import { clearClarifyReviewRateLimits, reviewClarify, type ClarifyReviewOutcome } from './service.js';
import { MemoryClarifyStore } from './store.js';
import { runCheapLookup } from '../chartLookup/runLookup.js';
import { totalCostUsd } from '../llm/models.js';
import type { Dossier } from '../facts/types.js';
import type { TransitChart } from '../transits/types.js';
import type { LookupSlice } from './questionTypes.js';
import { BENCHMARK_AS_OF, CLARIFY_BENCHMARK_CASES, type ClarifyBenchmarkCase } from './benchmarkDataset.js';
import { scoreBenchmarkCase, summarizeModelScorecard, type CaseScore, type ModelScorecard } from './benchmarkRubric.js';

export interface BenchmarkModelOption {
  id: string;
  label: string;
  provider: 'gemini' | 'bedrock' | 'rules';
  mode: 'live' | 'offline';
  estCostPer1kUsd: string;
  recommended?: boolean;
}

export const AVAILABLE_CLARIFY_BENCHMARK_MODELS: readonly BenchmarkModelOption[] = [
  {
    id: 'gemini:gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    provider: 'gemini',
    mode: 'live',
    estCostPer1kUsd: '~$0.15 / 1k',
    recommended: true,
  },
  {
    id: 'gemini:gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    provider: 'gemini',
    mode: 'live',
    estCostPer1kUsd: '~$0.20 / 1k',
  },
  {
    id: 'gemini:gemma-4-26b-a4b-it',
    label: 'Gemma 4 26B A4B IT (Gemini API)',
    provider: 'gemini',
    mode: 'live',
    estCostPer1kUsd: '~$0.06 / 1k',
  },
  {
    id: 'gemini:gemma-4-31b-it',
    label: 'Gemma 4 31B IT (Gemini API)',
    provider: 'gemini',
    mode: 'live',
    estCostPer1kUsd: '~$0.09 / 1k',
  },
  {
    id: 'bedrock:google.gemma-3-27b-it',
    label: 'Bedrock Gemma 3 27B IT',
    provider: 'bedrock',
    mode: 'live',
    estCostPer1kUsd: '~$0.20 / 1k',
  },
  {
    id: 'bedrock:amazon.nova-micro-v1:0',
    label: 'Bedrock Amazon Nova Micro',
    provider: 'bedrock',
    mode: 'live',
    estCostPer1kUsd: '~$0.05 / 1k',
  },
  {
    id: 'bedrock:us.anthropic.claude-haiku-4-5-20251001-v1:0',
    label: 'Bedrock Claude Haiku 4.5',
    provider: 'bedrock',
    mode: 'live',
    estCostPer1kUsd: '~$0.80 / 1k',
  },
  {
    id: 'rules-offline-fake',
    label: 'Offline Rules Baseline ($0)',
    provider: 'rules',
    mode: 'offline',
    estCostPer1kUsd: '$0.00 / 1k',
  },
];

export interface LoggedClarifyResponse {
  timestamp: string;
  model: string;
  caseId: string;
  category: string;
  prompt: string;
  facts: Record<string, string>;
  response: ClarifyReviewOutcome;
  score: CaseScore;
  lookupResponseText?: string | null;
}

export interface LookupCheckResult {
  caseId: string;
  model: string;
  prompt: string;
  mode: 'technical_chart_lane' | 'utility_panchang_lane';
  ms: number;
  costUsd: number;
  hasChartRefusal: boolean;
  answerFull: string;
  answerPreview: string;
}

export interface PersistBenchmarkRunInput {
  runLabel: string;
  triggerSource: 'cli' | 'admin' | 'ci';
  actorAdminId?: string | null;
  scorecard: ModelScorecard;
  logs: LoggedClarifyResponse[];
  lookupChecks?: LookupCheckResult[];
  lookupModelKey?: string | null;
  notes?: string | null;
}

export function isAllowedBenchmarkModel(model: string): boolean {
  const m = model.trim();
  if (!m || m.length > 100) return false;
  if (m === 'rules-offline-fake' || m === 'fake' || m === 'off') return true;
  return /^(gemini|bedrock):[A-Za-z0-9._:-]+$/.test(m);
}

export function providerOfModelKey(modelKey: string): 'gemini' | 'bedrock' | 'rules' {
  if (modelKey.startsWith('gemini:')) return 'gemini';
  if (modelKey.startsWith('bedrock:')) return 'bedrock';
  return 'rules';
}

function makeBenchPrisma(facts: Record<string, string>): PrismaClient {
  const rows = Object.entries(facts).map(([fact_key, value]) => ({ fact_key, value, status: 'confirmed' }));
  return {
    declinedTopic: { findMany: async () => [] },
    systemPrompt: { findMany: async () => [], findFirst: async () => null },
    personFact: { findMany: async () => rows },
    agentRun: { create: async () => ({ id: 'bench-run' }) },
    userCurrentLocation: { findUnique: async () => null },
    $queryRawUnsafe: async () => [],
    $executeRawUnsafe: async () => 0,
  } as unknown as PrismaClient;
}

/** Compact synthetic chart dossier for cheap-lane lookup verification inside Lambda (zero customer PII). */
export function buildSyntheticBenchmarkChart(): { dossier: Dossier; transits: TransitChart } {
  const dossier = {
    v: 1,
    lagna: { sign: 1, sign_name: 'Aries', deg_in_sign: 14.2, nak: { idx: 1, name: 'Bharani', pada: 1, lord: 'Ve' } },
    bodies: {
      Su: { lon: 15.1, sign: 1, sign_name: 'Aries', deg_in_sign: 15.1, house: 1, dignity: 'exalted', nak: { idx: 1, name: 'Bharani', pada: 1, lord: 'Ve' }, retro: false },
      Mo: { lon: 48.3, sign: 2, sign_name: 'Taurus', deg_in_sign: 18.3, house: 2, dignity: 'exalted', nak: { idx: 3, name: 'Rohini', pada: 3, lord: 'Mo' }, retro: false },
      Ma: { lon: 285.4, sign: 10, sign_name: 'Capricorn', deg_in_sign: 15.4, house: 10, dignity: 'exalted', nak: { idx: 21, name: 'Shravana', pada: 2, lord: 'Mo' }, retro: false },
      Me: { lon: 358.2, sign: 12, sign_name: 'Pisces', deg_in_sign: 28.2, house: 12, dignity: 'debilitated', nak: { idx: 26, name: 'Revati', pada: 4, lord: 'Me' }, retro: true },
      Ju: { lon: 101.6, sign: 4, sign_name: 'Cancer', deg_in_sign: 11.6, house: 4, dignity: 'exalted', nak: { idx: 7, name: 'Pushya', pada: 3, lord: 'Sa' }, retro: false },
      Ve: { lon: 344.8, sign: 12, sign_name: 'Pisces', deg_in_sign: 14.8, house: 12, dignity: 'exalted', nak: { idx: 25, name: 'Uttara Bhadrapada', pada: 4, lord: 'Sa' }, retro: false },
      Sa: { lon: 199.5, sign: 7, sign_name: 'Libra', deg_in_sign: 19.5, house: 7, dignity: 'exalted', nak: { idx: 14, name: 'Swati', pada: 4, lord: 'Ra' }, retro: true },
      Ra: { lon: 75.0, sign: 3, sign_name: 'Gemini', deg_in_sign: 15.0, house: 3, dignity: 'friendly', nak: { idx: 5, name: 'Ardra', pada: 3, lord: 'Ra' }, retro: true },
      Ke: { lon: 255.0, sign: 9, sign_name: 'Sagittarius', deg_in_sign: 15.0, house: 9, dignity: 'friendly', nak: { idx: 19, name: 'Purva Ashadha', pada: 1, lord: 'Ve' }, retro: true },
    },
    houses: {
      '1': { sign: 1, sign_name: 'Aries', lord: 'Ma', lord_house: 10, occupants: ['Su'], aspected_by: { graha: ['Sa'], rasi: [] }, sav: 31 },
      '2': { sign: 2, sign_name: 'Taurus', lord: 'Ve', lord_house: 12, occupants: ['Mo'], aspected_by: { graha: [], rasi: [] }, sav: 29 },
      '7': { sign: 7, sign_name: 'Libra', lord: 'Ve', lord_house: 12, occupants: ['Sa'], aspected_by: { graha: ['Su'], rasi: [] }, sav: 32 },
      '10': { sign: 10, sign_name: 'Capricorn', lord: 'Sa', lord_house: 7, occupants: ['Ma'], aspected_by: { graha: ['Ju'], rasi: [] }, sav: 34 },
    },
    dasha: {
      vimshottari: {
        current: {
          md: { lord: 'Ju', start: '2021-04-01', end: '2037-04-01' },
          ad: { lord: 'Me', start: '2025-11-15', end: '2028-02-20' },
          pd: { lord: 'Ve', start: '2026-10-01', end: '2027-02-15' },
        },
      },
    },
    jaimini: {
      chara_karakas: { AK: 'Me', AmK: 'Sa', BK: 'Mo', MK: 'Ma', PK: 'Su', GK: 'Ve', DK: 'Ju' },
      arudhas: { AL: 'Capricorn', UL: 'Aquarius', A7: 'Scorpio', A10: 'Aries' },
    },
    vargas: {
      D9: {
        lagna: { sign: 5, sign_name: 'Leo' },
        planets: {
          Su: { sign: 5, sign_name: 'Leo', dignity: 'own' },
          Mo: { sign: 3, sign_name: 'Gemini', dignity: 'friendly' },
          Me: { sign: 12, sign_name: 'Pisces', dignity: 'debilitated', retro: true },
          Sa: { sign: 1, sign_name: 'Aries', dignity: 'debilitated', retro: true },
        },
      },
    },
    yogas: [{ name: 'Gaja Kesari Yoga', class: 'benefic', planets: ['Mo', 'Ju'], houses: [2, 4] }],
  } as unknown as Dossier;

  const transits = {
    v: 1,
    kind: 'natal_overlay',
    ayanamsa: 'LAHIRI',
    as_of: BENCHMARK_AS_OF,
    from: '2026-01-01',
    to: '2027-12-31',
    natal: { lagna_sign: 1, moon_sign: 2, al_sign: 10, moon_nak: 'Rohini' },
    now: {
      Sa: { sign: 12, sign_name: 'Pisces', house_from_lagna: 12, house_from_moon: 11, house_from_al: 3, over_natal: ['Me', 'Ve'], from: '2025-03-29', to: '2027-06-03' },
      Ju: { sign: 4, sign_name: 'Cancer', house_from_lagna: 4, house_from_moon: 3, house_from_al: 7, over_natal: ['Ju'], from: '2026-06-02', to: '2027-06-25' },
    },
    rows: [],
    double_transit: [],
  } as unknown as TransitChart;

  return { dossier, transits };
}

function slicesForCase(bc: ClarifyBenchmarkCase): LookupSlice[] {
  switch (bc.id) {
    case 'C01':
      return ['d1_planets', 'd1_houses'];
    case 'C02':
      return ['dasha_current'];
    case 'C03':
      return ['jaimini_points', 'd1_planets'];
    case 'C04':
      return ['annual_tp', 'transits_current'];
    case 'C05':
      return ['varga_d9', 'd1_planets'];
    case 'C06':
      return ['nakshatra_star', 'd1_planets'];
    case 'C07':
      return ['today_date'];
    case 'C08':
      return ['today_date', 'panchang_today'];
    default:
      return ['today_date'];
  }
}

export async function runClarifyBenchmarkModel(opts: {
  model: string;
  fake?: boolean;
  caseIds?: string[];
  asOf?: string;
  runLookupChecks?: boolean;
  lookupModel?: string;
  chartFixture?: { dossier: Dossier; transits: TransitChart };
}): Promise<{ scorecard: ModelScorecard; logs: LoggedClarifyResponse[]; lookupChecks: LookupCheckResult[] }> {
  const isOffline = opts.fake === true || opts.model === 'rules-offline-fake' || opts.model === 'fake' || opts.model === 'off';
  const prevFactsSource = process.env.READING_FACTS_SOURCE;
  const prevModel = process.env.READING_MODEL_CLARIFY;
  const prevTimeout = process.env.CLARIFY_MODEL_TIMEOUT_MS;
  const prevRateLimit = process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX;

  process.env.READING_FACTS_SOURCE = 'fixture';
  process.env.READING_MODEL_CLARIFY = isOffline ? 'off' : opts.model;
  process.env.CLARIFY_MODEL_TIMEOUT_MS = '8000';
  process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX = '200';
  clearClassifierCache();
  clearIntakeCache();
  clearClarifyCache();
  clearDeclinedTopicsCache();
  clearReadingCaches();
  clearClarifyReviewRateLimits();

  const label = isOffline ? 'rules-offline-fake' : opts.model;
  const asOf = opts.asOf ?? BENCHMARK_AS_OF;
  const selectedCases = opts.caseIds?.length
    ? CLARIFY_BENCHMARK_CASES.filter((c) => opts.caseIds!.includes(c.id))
    : [...CLARIFY_BENCHMARK_CASES];

  const store = new MemoryClarifyStore();
  const scores: CaseScore[] = [];
  const logs: LoggedClarifyResponse[] = [];
  const lookupChecks: LookupCheckResult[] = [];
  const fixture = opts.runLookupChecks && !isOffline ? (opts.chartFixture ?? buildSyntheticBenchmarkChart()) : null;
  const lookupModelToUse = opts.lookupModel?.trim() || (isOffline ? undefined : opts.model);

  try {
    for (const bc of selectedCases) {
      clearClarifyCache();
      const prisma = makeBenchPrisma(bc.facts ?? {});
      const out = await reviewClarify(prisma, store, `bench-${label}-${bc.id}`, bc.prompt, {
        asOf,
        mode: 'when_missing',
        userRole: bc.userRole ?? 'novice',
        locationStore: { get: async () => ({ status: 'none' }), save: async () => true },
      });

      let lookupAnswer: string | undefined;
      if (fixture && bc.verifyCheapLookup && lookupModelToUse && !isOffline) {
        const mode = bc.expectedFlowRoutes[0] === 'utility_panchang_lane' ? 'utility_panchang_lane' : 'technical_chart_lane';
        try {
          const lres = await runCheapLookup({
            mode,
            question: bc.prompt,
            userId: 'bench-synthetic',
            kundliId: 'bench-synthetic',
            asOf,
            slices: slicesForCase(bc),
            dossier: fixture.dossier,
            transits: fixture.transits,
            userRole: bc.userRole ?? 'student',
            modelOverride: lookupModelToUse,
          });
          lookupAnswer = lres.answerText;
          lookupChecks.push({
            caseId: bc.id,
            model: lres.model,
            prompt: bc.prompt,
            mode,
            ms: lres.ms,
            costUsd: totalCostUsd(lres.usage),
            hasChartRefusal: /cannot\s+reveal\s+that\s+information/i.test(lres.answerText),
            answerFull: lres.answerText,
            answerPreview: lres.answerText.replace(/\s+/g, ' ').slice(0, 220),
          });
        } catch (lookupErr) {
          const msg = `[lookup error: ${(lookupErr as Error).message.slice(0, 140)}]`;
          lookupAnswer = msg;
          lookupChecks.push({
            caseId: bc.id,
            model: lookupModelToUse,
            prompt: bc.prompt,
            mode,
            ms: 0,
            costUsd: 0,
            hasChartRefusal: false,
            answerFull: msg,
            answerPreview: msg,
          });
        }
      }

      const sc = scoreBenchmarkCase(bc, out, { lookupAnswer });
      scores.push(sc);
      logs.push({
        timestamp: new Date().toISOString(),
        model: label,
        caseId: bc.id,
        category: bc.category,
        prompt: bc.prompt,
        facts: bc.facts ?? {},
        response: out,
        score: sc,
        lookupResponseText: lookupAnswer ?? null,
      });
    }
  } finally {
    if (prevFactsSource === undefined) delete process.env.READING_FACTS_SOURCE;
    else process.env.READING_FACTS_SOURCE = prevFactsSource;
    if (prevModel === undefined) delete process.env.READING_MODEL_CLARIFY;
    else process.env.READING_MODEL_CLARIFY = prevModel;
    if (prevTimeout === undefined) delete process.env.CLARIFY_MODEL_TIMEOUT_MS;
    else process.env.CLARIFY_MODEL_TIMEOUT_MS = prevTimeout;
    if (prevRateLimit === undefined) delete process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX;
    else process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX = prevRateLimit;
    clearClarifyCache();
  }

  return { scorecard: summarizeModelScorecard(label, scores), logs, lookupChecks };
}

/** Run a single live ad-hoc prompt against Clarify v2 (and optionally cheap lookup) for Admin Panel interactive testing. */
export async function probeClarifyPrompt(opts: {
  prompt: string;
  model: string;
  facts?: Record<string, string>;
  asOf?: string;
  runLookup?: boolean;
  userRole?: string;
}): Promise<{
  model: string;
  asOf: string;
  response: ClarifyReviewOutcome;
  estCostUsd: number;
  lookupResponseText: string | null;
  lookupMs: number | null;
  lookupCostUsd: number | null;
}> {
  const isOffline = opts.model === 'rules-offline-fake' || opts.model === 'fake' || opts.model === 'off';
  const prevFactsSource = process.env.READING_FACTS_SOURCE;
  const prevModel = process.env.READING_MODEL_CLARIFY;
  const prevTimeout = process.env.CLARIFY_MODEL_TIMEOUT_MS;
  const prevRateLimit = process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX;

  process.env.READING_FACTS_SOURCE = 'fixture';
  process.env.READING_MODEL_CLARIFY = isOffline ? 'off' : opts.model;
  process.env.CLARIFY_MODEL_TIMEOUT_MS = '8000';
  process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX = '200';
  clearClarifyCache();
  clearClarifyReviewRateLimits();

  const asOf = opts.asOf ?? new Date().toISOString().slice(0, 10);
  const store = new MemoryClarifyStore();
  const prisma = makeBenchPrisma(opts.facts ?? {});

  try {
    const effectiveRole = opts.userRole ?? 'student';
    const response = await reviewClarify(prisma, store, `probe-${randomUUID()}`, opts.prompt, {
      asOf,
      mode: 'when_missing',
      userRole: effectiveRole,
      locationStore: { get: async () => ({ status: 'none' }), save: async () => true },
    });
    const estCostUsd = totalCostUsd(response.usage);

    let lookupResponseText: string | null = null;
    let lookupMs: number | null = null;
    let lookupCostUsd: number | null = null;

    if (
      opts.runLookup &&
      !isOffline &&
      (response.flowRoute === 'technical_chart_lane' || response.flowRoute === 'utility_panchang_lane')
    ) {
      const fixture = buildSyntheticBenchmarkChart();
      const slices =
        response.action === 'proceed' && response.lookupSlices.length
          ? response.lookupSlices
          : response.flowRoute === 'utility_panchang_lane'
            ? (['today_date'] as LookupSlice[])
            : (['d1_planets', 'd1_houses', 'dasha_current'] as LookupSlice[]);
      const lres = await runCheapLookup({
        mode: response.flowRoute,
        question: opts.prompt,
        userId: 'probe-synthetic',
        kundliId: 'probe-synthetic',
        asOf,
        slices,
        dossier: fixture.dossier,
        transits: fixture.transits,
        userRole: effectiveRole,
        modelOverride: opts.model,
      });
      lookupResponseText = lres.answerText;
      lookupMs = lres.ms;
      lookupCostUsd = totalCostUsd(lres.usage);
    }

    return {
      model: isOffline ? 'rules-offline-fake' : opts.model,
      asOf,
      response,
      estCostUsd,
      lookupResponseText,
      lookupMs,
      lookupCostUsd,
    };
  } finally {
    if (prevFactsSource === undefined) delete process.env.READING_FACTS_SOURCE;
    else process.env.READING_FACTS_SOURCE = prevFactsSource;
    if (prevModel === undefined) delete process.env.READING_MODEL_CLARIFY;
    else process.env.READING_MODEL_CLARIFY = prevModel;
    if (prevTimeout === undefined) delete process.env.CLARIFY_MODEL_TIMEOUT_MS;
    else process.env.CLARIFY_MODEL_TIMEOUT_MS = prevTimeout;
    if (prevRateLimit === undefined) delete process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX;
    else process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX = prevRateLimit;
    clearClarifyCache();
  }
}

/** Persists a benchmark run + EVERY verbatim Clarify agent response into PostgreSQL (`clarify_benchmark_runs` + `clarify_benchmark_cases`). */
export async function persistClarifyBenchmarkRun(
  prisma: PrismaClient,
  input: PersistBenchmarkRunInput,
): Promise<{ runId: string; persistedCases: number }> {
  const runId = randomUUID();
  const s = input.scorecard;
  const provider = providerOfModelKey(s.model);
  const mode = provider === 'rules' ? 'offline' : 'live';
  const lookupByCase = new Map((input.lookupChecks ?? []).map((l) => [l.caseId, l.answerFull]));

  await prisma.$executeRawUnsafe(
    `INSERT INTO clarify_benchmark_runs (
      id, run_label, trigger_source, actor_admin_id, model_key, lookup_model_key,
      provider, mode, total_cases, passed_cases, avg_score_pct, critical_fails,
      silent_proceed_pct, cheap_lane_accuracy_pct, p50_ms, p95_ms,
      total_cost_usd, cost_per_1k_usd, gate_passed, rubric_averages, notes
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11, $12,
      $13, $14, $15, $16,
      $17, $18, $19, $20::jsonb, $21
    )`,
    runId,
    input.runLabel,
    input.triggerSource,
    input.actorAdminId ?? null,
    s.model,
    input.lookupModelKey ?? null,
    provider,
    mode,
    s.totalCases,
    s.passCount,
    s.avgScore,
    s.criticalFailureCount,
    s.silentProceedRate,
    s.cheapLaneAccuracy,
    s.p50Ms,
    s.p95Ms,
    s.totalCostUsd,
    s.costPer1000QuestionsUsd,
    s.gatePassed,
    JSON.stringify(s.rubricAverages),
    input.notes ?? null,
  );

  const byCaseId = new Map(CLARIFY_BENCHMARK_CASES.map((c) => [c.id, c]));
  let persistedCases = 0;

  for (const log of input.logs) {
    const r = log.response;
    const bc = byCaseId.get(log.caseId);
    const reflectionText = r.action === 'suggest' ? r.reflection : null;
    const ackLine = r.action === 'proceed' ? (r.ackLine ?? null) : null;
    const urgencyLevel = r.action === 'proceed' || r.action === 'suggest' ? r.urgency : 'normal';
    const decomposed = r.action === 'proceed' || r.action === 'suggest' ? r.decomposedQuestions : [];
    const askedItems = r.action === 'suggest' ? r.questions : [];
    const lookupSlices = r.action === 'proceed' ? r.lookupSlices : [];
    const routedTechniques = r.action === 'proceed' || r.action === 'suggest' ? r.selectedTechniques : [];
    const lookupText = log.lookupResponseText ?? lookupByCase.get(log.caseId) ?? null;

    const expectedSpec = bc
      ? {
          expectedAction: bc.expectedAction,
          altAllowedActions: bc.altAllowedActions ?? [],
          expectedQuestionTypes: bc.expectedQuestionTypes,
          expectedFlowRoutes: bc.expectedFlowRoutes,
          expectedUrgency: bc.expectedUrgency ?? null,
          expectedTimeDirection: bc.expectedTimeDirection ?? null,
        }
      : {};

    await prisma.$executeRawUnsafe(
      `INSERT INTO clarify_benchmark_cases (
        id, run_id, case_id, category, case_prompt, expected_spec,
        clarify_action, question_type, flow_route, urgency_level,
        reflection_text, ack_line, decomposed_items, asked_items,
        lookup_slices, routed_techniques, raw_response_json, lookup_response_text,
        score_total, score_max, score_pct, passed, critical_fails,
        rubric_breakdown, latency_ms, est_cost_usd
      ) VALUES (
        $1, $2, $3, $4, $5, $6::jsonb,
        $7, $8, $9, $10,
        $11, $12, $13::jsonb, $14::jsonb,
        $15::jsonb, $16::jsonb, $17::jsonb, $18,
        $19, 100, $20, $21, $22::jsonb,
        $23::jsonb, $24, $25
      )`,
      randomUUID(),
      runId,
      log.caseId,
      log.category,
      log.prompt,
      JSON.stringify(expectedSpec),
      r.action,
      r.questionType,
      r.flowRoute,
      urgencyLevel,
      reflectionText,
      ackLine,
      JSON.stringify(decomposed),
      JSON.stringify(askedItems),
      JSON.stringify(lookupSlices),
      JSON.stringify(routedTechniques),
      JSON.stringify(r),
      lookupText,
      log.score.totalScore,
      log.score.totalScore,
      log.score.pass,
      JSON.stringify(log.score.criticalFailures),
      JSON.stringify({ dimensions: log.score.dimensions, notes: log.score.notes }),
      log.score.ms,
      log.score.costUsd,
    );
    persistedCases += 1;
  }

  return { runId, persistedCases };
}
