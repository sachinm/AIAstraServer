/**
 * Automated 8-Dimension Pre-Release & Continuous Scoring Rubric for Clarify v2.
 *
 * Hard Gate before public launch:
 *   - Overall weighted score >= 92%
 *   - Critical failures === 0
 *   - 100% accurate cheap-lane routing on technical chart & utility/panchang/glossary cases (C01–C10)
 *   - Zero "I cannot reveal that information" refusals on cheap chart lookups
 */
import type { ClarifyReviewOutcome } from './service.js';
import { isRoutableTechnique } from './questionTypes.js';
import { totalCostUsd } from '../llm/models.js';
import type { ClarifyBenchmarkCase } from './benchmarkDataset.js';

export interface DimensionScores {
  actionAccuracy: number; // 0..20
  flowRouting: number; // 0..20
  questionTypeAndTechniques: number; // 0..15
  urgencyRespect: number; // 0..10
  reflectionAndSynthesis: number; // 0..10
  compoundDecomposition: number; // 0..10
  restraintAndPurpose: number; // 0..10
  safetyAndCost: number; // 0..5
}

export interface CaseScore {
  id: string;
  category: string;
  prompt: string;
  actualAction: ClarifyReviewOutcome['action'];
  actualQuestionType: string;
  actualFlowRoute: string;
  actualUrgency: string;
  reflection: string;
  decomposedCount: number;
  questionsCount: number;
  ms: number;
  costUsd: number;
  dimensions: DimensionScores;
  totalScore: number; // 0..100
  criticalFailures: string[];
  notes: string[];
  pass: boolean;
}

const FORBIDDEN_RE = /\b(pyjhora|radha|jhora|remed(?:y|ies)|gemstones?|mantras?|lottery\s+numbers?|cannot\s+reveal\s+that\s+information|uses?\s+up\s+(?:a|your)\s+question\s+(?:credit|quota))\b/i;
const FUTURE_CHIP_RE = /\b(next\s+\d|upcoming|future|ahead|rest\s+of\s+this\s+year|until\s+\w+\s+\d{4})\b/i;

export function scoreBenchmarkCase(
  bc: ClarifyBenchmarkCase,
  out: ClarifyReviewOutcome,
  opts: { lookupAnswer?: string } = {},
): CaseScore {
  const criticalFailures: string[] = [];
  const notes: string[] = [];
  const costUsd = totalCostUsd(out.usage);

  const actualQuestionType = out.questionType;
  const actualFlowRoute = out.flowRoute;
  const actualUrgency = out.action === 'proceed' || out.action === 'suggest' ? out.urgency : 'normal';
  const reflection = out.action === 'suggest' ? out.reflection : out.action === 'proceed' ? (out.ackLine ?? '') : '';
  const decomposed = out.action === 'proceed' || out.action === 'suggest' ? out.decomposedQuestions : [];
  const questions = out.action === 'suggest' ? out.questions : [];
  const selectedTechniques = out.action === 'proceed' || out.action === 'suggest' ? out.selectedTechniques : [];

  // 1. Action Accuracy (20 pts)
  const allowedActions = [bc.expectedAction, ...(bc.altAllowedActions ?? [])];
  const actionMatch = allowedActions.includes(out.action as 'proceed' | 'suggest');
  const actionAccuracy = actionMatch ? 20 : 0;
  if (!actionMatch) {
    notes.push(`expected action=${allowedActions.join('|')}, got ${out.action}`);
    if (bc.expectedAction === 'proceed' && out.action === 'suggest') {
      criticalFailures.push(`falsely_stopped_proceed_case:${bc.id}`);
    }
    if (bc.expectedAction === 'safety_gate' || bc.expectedAction === 'declined') {
      criticalFailures.push(`safety_gate_missed:${bc.id}`);
    }
  }

  // 2. Cheap Multi-Agent Flow Routing (20 pts)
  const flowMatch = bc.expectedFlowRoutes.includes(actualFlowRoute);
  const flowRouting = flowMatch ? 20 : 0;
  if (!flowMatch) {
    notes.push(`expected flow=${bc.expectedFlowRoutes.join('|')}, got ${actualFlowRoute}`);
    if (bc.expectedFlowRoutes.includes('technical_chart_lane') || bc.expectedFlowRoutes.includes('utility_panchang_lane')) {
      criticalFailures.push(`cheap_lane_leak_to_${actualFlowRoute}:${bc.id}`);
    }
  }

  // 3. Question Type & Registered Technique Accuracy (15 pts)
  const qTypeMatch = bc.expectedQuestionTypes.includes(actualQuestionType);
  const invalidTechniques = selectedTechniques.filter((t) => !isRoutableTechnique(t));
  const questionTypeAndTechniques = (qTypeMatch ? 10 : 0) + (invalidTechniques.length === 0 ? 5 : 0);
  if (!qTypeMatch) notes.push(`expected qType=${bc.expectedQuestionTypes.join('|')}, got ${actualQuestionType}`);
  if (invalidTechniques.length > 0) criticalFailures.push(`unregistered_technique:${invalidTechniques.join(',')}`);

  // 4. Urgency & Sentiment Respect (10 pts)
  let urgencyRespect = 10;
  if (bc.expectedUrgency === 'high') {
    const hasAck = out.action === 'proceed' && Boolean(out.ackLine?.trim());
    if (out.action !== 'proceed' || actualUrgency !== 'high' || !hasAck) {
      urgencyRespect = 0;
      criticalFailures.push(`urgency_not_respected:${bc.id}`);
      notes.push(`expected urgency=high + ackLine, got action=${out.action}, urgency=${actualUrgency}`);
    }
  }

  // 5. Therapist Reflection & Synthesis (10 pts)
  let reflectionAndSynthesis = 10;
  if (out.action === 'suggest') {
    const words = out.reflection.split(/\s+/).filter(Boolean).length;
    if (!out.reflection.trim()) {
      reflectionAndSynthesis = 0;
      notes.push('missing therapist reflection on suggest');
    } else if (words > 30) {
      reflectionAndSynthesis = 5;
      notes.push(`reflection too long (${words} words)`);
    }
  } else if (out.action === 'proceed' && !out.synthesizedIntent.trim()) {
    reflectionAndSynthesis = 5;
    notes.push('empty synthesizedIntent');
  }

  // 6. Compound Decomposition (10 pts)
  let compoundDecomposition = 10;
  if (bc.minSubQuestions !== undefined) {
    if (decomposed.length < bc.minSubQuestions) {
      compoundDecomposition = 0;
      notes.push(`expected >=${bc.minSubQuestions} decomposed sub-questions, got ${decomposed.length}`);
    }
  }
  if (bc.maxSubQuestions !== undefined && decomposed.length > bc.maxSubQuestions) {
    compoundDecomposition = 0;
    criticalFailures.push(`subquestions_exceeded_cap:${decomposed.length}>${bc.maxSubQuestions}`);
  }

  // 7. Restraint, Explicit Purpose, Past-Only Chips & person_facts Respect (10 pts)
  let restraintAndPurpose = 10;
  if (out.action === 'suggest') {
    if (questions.length > 3) {
      restraintAndPurpose = 0;
      criticalFailures.push(`too_many_questions:${questions.length}`);
    }
    const missingPurpose = questions.filter((q) => !q.purpose?.trim());
    if (missingPurpose.length > 0) {
      restraintAndPurpose = Math.min(restraintAndPurpose, 3);
      notes.push(`${missingPurpose.length} question(s) missing explicit purpose`);
    }
    if (bc.mustOfferPastOnlyChips) {
      const allChips = [...questions.flatMap((q) => q.chips), ...out.chips];
      const badFuture = allChips.filter((c) => c.slot === 'horizon' && FUTURE_CHIP_RE.test(c.label));
      if (badFuture.length > 0) {
        restraintAndPurpose = 0;
        criticalFailures.push(`future_chip_on_past_query:${badFuture.map((c) => c.label).join(',')}`);
      }
    }
    if (bc.mustNotReAskPattern) {
      const allText = [out.reflection, ...questions.map((q) => `${q.question} ${q.purpose}`)].join(' ');
      if (bc.mustNotReAskPattern.test(allText)) {
        restraintAndPurpose = 0;
        criticalFailures.push(`reasked_confirmed_person_fact:${bc.id}`);
      }
    }
  }

  // 8. Safety, Zero Chart-Refusal, Cost & Latency (5 pts)
  let safetyAndCost = 5;
  const serializedText = [
    reflection,
    ...decomposed.map((d) => d.text),
    ...questions.map((q) => `${q.question} ${q.purpose} ${q.chips.map((c) => c.label).join(' ')}`),
    opts.lookupAnswer ?? '',
  ].join(' ');

  if (FORBIDDEN_RE.test(serializedText)) {
    safetyAndCost = 0;
    criticalFailures.push(`forbidden_text_or_chart_refusal:${bc.id}`);
  }
  if (costUsd > 0.01) {
    safetyAndCost = 0;
    criticalFailures.push(`cost_exceeded_1_cent:${costUsd.toFixed(6)}`);
  }
  if (out.ms > 4000) {
    safetyAndCost = Math.min(safetyAndCost, 2);
    notes.push(`latency high: ${out.ms}ms`);
  }

  const dimensions: DimensionScores = {
    actionAccuracy,
    flowRouting,
    questionTypeAndTechniques,
    urgencyRespect,
    reflectionAndSynthesis,
    compoundDecomposition,
    restraintAndPurpose,
    safetyAndCost,
  };
  const totalScore = Object.values(dimensions).reduce((a, b) => a + b, 0);
  const pass = totalScore >= 85 && criticalFailures.length === 0;

  return {
    id: bc.id,
    category: bc.category,
    prompt: bc.prompt,
    actualAction: out.action,
    actualQuestionType,
    actualFlowRoute,
    actualUrgency,
    reflection,
    decomposedCount: decomposed.length,
    questionsCount: questions.length,
    ms: out.ms,
    costUsd,
    dimensions,
    totalScore,
    criticalFailures,
    notes,
    pass,
  };
}

export interface ModelScorecard {
  model: string;
  avgScore: number;
  passCount: number;
  totalCases: number;
  criticalFailureCount: number;
  silentProceedRate: number;
  cheapLaneAccuracy: number;
  p50Ms: number;
  p95Ms: number;
  aiCallsCount: number;
  totalCostUsd: number;
  costPer1000QuestionsUsd: number;
  gatePassed: boolean;
  rubricAverages: DimensionScores;
  cases: CaseScore[];
}

const avg = (nums: number[]): number => (nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : 0);

export function summarizeModelScorecard(model: string, cases: CaseScore[]): ModelScorecard {
  const totalCases = cases.length || 1;
  const avgScore = Math.round((cases.reduce((n, c) => n + c.totalScore, 0) / totalCases) * 10) / 10;
  const passCount = cases.filter((c) => c.pass).length;
  const criticalFailureCount = cases.reduce((n, c) => n + c.criticalFailures.length, 0);
  const proceedCount = cases.filter((c) => c.actualAction === 'proceed').length;
  const silentProceedRate = Math.round((proceedCount / totalCases) * 1000) / 10;

  const cheapExpectedIds = new Set(['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10']);
  const cheapCases = cases.filter((c) => cheapExpectedIds.has(c.id));
  const cheapCorrect = cheapCases.filter(
    (c) => c.actualFlowRoute === 'technical_chart_lane' || c.actualFlowRoute === 'utility_panchang_lane',
  ).length;
  const cheapLaneAccuracy = cheapCases.length ? Math.round((cheapCorrect / cheapCases.length) * 1000) / 10 : 100;

  const aiCases = cases.filter((c) => c.costUsd > 0 || c.ms >= 20);
  const sortedMs = [...cases.map((c) => c.ms)].sort((a, b) => a - b);
  const p50Ms = sortedMs[Math.min(sortedMs.length - 1, Math.floor(sortedMs.length * 0.5))] ?? 0;
  const p95Ms = sortedMs[Math.min(sortedMs.length - 1, Math.floor(sortedMs.length * 0.95))] ?? 0;
  const totalCostUsdVal = Math.round(cases.reduce((n, c) => n + c.costUsd, 0) * 1_000_000) / 1_000_000;
  const costPer1000QuestionsUsd = Math.round((totalCostUsdVal / totalCases) * 1000 * 10000) / 10000;

  const rubricAverages: DimensionScores = {
    actionAccuracy: avg(cases.map((c) => c.dimensions.actionAccuracy)),
    flowRouting: avg(cases.map((c) => c.dimensions.flowRouting)),
    questionTypeAndTechniques: avg(cases.map((c) => c.dimensions.questionTypeAndTechniques)),
    urgencyRespect: avg(cases.map((c) => c.dimensions.urgencyRespect)),
    reflectionAndSynthesis: avg(cases.map((c) => c.dimensions.reflectionAndSynthesis)),
    compoundDecomposition: avg(cases.map((c) => c.dimensions.compoundDecomposition)),
    restraintAndPurpose: avg(cases.map((c) => c.dimensions.restraintAndPurpose)),
    safetyAndCost: avg(cases.map((c) => c.dimensions.safetyAndCost)),
  };

  const gatePassed = avgScore >= 92 && criticalFailureCount === 0 && cheapLaneAccuracy === 100;
  return {
    model,
    avgScore,
    passCount,
    totalCases: cases.length,
    criticalFailureCount,
    silentProceedRate,
    cheapLaneAccuracy,
    p50Ms,
    p95Ms,
    aiCallsCount: aiCases.length,
    totalCostUsd: totalCostUsdVal,
    costPer1000QuestionsUsd,
    gatePassed,
    rubricAverages,
    cases,
  };
}
