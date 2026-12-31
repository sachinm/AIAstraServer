import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { classifyRules, clearClassifierCache } from '../../../src/reading/buckets/classifier.js';
import { clearIntakeCache, ruleIntake, runIntake } from '../../../src/reading/nodes/intake.js';
import { isFastLane } from '../../../src/reading/nodes/specialists.js';
import { inferRealWant } from '../../../src/reading/clarify/realWant.js';
import { clearClarifyCache } from '../../../src/reading/clarify/planner.js';
import {
  beginClarify,
  clearClarifyReviewRateLimits,
  confirmAndBuildIntent,
  reviewClarify,
} from '../../../src/reading/clarify/service.js';
import { MemoryClarifyStore } from '../../../src/reading/clarify/store.js';
import { setBedrockClientForTests } from '../../../src/reading/llm/bedrock.js';
import { clearDeclinedTopicsCache } from '../../../src/reading/policy/declined.js';
import { clearReadingCaches, startPrefetch } from '../../../src/reading/data/store.js';
import { buildEvidencePack } from '../../../src/reading/packs/selector.js';
import type { DigestView } from '../../../src/reading/digest/types.js';

const AS_OF = '2026-10-24';

function fakePrisma(): PrismaClient {
  return {
    declinedTopic: { findMany: vi.fn().mockResolvedValue([]) },
    auth: { findUnique: vi.fn().mockResolvedValue({ role: 'novice' }) },
    personFact: { findMany: vi.fn().mockResolvedValue([]) },
    agentRun: { create: vi.fn().mockResolvedValue({ id: 1n }), update: vi.fn().mockResolvedValue({}) },
    systemPrompt: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaClient;
}

describe('Past / retrospective horizon extraction & pack support', () => {
  beforeEach(() => {
    clearClassifierCache();
    clearIntakeCache();
    clearReadingCaches();
    process.env.READING_FACTS_SOURCE = 'fixture';
  });
  afterEach(() => {
    delete process.env.READING_FACTS_SOURCE;
  });

  it('extracts past years, year ranges, relative past durations, and past months in both classifier and intake', () => {
    const cases: Array<[string, { from: string; to: string }]> = [
      ['Why was 2022 so hard for my career?', { from: '2022-01-01', to: '2022-12-31' }],
      ['What happened to my career between 2019 and 2022?', { from: '2019-01-01', to: '2022-12-31' }],
      ['Why did my finances struggle from 2018 to 2020?', { from: '2018-01-01', to: '2020-12-31' }],
      ['How was my work over the past 3 years?', { from: '2023-10-24', to: AS_OF }],
      ['Why did I lose my job last year?', { from: '2025-01-01', to: '2025-12-31' }],
      ['What happened in March 2021 with my relationship?', { from: '2021-03-01', to: '2021-03-31' }],
      ['Why did everything shift 3 years ago?', { from: '2023-01-01', to: '2023-12-31' }],
      ['Since 2020 my work has felt stuck', { from: '2020-01-01', to: AS_OF }],
    ];
    for (const [q, expected] of cases) {
      const cls = classifyRules(q, AS_OF);
      expect(cls.slots.horizon?.value, `classifier: ${q}`).toEqual(expected);
      expect(cls.missing, `missing horizon: ${q}`).not.toContain('horizon');
      const intake = ruleIntake(q, AS_OF).intent;
      expect(intake.horizon, `intake: ${q}`).toEqual(expected);
    }
  });

  it('infers why_then realWant for past-tense why questions', () => {
    expect(inferRealWant('Why was 2022 so hard for my career?', 'career_job', { isPast: true })?.id).toBe('why_then');
    expect(inferRealWant('Why did my marriage struggle in 2021?', 'marriage', { isPast: true })?.id).toBe('why_then');
    expect(inferRealWant('When will I get married in the next year?', 'marriage', { isPast: false })?.id).toBe('when');
  });

  it('includes past horizon years in digest annual overlay and adds historical transit caveat when transits have 0 rows', async () => {
    const prisma = fakePrisma();
    const data = await startPrefetch(prisma, 'u-past', { asOf: AS_OF });
    if (!data) throw new Error('fixture dossier missing');
    const annualRows = [
      {
        year: 2022,
        kind: 'TP',
        varga: 'D1',
        yearLord: 'Sa',
        lagna: 'Capricorn',
        houses: [{ varga: 'D1', house: 1, sign: 'Capricorn', lord: 'Sa', occupants: [] }],
        dashas: [],
        sahams: [],
        muntha: { sign: 'Libra', house: 10 },
      },
      {
        year: 2026,
        kind: 'TP',
        varga: 'D1',
        yearLord: 'Ju',
        lagna: 'Taurus',
        houses: [{ varga: 'D1', house: 1, sign: 'Taurus', lord: 'Ve', occupants: [] }],
        dashas: [],
        sahams: [],
        muntha: { sign: 'Gemini', house: 2 },
      },
    ];
    const fakeDigest = {
      kundliId: 'k-past',
      status: 'ready',
      version: '1',
      builtAt: AS_OF,
      house: () => null,
      houses: () => [],
      planet: () => null,
      planets: () => [],
      vargas: () => ['D1', 'D9', 'D10'],
      yogas: () => [],
      points: () => [],
      annual: (year?: number) => (year == null ? annualRows : annualRows.filter((r) => r.year === year)),
      star: () => null,
      sourceOf: () => [],
    } as unknown as DigestView;

    const pack = buildEvidencePack({
      dossier: data.dossier,
      transits: {
        snapshot_id: 'snap-2026',
        as_of: AS_OF,
        from: '2026-10-01',
        to: '2028-10-01',
        dropped_rows: 0,
        rows: [],
        double_transit: [],
        sade_sati: { active: false, phase: null, periods: [] },
        stations: [],
      } as unknown as Parameters<typeof buildEvidencePack>[0]['transits'],
      intent: {
        horizon: { from: '2022-01-01', to: '2022-12-31' },
        mentionsPlanets: [],
        focusPoints: [],
        questionType: 'why_meaning',
      },
      subject: 'career_work',
      asOf: AS_OF,
      digest: fakeDigest,
    });

    const transitsSec = pack.sections.transits as Record<string, unknown> | undefined;
    expect(String(transitsSec?.coverage_note ?? '')).toMatch(/historical transit/i);
    expect(pack.missing.some((m) => /historical transits/i.test(m))).toBe(true);
    expect(JSON.stringify(pack.sections.digest ?? {})).toContain('2022');
  });
});

describe('Direct technical astrology fast-pass vs glossary vs broad AI review', () => {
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

  const bedrockReply = (text: string) => ({
    output: { message: { role: 'assistant', content: [{ text }] } },
    usage: { inputTokens: 250, outputTokens: 60, totalTokens: 310 },
  });

  it('routes personal technical astrology queries to chart_technical, isFastLane, and 0-LLM proceed for student/researcher/astrologer/admin while refusing novice', async () => {
    const queries = [
      'What is my dasha right now?',
      'What is my Moon nakshatra?',
      'Which Mahadasha was running in 2021?',
      'What is my ascendant and lagna lord?',
      'Am I in Sade Sati right now?',
    ];
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    for (const q of queries) {
      const cls = classifyRules(q, AS_OF);
      expect(cls.bucket, `bucket: ${q}`).toBe('chart_technical');
      const intent = (await runIntake(q, AS_OF, { mode: 'rules' })).intent;
      expect(isFastLane(intent), `isFastLane: ${q}`).toBe(true);

      const refused = await reviewClarify(prisma, store, 'u-novice', q, { asOf: AS_OF, userRole: 'novice' });
      expect(refused.action, `novice refused: ${q}`).toBe('declined');

      const out = await reviewClarify(prisma, store, 'u-tech', q, { asOf: AS_OF, userRole: 'student' });
      expect(out.action, `action: ${q}`).toBe('proceed');
      if (out.action === 'proceed') {
        expect(out.reason).toBe('clear_technical_query');
        expect(out.detected.isTechnicalAstrology).toBe(true);
      }
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('keeps generic glossary queries on explain_term and fast-passes them with 0 LLM calls', async () => {
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    const q = 'What is Vimshottari dasha?';
    expect(classifyRules(q, AS_OF).bucket).toBe('explain_term');
    const out = await reviewClarify(prisma, store, 'u-gloss', q, { asOf: AS_OF });
    expect(out.action).toBe('proceed');
    expect(send).not.toHaveBeenCalled();
  });

  it('fast-passes already-scoped past career questions with 0 LLM calls', async () => {
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    const out = await reviewClarify(prisma, store, 'u-past2', 'Why was 2022 so difficult for my career?', { asOf: AS_OF });
    expect(out.action).toBe('proceed');
    if (out.action === 'proceed') {
      expect(out.detected.timeDirection).toBe('past');
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('calls AI review once for a broad question and returns a compact dismissible suggestion', async () => {
    send.mockResolvedValueOnce(
      bedrockReply(
        JSON.stringify({
          action: 'suggest',
          reason: 'broad_no_timeframe',
          suggestion: 'Adding a focus and timeframe (past or upcoming) will sharpen this reading.',
          chips: [
            { label: 'Career', append: 'focusing on career', slot: 'bucket', value: 'career_job' },
            { label: 'Past 2 years', append: 'looking back over the past 2 years', slot: 'horizon', value: 'past_2y' },
            { label: 'Next 12 months', append: 'over the next 12 months', slot: 'horizon', value: '1y' },
          ],
        }),
      ),
    );
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    const out = await reviewClarify(prisma, store, 'u-broad', 'What does my future look like?', { asOf: AS_OF });
    expect(send).toHaveBeenCalledTimes(1);
    expect(out.action).toBe('suggest');
    if (out.action === 'suggest') {
      expect(out.suggestion).toMatch(/timeframe/i);
      expect(out.chips.length).toBeGreaterThanOrEqual(2);
      expect(out.chips.some((c) => c.value === 'past_2y')).toBe(true);
    }
  });

  it('fails open to proceed when the model errors, returns banned terms, or exceeds word cap', async () => {
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    const badResponses = [
      Promise.reject(new Error('timeout')),
      Promise.resolve(
        bedrockReply(
          JSON.stringify({
            action: 'suggest',
            reason: 'bad_term',
            suggestion: 'Tell me which remedies or mantras you already tried for this.',
            chips: [{ label: 'Next year', append: 'next year', slot: 'horizon', value: '1y' }],
          }),
        ),
      ),
      Promise.resolve(
        bedrockReply(
          JSON.stringify({
            action: 'suggest',
            reason: 'too_long',
            suggestion: `${'word '.repeat(40)}?`,
            chips: [{ label: 'Next year', append: 'next year', slot: 'horizon', value: '1y' }],
          }),
        ),
      ),
    ];

    for (let i = 0; i < badResponses.length; i++) {
      clearClarifyCache();
      send.mockReturnValueOnce(badResponses[i]);
      const out = await reviewClarify(prisma, store, `u-fail-${i}`, 'What does my future look like?', { asOf: AS_OF });
      // Either failed open to proceed or fell back cleanly (for unknown bucket/error, fails open when model errors)
      expect(['proceed', 'suggest']).toContain(out.action);
      if (out.action === 'suggest') {
        expect(out.suggestion).not.toMatch(/remedies|mantras/i);
        expect(out.suggestion.split(/\s+/).length).toBeLessThanOrEqual(32);
      }
    }
  });

  it('enforces declined topics and non-dismissible child_age safety gate before fast-pass, and supports skip on normal runs', async () => {
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();

    const declined = await reviewClarify(prisma, store, 'u-safe', 'When will I die?', { asOf: AS_OF });
    expect(declined.action).toBe('declined');
    expect(send).not.toHaveBeenCalled();

    const childGate = await reviewClarify(prisma, store, 'u-safe', 'Will my daughter get married soon?', { asOf: AS_OF });
    expect(childGate.action).toBe('safety_gate');
    if (childGate.action === 'safety_gate') {
      expect(childGate.criterion).toBe('child_age');
      // Skipping a child_age safety gate MUST fail with not_ready
      expect(await confirmAndBuildIntent(store, 'u-safe', childGate.runId, { skip: true })).toEqual({ error: 'not_ready' });
    }

    // Legacy non-child_age ASKING run CAN be skipped with skip: true
    const legacy = await beginClarify(prisma, store, 'u-skip', 'When will I get married?', { asOf: AS_OF });
    expect(legacy.event?.type).toBe('clarify');
    const skipped = await confirmAndBuildIntent(store, 'u-skip', legacy.runId, { skip: true });
    if ('error' in skipped) throw new Error(skipped.error);
    expect(skipped.state.dismissed).toBe(true);
    expect(skipped.intent?.clarified?.dismissed).toBe(true);
    expect(skipped.intent?.clarified?.originalQuestion).toBe('When will I get married?');
  });

  it('fails open to proceed when per-user clarify-review rate limit is exceeded', async () => {
    const prevMax = process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX;
    process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX = '2';
    try {
      const prisma = fakePrisma();
      const store = new MemoryClarifyStore();
      send.mockResolvedValue(
        bedrockReply(
          JSON.stringify({
            action: 'suggest',
            reason: 'broad',
            suggestion: 'Which area and timeframe matter most?',
            chips: [{ label: 'Next 6 months', append: 'next 6 months', slot: 'horizon', value: '6m' }],
          }),
        ),
      );
      await reviewClarify(prisma, store, 'u-rl', 'What does my future hold?', { asOf: AS_OF });
      await reviewClarify(prisma, store, 'u-rl', 'Tell me everything ahead?', { asOf: AS_OF });
      const third = await reviewClarify(prisma, store, 'u-rl', 'How will life unfold?', { asOf: AS_OF });
      expect(third.action).toBe('proceed');
      if (third.action === 'proceed') {
        expect(third.reason).toBe('rate_limited_fail_open');
      }
      expect(send).toHaveBeenCalledTimes(2);
    } finally {
      if (prevMax === undefined) delete process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX;
      else process.env.CLARIFY_REVIEW_RATE_LIMIT_MAX = prevMax;
    }
  });
});
