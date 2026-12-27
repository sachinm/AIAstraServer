/**
 * Brand-new account first-run Clarify paid-call journey test (AGENTS.md).
 * Verifies:
 *  - Clear technical & scoped past queries make 0 paid Clarify LLM calls.
 *  - A broad question triggers at most 1 paid Clarify LLM call.
 *  - Speculative specialist LLM prewarm is disabled by default (CLARIFY_PREWARM_LLM=0).
 *  - Dismissing ("Ignore & ask now") or enriching with chips/details triggers 0 extra Clarify LLM calls.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { isClarifyPrewarmLlmEnabled } from '../../../src/config/env.js';
import { clearClassifierCache } from '../../../src/reading/buckets/classifier.js';
import { clearIntakeCache } from '../../../src/reading/nodes/intake.js';
import { clearClarifyCache } from '../../../src/reading/clarify/planner.js';
import {
  buildIntentWithClarifyContext,
  clearClarifyReviewRateLimits,
  reviewClarify,
} from '../../../src/reading/clarify/service.js';
import { MemoryClarifyStore } from '../../../src/reading/clarify/store.js';
import { setBedrockClientForTests } from '../../../src/reading/llm/bedrock.js';
import { clearDeclinedTopicsCache } from '../../../src/reading/policy/declined.js';
import { clearReadingCaches } from '../../../src/reading/data/store.js';

const AS_OF = '2026-10-24';

function newAccountPrisma(): PrismaClient {
  return {
    declinedTopic: { findMany: vi.fn().mockResolvedValue([]) },
    auth: { findUnique: vi.fn().mockResolvedValue({ role: 'novice' }) },
    personFact: { findMany: vi.fn().mockResolvedValue([]) },
    agentRun: { create: vi.fn().mockResolvedValue({ id: 1n }), update: vi.fn().mockResolvedValue({}) },
    systemPrompt: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaClient;
}

describe('First-run Clarify paid-call journey (brand-new account)', () => {
  const send = vi.fn();
  const prevModel = process.env.READING_MODEL_CLARIFY;
  const prevPrewarm = process.env.CLARIFY_PREWARM_LLM;

  beforeEach(() => {
    clearClassifierCache();
    clearIntakeCache();
    clearClarifyCache();
    clearDeclinedTopicsCache();
    clearReadingCaches();
    clearClarifyReviewRateLimits();
    delete process.env.CLARIFY_PREWARM_LLM;
    process.env.READING_FACTS_SOURCE = 'fixture';
    process.env.READING_MODEL_CLARIFY = 'bedrock:google.gemma-3-27b-it';
    setBedrockClientForTests({ send });
    send.mockReset();
  });

  afterEach(() => {
    if (prevModel === undefined) delete process.env.READING_MODEL_CLARIFY;
    else process.env.READING_MODEL_CLARIFY = prevModel;
    if (prevPrewarm === undefined) delete process.env.CLARIFY_PREWARM_LLM;
    else process.env.CLARIFY_PREWARM_LLM = prevPrewarm;
    delete process.env.READING_FACTS_SOURCE;
    setBedrockClientForTests(null);
  });

  it('bounds paid Clarify LLM calls to 0 on clear queries and <= 1 on broad queries with zero speculative prewarm', async () => {
    expect(isClarifyPrewarmLlmEnabled()).toBe(false);

    const prisma = newAccountPrisma();
    const store = new MemoryClarifyStore();
    const userId = 'brand-new-user-1';

    // Turn 1: Direct technical chart question -> 0 paid Clarify calls
    const t1 = await reviewClarify(prisma, store, userId, 'What is my dasha right now?', { asOf: AS_OF });
    expect(t1.action).toBe('proceed');
    expect(send).toHaveBeenCalledTimes(0);

    // Turn 2: Retrospective scoped question -> 0 paid Clarify calls
    const t2 = await reviewClarify(prisma, store, userId, 'Why was 2022 so difficult for my career?', { asOf: AS_OF });
    expect(t2.action).toBe('proceed');
    expect(send).toHaveBeenCalledTimes(0);

    // Turn 3: Broad open question -> exactly 1 paid Clarify call
    send.mockResolvedValueOnce({
      output: {
        message: {
          role: 'assistant',
          content: [
            {
              text: JSON.stringify({
                action: 'suggest',
                reason: 'broad_query',
                suggestion: 'Pick an area and timeframe (past or upcoming) for a more focused reading.',
                chips: [
                  { label: 'Career', append: 'focusing on career', slot: 'bucket', value: 'career_job' },
                  { label: 'Next 12 months', append: 'over the next 12 months', slot: 'horizon', value: '1y' },
                ],
              }),
            },
          ],
        },
      },
      usage: { inputTokens: 320, outputTokens: 75, totalTokens: 395 },
    });

    const t3 = await reviewClarify(prisma, store, userId, 'What does my future look like?', { asOf: AS_OF });
    expect(t3.action).toBe('suggest');
    expect(send).toHaveBeenCalledTimes(1);

    // Proceeding (either dismiss or chip selection) makes 0 additional Clarify LLM calls
    if (t3.action === 'suggest') {
      const ignored = await buildIntentWithClarifyContext(
        prisma,
        store,
        userId,
        'What does my future look like?',
        { runId: t3.runId, dismissed: true, originalQuestion: 'What does my future look like?' },
        AS_OF,
      );
      expect(ignored.intent.clarified?.dismissed).toBe(true);

      const enriched = await buildIntentWithClarifyContext(
        prisma,
        store,
        userId,
        'What does my future look like?',
        {
          runId: t3.runId,
          dismissed: false,
          originalQuestion: 'What does my future look like?',
          selectedChips: [{ slot: 'horizon', label: 'Next 12 months', value: '1y' }],
          addedContextText: 'Thinking about switching industries.',
        },
        AS_OF,
      );
      expect(enriched.intent.clarified?.originalQuestion).toBe('What does my future look like?');
      expect(enriched.intent.clarified?.userClarificationNote).toBe('Thinking about switching industries.');
    }
    expect(send).toHaveBeenCalledTimes(1);
  });
});
