import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { buildIntentWithClarifyContext } from '../../../src/reading/clarify/service.js';
import { MemoryClarifyStore } from '../../../src/reading/clarify/store.js';
import { tailFor } from '../../../src/reading/run.js';
import { buildBrief, formatClarifiedContext } from '../../../src/reading/oracle/brief.js';
import { buildReaderRequest } from '../../../src/reading/oracle/runReader.js';
import { evaluateClarifyMonitor } from '../../../src/reading/clarify/monitor.js';
import { clearClassifierCache } from '../../../src/reading/buckets/classifier.js';
import { clearIntakeCache } from '../../../src/reading/nodes/intake.js';
import { clearDeclinedTopicsCache } from '../../../src/reading/policy/declined.js';
import type { SliceContext } from '../../../src/reading/oracle/readers.js';

const AS_OF = '2026-10-24';

function fakePrisma(): PrismaClient {
  return {
    declinedTopic: { findMany: vi.fn().mockResolvedValue([]) },
    auth: { findUnique: vi.fn().mockResolvedValue({ role: 'novice' }) },
  } as unknown as PrismaClient;
}

describe('Clarify -> Oracle / Graph / Single handoff (original question primacy)', () => {
  beforeEach(() => {
    clearClassifierCache();
    clearIntakeCache();
    clearDeclinedTopicsCache();
  });

  it('preserves originalQuestion verbatim and enriches all 3 reading flows without overtaking the question', async () => {
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    const originalQuestion = 'Why has my career felt stuck lately?';
    const addedNote = 'Especially since my manager changed in 2024 and I am weighing a move to product leadership.';

    const built = await buildIntentWithClarifyContext(
      prisma,
      store,
      'u-handoff',
      originalQuestion,
      {
        dismissed: false,
        originalQuestion,
        addedContextText: addedNote,
        selectedChips: [
          { slot: 'horizon', label: 'Past 2 years', value: 'past_2y' },
          { slot: 'sub_bucket', label: 'Job change', value: 'job_change' },
        ],
      },
      AS_OF,
    );

    expect(built.declined).toBeUndefined();
    expect(built.intent.clarified?.originalQuestion).toBe(originalQuestion);
    expect(built.intent.clarified?.userClarificationNote).toBe(addedNote);
    expect(built.intent.clarified?.dismissed).toBe(false);
    expect(built.intent.horizon).toEqual({ from: '2024-10-24', to: AS_OF });

    // 1. Shared helper (used by Graph specialists + Single + Graph Synth + Oracle)
    const formatted = formatClarifiedContext(built.intent, originalQuestion);
    expect(formatted).toContain('ADDITIONAL CONTEXT CLARIFIED BY USER (SECONDARY');
    expect(formatted).toContain(addedNote);
    expect(formatted).toContain('Past 2 years');

    // 2. Single + Graph Synth tailFor()
    const synthTail = tailFor(built.intent, originalQuestion, AS_OF);
    expect(synthTail).toContain("USER'S ORIGINAL QUESTION (PRIMARY — ANSWER THIS DIRECTLY):");
    expect(synthTail).toContain(originalQuestion);
    expect(synthTail).toContain(addedNote);
    expect(synthTail.indexOf("USER'S ORIGINAL QUESTION")).toBeLessThan(synthTail.indexOf('ADDITIONAL CONTEXT CLARIFIED BY USER (SECONDARY'));

    // 3. Oracle non-natal reader (R08 Dasha) gets clarified context; natal reader (R01) stays cacheable & question-free
    const slice: SliceContext = {
      tables: {
        varga_d1: { lagna: 'Aries', planets: {} },
        dasha_vimsottari: { current: { md: 'Sa', ad: 'Ke', pd: 'Ve' } },
      },
      houses: [10, 6, 2],
      from: '2024-10-24',
      to: AS_OF,
      person: null,
      vargas: ['D10'],
    };
    const r08 = buildReaderRequest({
      id: 'R08',
      subject: 'career_work',
      slice,
      intent: built.intent,
      question: originalQuestion,
      asOf: AS_OF,
      model: 'gemini-3.1-flash-lite',
    });
    expect(r08.promptSent).toContain('ADDITIONAL CONTEXT CLARIFIED BY USER (SECONDARY');
    expect(r08.promptSent).toContain(addedNote);
    expect(r08.promptSent).toContain(`QUESTION: ${originalQuestion}`);

    const r01 = buildReaderRequest({
      id: 'R01',
      subject: 'career_work',
      slice,
      intent: built.intent,
      question: originalQuestion,
      asOf: AS_OF,
      model: 'gemini-3.1-flash-lite',
    });
    expect(r01.promptSent).not.toContain('ADDITIONAL CONTEXT CLARIFIED BY USER');
    expect(r01.promptSent).not.toContain(addedNote);

    // 4. Oracle Synthesizer buildBrief()
    const emptyPack = {
      subject: 'career_work' as const,
      sections: {},
      keyFrame: { houses: [10], lords: ['Sa'], karakas: ['Su'], vargas: ['D10' as const] },
      missing: [],
      stats: { approxTokens: 10, transitRowsDropped: 0 },
    };
    const brief = buildBrief({
      question: originalQuestion,
      intent: built.intent,
      asOf: AS_OF,
      tier: 2,
      pack: emptyPack,
      readers: [],
      failed: [],
      missingTypes: [],
    });
    expect(brief.text).toContain("USER'S ORIGINAL QUESTION (PRIMARY — ANSWER THIS DIRECTLY):");
    expect(brief.text).toContain(originalQuestion);
    expect(brief.text).toContain(addedNote);
    expect(brief.text.indexOf("USER'S ORIGINAL QUESTION")).toBeLessThan(brief.text.indexOf('ADDITIONAL CONTEXT CLARIFIED BY USER'));

    // 5. Clarify Monitor validates userClarificationNote handoff
    const verdict = evaluateClarifyMonitor(
      built.state,
      {
        runId: 'run-handoff-1',
        kundliId: 'k-1',
        intent: built.intent,
        agreement: { overall: 'high' },
        findings: [{ id: 'f1' }],
        droppedClaims: 0,
      },
      {},
    );
    expect(verdict.contextHandoffOk).toBe(1);
    expect(verdict.flags).not.toContain('handoff_incomplete');
  });

  it('marks dismissed: true cleanly when user clicks Ignore & ask now and keeps originalQuestion untouched', async () => {
    const prisma = fakePrisma();
    const store = new MemoryClarifyStore();
    const originalQuestion = 'What does my future look like?';
    const built = await buildIntentWithClarifyContext(
      prisma,
      store,
      'u-dismiss',
      originalQuestion,
      { dismissed: true, originalQuestion },
      AS_OF,
    );
    expect(built.intent.clarified?.dismissed).toBe(true);
    expect(built.intent.clarified?.originalQuestion).toBe(originalQuestion);
    expect(built.state?.dismissed).toBe(true);
  });
});
