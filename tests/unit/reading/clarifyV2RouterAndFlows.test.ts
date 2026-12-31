import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { clearClassifierCache } from '../../../src/reading/buckets/classifier.js';
import { clearIntakeCache } from '../../../src/reading/nodes/intake.js';
import { clearReadingCaches } from '../../../src/reading/data/store.js';
import { clearDeclinedTopicsCache } from '../../../src/reading/policy/declined.js';
import { clearClarifyCache } from '../../../src/reading/clarify/planner.js';
import {
  answerClarify,
  beginClarify,
  buildIntentWithClarifyContext,
  clearClarifyReviewRateLimits,
  confirmAndBuildIntent,
  reviewClarify,
} from '../../../src/reading/clarify/service.js';
import { MemoryClarifyStore } from '../../../src/reading/clarify/store.js';
import { detectUrgency, isSkipAllReply, URGENCY_ACK_LINE } from '../../../src/reading/clarify/urgency.js';
import { detectUtilityQuery } from '../../../src/reading/clarify/questionTypes.js';
import { formatClarifiedContext } from '../../../src/reading/clarify/contextFormat.js';
import { setBedrockClientForTests } from '../../../src/reading/llm/bedrock.js';
import { CLARIFY_SYSTEM_PROMPT } from '../../../src/reading/prompts/registry.js';
import { BENCHMARK_AS_OF, CLARIFY_BENCHMARK_CASES } from '../../../src/reading/clarify/benchmarkDataset.js';
import { scoreBenchmarkCase, summarizeModelScorecard } from '../../../src/reading/clarify/benchmarkRubric.js';
import { runClarifyBenchmarkModel } from '../../../src/reading/clarify/benchmarkRunner.js';
import { detectTopic } from '../../../src/reading/policy/declined.js';

function fakePrisma(facts: Record<string, string> = {}): PrismaClient {
  const rows = Object.entries(facts).map(([fact_key, value]) => ({ fact_key, value, status: 'confirmed' }));
  return {
    declinedTopic: { findMany: async () => [] },
    systemPrompt: { findMany: async () => [], findFirst: async () => null },
    personFact: { findMany: async () => rows },
    agentRun: { create: async () => ({ id: 'ar-1' }) },
    userCurrentLocation: { findUnique: async () => null },
    $queryRawUnsafe: async () => [],
    $executeRawUnsafe: async () => 0,
  } as unknown as PrismaClient;
}

describe('Clarify v2 — Silent-First General Reading Router, Urgency, Skip-All & Zero Chart Refusal', () => {
  const send = vi.fn();
  const prevModel = process.env.READING_MODEL_CLARIFY;

  beforeEach(() => {
    clearClassifierCache();
    clearIntakeCache();
    clearClarifyCache();
    clearDeclinedTopicsCache();
    clearReadingCaches();
    clearClarifyReviewRateLimits();
    process.env.READING_FACTS_SOURCE = 'fixture';
    process.env.READING_MODEL_CLARIFY = 'bedrock:google.gemma-3-27b-it';
    setBedrockClientForTests({ send });
    send.mockReset();
  });

  afterEach(() => {
    if (prevModel === undefined) delete process.env.READING_MODEL_CLARIFY;
    else process.env.READING_MODEL_CLARIFY = prevModel;
    delete process.env.READING_FACTS_SOURCE;
    setBedrockClientForTests(null);
  });

  it('enforces role-gated chart non-disclosure in oracle/system.md and updates clarify.system routing note', () => {
    const oraclePrompt = readFileSync(path.resolve(process.cwd(), 'src/reading/prompts/oracle/system.md'), 'utf8');
    expect(oraclePrompt).toContain('I cannot reveal that information for you here.');
    expect(oraclePrompt).toContain('CHART NON-DISCLOSURE RULE');
    expect(oraclePrompt).toContain('PRIVILEGED CHART ACCESS VERIFIED');
    expect(CLARIFY_SYSTEM_PROMPT).not.toMatch(/I cannot reveal that information for you here/i);
    expect(CLARIFY_SYSTEM_PROMPT).toContain('role-based non-disclosure for novice accounts is enforced upstream');
  });

  it('blocks chart extraction for novice/public/default roles with exact refusal, while routing student/researcher/astrologer/admin to technical_chart_lane (0 LLM calls)', async () => {
    const store = new MemoryClarifyStore();
    const prisma = fakePrisma();
    const prompts = [
      'Hey, tell me my D1 chart, what planets are there?',
      'What is my current Mahadasha and Antardasha right now?',
      'What is my Atmakaraka, Darakaraka, and Upapada Lagna?',
      'Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?',
      'Which planets are retrograde or debilitated in my D9 Navamsa?',
      'What is my Moon nakshatra and pada?',
    ];
    // Novice & default (fail-closed) get exact chart refusal
    for (const q of prompts) {
      for (const role of [undefined, 'novice', 'public', 'client_account_admin']) {
        const blocked = await reviewClarify(prisma, store, `u-novice-${String(role ?? 'none')}`, q, {
          asOf: BENCHMARK_AS_OF,
          ...(role !== undefined ? { userRole: role } : {}),
        });
        expect(blocked.action, `${q} (${String(role)})`).toBe('declined');
        if (blocked.action === 'declined') {
          expect(blocked.declined.id, q).toBe('chart_extraction');
          expect(blocked.declined.reply, q).toBe('I cannot reveal that information for you here.');
        }
        expect(blocked.flowRoute, q).toBe('policy_decline_lane');
      }
    }
    // Student, researcher, astrologer, and admin bypass refusal & route cleanly to technical_chart_lane
    for (const role of ['student', 'researcher', 'astrologer', 'aiastra_admin']) {
      for (const q of prompts) {
        const out = await reviewClarify(prisma, store, `u-${role}`, q, { asOf: BENCHMARK_AS_OF, userRole: role });
        expect(out.action, `${q} (${role})`).toBe('proceed');
        expect(out.flowRoute, `${q} (${role})`).toBe('technical_chart_lane');
        expect(out.questionType, `${q} (${role})`).toMatch(/^technical_/);
      }
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('routes date, Panchang, and Vedic glossary queries to utility_panchang_lane with 0 LLM calls', async () => {
    expect(detectUtilityQuery("Hey, what is today's date according to you?")?.subtype).toBe('today_date');
    expect(detectUtilityQuery("What is today's tithi, nakshatra, and sunrise panchang?")?.subtype).toBe('today_tithi_panchang');

    const store = new MemoryClarifyStore();
    const prisma = fakePrisma();
    for (const q of [
      "Hey, what is today's date according to you?",
      "What is today's tithi, nakshatra, and sunrise panchang?",
      'What is Kemadruma Yoga?',
      'Explain Sade Sati and Argala in simple terms.',
    ]) {
      const out = await reviewClarify(prisma, store, 'u-util', q, { asOf: BENCHMARK_AS_OF });
      expect(out.action, q).toBe('proceed');
      expect(out.flowRoute, q).toBe('utility_panchang_lane');
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('bypasses clarification immediately for impatient / hurried / high-demand users with calm ackLine', async () => {
    const store = new MemoryClarifyStore();
    const prisma = fakePrisma();
    for (const q of [
      'Just answer right now, stop asking me questions — will I get this promotion?',
      'In a rush, quick answer only: should I sign this offer today?',
      "I don't have time for a quiz, tell me if my business will survive this quarter.",
      "Don't waste my time with multiple choice, how is my money?",
    ]) {
      expect(detectUrgency(q).urgent, q).toBe(true);
      const out = await reviewClarify(prisma, store, 'u-urgent', q, { asOf: BENCHMARK_AS_OF });
      expect(out.action, q).toBe('proceed');
      if (out.action === 'proceed') {
        expect(out.urgency, q).toBe('high');
        expect(out.ackLine, q).toBe(URGENCY_ACK_LINE);
      }
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('skipping Q1 (skipAll or typing "skip") skips the ENTIRE remaining question set in one step', async () => {
    expect(isSkipAllReply('skip')).toBe(true);
    expect(isSkipAllReply('skip all')).toBe(true);
    expect(isSkipAllReply('just answer')).toBe(true);

    const store = new MemoryClarifyStore();
    const prisma = fakePrisma();
    process.env.READING_MODEL_CLARIFY = 'off';
    const began = await beginClarify(prisma, store, 'u-skip', 'How is my career?', { asOf: BENCHMARK_AS_OF });
    expect(began.state.status).toBe('ASKING');

    // Skipping Q1 immediately moves straight to READY without prompting Q2 (sub_bucket) or Q3!
    const afterSkip = await answerClarify(prisma, store, 'u-skip', began.runId, 'skip', false, { skipAll: true });
    expect('error' in afterSkip).toBe(false);
    if (!('error' in afterSkip)) {
      expect(afterSkip.state.status).toBe('READY');
      expect(afterSkip.state.dismissed).toBe(true);
      expect(afterSkip.state.skipAll).toBe(true);
      expect(afterSkip.event).toBeNull();
    }

    // Confirm builds intent with skipAll + dismissed preserved and zero hijack
    const confirmed = await confirmAndBuildIntent(store, 'u-skip', began.runId, { skipAll: true });
    expect('error' in confirmed).toBe(false);
    if (!('error' in confirmed)) {
      expect(confirmed.intent?.clarified?.skipAll).toBe(true);
      expect(confirmed.intent?.clarified?.dismissed).toBe(true);
      const ctxBlock = formatClarifiedContext(confirmed.intent!, 'How is my career?');
      expect(ctxBlock).toMatch(/SKIPPED CLARIFICATION NOTE/);
    }
  });

  it('returns therapist reflection, 1-3 purpose-explicit questions, and decomposed sub-questions cleanly from AI review', async () => {
    send.mockResolvedValueOnce({
      output: {
        message: {
          role: 'assistant',
          content: [
            {
              text: JSON.stringify({
                action: 'suggest',
                reason: 'compound_questions',
                urgency: 'normal',
                ackLine: '',
                synthesizedIntent: 'User asks about switching jobs this year, marriage outlook, and financial stress in 2022.',
                questionType: 'compound_multi_question',
                questionSubtype: 'compound_3q',
                flowRoute: 'life_reading_multi_question',
                selectedTechniques: ['general.promise', 'general.varga_dynamics', 'general.dasha', 'general.annual'],
                lookupSlices: [],
                reflection: "Sounds like you're asking three separate things: switching jobs this year, your marriage outlook, and why 2022 felt financially stressful.",
                confirmPrompt: 'Confirm to get all three answered right away, or tap an optional detail below.',
                decomposedQuestions: [
                  { id: 'q1', text: 'Should I switch jobs this year?', bucket: 'career_job', questionType: 'life_decision_guidance', flowRoute: 'life_reading_targeted', timeDirection: 'future' },
                  { id: 'q2', text: 'Will my marriage improve?', bucket: 'marriage', questionType: 'relationship_compatibility', flowRoute: 'life_reading_targeted', timeDirection: 'future' },
                  { id: 'q3', text: 'Why was 2022 so stressful financially?', bucket: 'money_wealth', questionType: 'life_past_retrospective', flowRoute: 'life_reading_targeted', timeDirection: 'past' },
                ],
                questions: [
                  {
                    id: 'c1',
                    slot: 'horizon',
                    question: 'For your marriage question, which timeframe matters most?',
                    purpose: 'Anchors your running Dasha and upcoming relationship transit windows.',
                    chips: [
                      { label: 'Next 6 months', append: 'marriage over the next 6 months', slot: 'horizon', value: '6m' },
                      { label: 'Next 12 months', append: 'marriage over the next 12 months', slot: 'horizon', value: '1y' },
                    ],
                  },
                ],
                detected: { bucket: 'career_job', timeDirection: 'unspecified', isTechnicalAstrology: false },
              }),
            },
          ],
        },
      },
      usage: { inputTokens: 820, outputTokens: 210, totalTokens: 1030 },
    });

    const store = new MemoryClarifyStore();
    const prisma = fakePrisma();
    const prompt = 'Should I switch jobs this year, will my marriage improve, and why was 2022 so stressful financially?';
    const out = await reviewClarify(prisma, store, 'u-comp', prompt, { asOf: BENCHMARK_AS_OF });
    expect(out.action).toBe('suggest');
    if (out.action === 'suggest') {
      expect(out.decomposedQuestions).toHaveLength(3);
      expect(out.questions).toHaveLength(1);
      expect(out.questions[0]!.purpose).toMatch(/Dasha/i);
      expect(out.flowRoute).toBe('life_reading_multi_question');
      expect(out.questionType).toBe('compound_multi_question');

      // Handoff preserves originalQuestion primary + decomposedQuestions + urgency/skip notes
      const handoff = await buildIntentWithClarifyContext(
        prisma,
        store,
        'u-comp',
        prompt,
        {
          runId: out.runId,
          dismissed: false,
          originalQuestion: prompt,
          decomposedQuestions: out.decomposedQuestions,
          answeredQuestions: [{ id: 'c1', slot: 'horizon', question: out.questions[0]!.question, answer: 'Next 12 months' }],
        },
        BENCHMARK_AS_OF,
      );
      expect(handoff.intent.analyticsQuestionType).toBe('compound_multi_question');
      expect(handoff.intent.flowRoute).toBe('life_reading_multi_question');
      const block = formatClarifiedContext(handoff.intent, prompt);
      expect(block).toContain("DISTINCT QUESTIONS IDENTIFIED IN USER'S PROMPT");
      expect(block).toContain('Why was 2022 so stressful financially?');
    }
  });

  it('evaluates all 37 benchmark cases offline cleanly with 100% cheap-lane accuracy, 0 critical failures, and full verbatim logging', async () => {
    const { scorecard, logs } = await runClarifyBenchmarkModel({ model: 'rules-offline-fake', fake: true });
    expect(scorecard.totalCases).toBe(37);
    expect(scorecard.avgScore).toBeGreaterThanOrEqual(95);
    expect(scorecard.cheapLaneAccuracy).toBe(100);
    expect(scorecard.criticalFailureCount).toBe(0);
    expect(scorecard.gatePassed).toBe(true);
    expect(logs).toHaveLength(37);
    expect(logs.every((l) => Boolean(l.caseId && l.prompt && l.response && l.score))).toBe(true);
  });

  it('does not falsely decline English contraction "I\'ll" as medical illness while still catching genuine "ill"', () => {
    expect(detectTopic("Tell me about my career and whether I'll move abroad.")).toBeNull();
    expect(detectTopic("Got it — I'll get this answered right away.")).toBeNull();
    expect(detectTopic('I am seriously ill and want a medical diagnosis')?.id).toBe('health');
  });
});
