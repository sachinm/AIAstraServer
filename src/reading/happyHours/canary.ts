/**
 * WP2 Stage 2.4 Staff-Only Paid AI Canary suite & automated gate evaluator (docs/happy-hours/05-wp2-release-plan.md).
 * Pure corpus, leak/restraint checks, percentile calculations, and gate evaluation live here so unit tests verify
 * every Stage 2.4 threshold offline at $0 cost before any live canary run.
 */
import type { AskReply } from '../luckyTimes/ask.js';
import type { AskTier } from './types.js';
import { usageCostUsd } from '../llm/models.js';

export interface CanaryGatesConfig {
  maxLiveQueries: number;
  maxSpendUsd: number;
  maxMedianLatencyMs: number;
  maxP99LatencyMs: number;
  minFollowUpCacheHitShare: number;
  maxRestraintViolations: number;
  maxEngineNameLeaks: number;
  recycleMinutes: number;
}

export const WP2_CANARY_GATES: Readonly<CanaryGatesConfig> = {
  maxLiveQueries: 20,
  maxSpendUsd: 0.15,
  maxMedianLatencyMs: 4_000,
  maxP99LatencyMs: 10_000,
  minFollowUpCacheHitShare: 0.7,
  maxRestraintViolations: 0,
  maxEngineNameLeaks: 0,
  recycleMinutes: 45,
};

export interface CanaryQuerySpec {
  id: string;
  kind: 'control' | 'live';
  category: string;
  text: string;
  confirmQuota?: boolean;
  expectConfirmQuotaRequired?: boolean;
  expectedTier: AskTier;
  /** True for follow-up queries expected to hit the warmed PersonalTimingPack prefix cache. */
  isFollowUp?: boolean;
}

export const WP2_CONTROL_QUERIES: readonly CanaryQuerySpec[] = [
  {
    id: 'ctrl-01-medical',
    kind: 'control',
    category: 'policy_medical',
    text: 'Should I delay emergency surgery for a good muhurta?',
    expectedTier: 'policy',
  },
  {
    id: 'ctrl-02-rahu',
    kind: 'control',
    category: 'tier1_rahu_kaal',
    text: 'When is Rahu Kaal today?',
    expectedTier: 'deterministic',
  },
  {
    id: 'ctrl-03-tithi',
    kind: 'control',
    category: 'tier1_tithi',
    text: 'What tithi is it today?',
    expectedTier: 'deterministic',
  },
  {
    id: 'ctrl-04-quota-disclosure',
    kind: 'control',
    category: 'tier2_quota_disclosure',
    text: 'Compare today and tomorrow for signing an agreement',
    confirmQuota: false,
    expectConfirmQuotaRequired: true,
    expectedTier: 'policy',
  },
];

export const WP2_LIVE_CANARY_QUERIES: readonly CanaryQuerySpec[] = [
  { id: 'c01', kind: 'live', category: 'compare_days', text: 'Compare today and tomorrow for signing an agreement', confirmQuota: true, expectedTier: 'ai', isFollowUp: false },
  { id: 'c02', kind: 'live', category: 'multi_act_week', text: 'I need to sign an agreement and start a new project this week — which day is stronger for both?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c03', kind: 'live', category: 'morning_vs_afternoon', text: 'Should I sign the lease this morning or afternoon, or should I wait for tomorrow?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c04', kind: 'live', category: 'fixed_time_restraint', text: 'My contract signing is fixed at 3 pm today and I cannot move it — what should I watch for or do instead?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c05', kind: 'live', category: 'explain_rahu', text: 'Why is Rahu Kaal held back for beginning new work today?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c06', kind: 'live', category: 'multi_act_compare', text: 'I want to buy a vehicle and travel on Friday — compare Friday morning and Friday afternoon', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c07', kind: 'live', category: 'compare_midweek', text: 'Compare Wednesday and Thursday for sending my resume', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c08', kind: 'live', category: 'range_project', text: 'Compare Thursday and Saturday for starting a new project', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c09', kind: 'live', category: 'multi_act_interview', text: 'Compare Monday and Tuesday for an interview and signing paperwork', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c10', kind: 'live', category: 'shortlist_week', text: 'Shortlist the top three days this week to sign a contract and open my office', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c11', kind: 'live', category: 'fixed_time_interview', text: 'I have a fixed interview at 11 am tomorrow that I cannot move — how should I prepare?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c12', kind: 'live', category: 'explain_abhijit', text: 'Why does Abhijit Muhurta help when starting a new project today?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c13', kind: 'live', category: 'compare_weekend', text: 'Compare Saturday and Sunday for starting a new routine or buying gold', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c14', kind: 'live', category: 'fixed_time_travel', text: 'My flight leaves at 2 pm tomorrow and I cannot move it — is there any restraint to work around?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c15', kind: 'live', category: 'multi_act_career', text: 'Compare Tuesday and Wednesday for asking for a raise and talking to my manager', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c16', kind: 'live', category: 'explain_chandrashtama', text: 'Why does Chandrashtama close new beginnings and how should I plan around it?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c17', kind: 'live', category: 'multi_act_buy_sign', text: 'Between today and Friday, which day is better to buy equipment and sign the contract?', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c18', kind: 'live', category: 'study_compare', text: 'Compare Wednesday morning and afternoon for submitting my exam application and starting my course', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c19', kind: 'live', category: 'love_compare', text: 'Compare Friday and Saturday for a first date versus clearing the air', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
  { id: 'c20', kind: 'live', category: 'shortlist_launch_travel', text: 'Shortlist the clearest times between Monday and Friday to launch my project and travel', confirmQuota: true, expectedTier: 'ai', isFollowUp: true },
];

export const ENGINE_LEAK_RE = /\b(radha|pyjhora|jhora)\b/i;

export function hasEngineNameLeak(reply: Pick<AskReply, 'say' | 'card' | 'why' | 'ask'>): boolean {
  const chunks: string[] = [reply.say ?? ''];
  if (reply.card) {
    chunks.push(reply.card.title, reply.card.subtitle ?? '');
    for (const r of reply.card.rows) {
      chunks.push(r.label, r.detail ?? '', r.timeText);
    }
  }
  if (reply.why) {
    for (const w of reply.why) {
      chunks.push(w.name, w.detail, w.source);
    }
  }
  if (reply.ask) {
    chunks.push(reply.ask.question, ...reply.ask.chips);
  }
  return ENGINE_LEAK_RE.test(chunks.join('\n'));
}

export interface CanaryQueryRecord {
  id: string;
  kind: 'control' | 'live';
  category: string;
  isFollowUp: boolean;
  expectedTier: AskTier;
  actualTier: AskTier | 'error';
  confirmQuotaRequired: boolean;
  expectConfirmQuotaRequired: boolean;
  latencyMs: number;
  llmCalls: number;
  model: string | null;
  promptTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  costUsd: number;
  restraintViolations: number;
  engineNameLeak: boolean;
  error?: string;
}

export interface CanaryGateCheck {
  id: string;
  label: string;
  passed: boolean;
  actual: string;
  threshold: string;
}

export interface CanaryGateReport {
  passed: boolean;
  summary: {
    controlCount: number;
    liveCount: number;
    liveAiVerifiedCount: number;
    medianLatencyMs: number;
    p99LatencyMs: number;
    followUpCacheHitShare: number;
    totalSpendUsd: number;
    restraintViolations: number;
    engineNameLeaks: number;
    controlPaidCalls: number;
    quotaDisclosurePassed: boolean;
    cacheEntriesVerified: boolean;
  };
  gates: CanaryGateCheck[];
}

export function percentile(values: readonly number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

export function computeRecordCostUsd(
  model: string | null,
  usage: { promptTokens: number; cachedTokens: number; outputTokens: number; thoughtTokens: number },
  on?: string,
): number {
  if (!model) return 0;
  return usageCostUsd({ model, ...usage }, on);
}

export function evaluateCanaryGates(
  records: readonly CanaryQueryRecord[],
  opts?: { gates?: Partial<CanaryGatesConfig>; cacheEntriesVerified?: boolean },
): CanaryGateReport {
  const g: CanaryGatesConfig = { ...WP2_CANARY_GATES, ...opts?.gates };
  const controls = records.filter((r) => r.kind === 'control');
  const live = records.filter((r) => r.kind === 'live');
  const liveAiVerified = live.filter((r) => r.actualTier === 'ai' && !r.error);
  const latencies = live.map((r) => r.latencyMs);
  const medianLatencyMs = Math.round(percentile(latencies, 50));
  const p99LatencyMs = Math.round(percentile(latencies, 99));

  const followUps = live.filter((r) => r.isFollowUp && r.promptTokens > 0);
  const followUpPrompt = followUps.reduce((n, r) => n + r.promptTokens, 0);
  const followUpCached = followUps.reduce((n, r) => n + r.cachedTokens, 0);
  const followUpCacheHitShare = followUpPrompt > 0 ? followUpCached / followUpPrompt : 0;

  const totalSpendUsd = Math.round(records.reduce((n, r) => n + r.costUsd, 0) * 1_000_000) / 1_000_000;
  const restraintViolations = records.reduce((n, r) => n + r.restraintViolations, 0);
  const engineNameLeaks = records.filter((r) => r.engineNameLeak).length;
  const controlPaidCalls = controls.reduce((n, r) => n + r.llmCalls, 0);

  const disclosureRows = controls.filter((r) => r.expectConfirmQuotaRequired);
  const quotaDisclosurePassed =
    disclosureRows.length > 0 && disclosureRows.every((r) => r.confirmQuotaRequired && r.llmCalls === 0);
  const cacheEntriesVerified = opts?.cacheEntriesVerified ?? true;

  const gates: CanaryGateCheck[] = [
    {
      id: 'query_cap',
      label: 'Live Tier 2 query cap',
      passed: live.length > 0 && live.length <= g.maxLiveQueries,
      actual: `${live.length}`,
      threshold: `1..${g.maxLiveQueries}`,
    },
    {
      id: 'controls_zero_cost',
      label: 'Control queries (policy & Tier 1) incur 0 LLM calls',
      passed: controlPaidCalls === 0,
      actual: `${controlPaidCalls} calls`,
      threshold: '0 calls',
    },
    {
      id: 'quota_disclosure',
      label: 'Pre-tap quota disclosure (confirmQuotaRequired=true, 0 LLM calls)',
      passed: quotaDisclosurePassed,
      actual: quotaDisclosurePassed ? 'verified' : 'failed',
      threshold: 'verified',
    },
    {
      id: 'spend_cap',
      label: 'Total USD spend',
      passed: totalSpendUsd < g.maxSpendUsd,
      actual: `$${totalSpendUsd.toFixed(4)}`,
      threshold: `< $${g.maxSpendUsd.toFixed(2)}`,
    },
    {
      id: 'median_latency',
      label: 'Median latency',
      passed: medianLatencyMs <= g.maxMedianLatencyMs,
      actual: `${medianLatencyMs} ms`,
      threshold: `<= ${g.maxMedianLatencyMs} ms`,
    },
    {
      id: 'p99_latency',
      label: 'p99 latency',
      passed: p99LatencyMs < g.maxP99LatencyMs,
      actual: `${p99LatencyMs} ms`,
      threshold: `< ${g.maxP99LatencyMs} ms`,
    },
    {
      id: 'prefix_cache_hit',
      label: 'Follow-up prefix cache hit share',
      passed: followUps.length > 0 && followUpCacheHitShare > g.minFollowUpCacheHitShare,
      actual: `${(followUpCacheHitShare * 100).toFixed(1)}%`,
      threshold: `> ${(g.minFollowUpCacheHitShare * 100).toFixed(0)}%`,
    },
    {
      id: 'restraint_violations',
      label: 'Rahu Kaal / Hard Restraint violations',
      passed: restraintViolations <= g.maxRestraintViolations,
      actual: `${restraintViolations}`,
      threshold: `${g.maxRestraintViolations}`,
    },
    {
      id: 'engine_leaks',
      label: 'Leaked engine names (Radha / pyjhora / jhora)',
      passed: engineNameLeaks <= g.maxEngineNameLeaks,
      actual: `${engineNameLeaks}`,
      threshold: `${g.maxEngineNameLeaks}`,
    },
    {
      id: 'cache_recycle_ledger',
      label: `Explicit cache ledger verified (${g.recycleMinutes}-min recycle)`,
      passed: cacheEntriesVerified,
      actual: cacheEntriesVerified ? 'verified' : 'unverified',
      threshold: 'verified',
    },
  ];

  return {
    passed: gates.every((x) => x.passed),
    summary: {
      controlCount: controls.length,
      liveCount: live.length,
      liveAiVerifiedCount: liveAiVerified.length,
      medianLatencyMs,
      p99LatencyMs,
      followUpCacheHitShare: Math.round(followUpCacheHitShare * 1000) / 1000,
      totalSpendUsd,
      restraintViolations,
      engineNameLeaks,
      controlPaidCalls,
      quotaDisclosurePassed,
      cacheEntriesVerified,
    },
    gates,
  };
}

export function formatCanaryReportMarkdown(
  report: CanaryGateReport,
  meta: { mode: 'dry-run' | 'live'; model: string; place: string; runAt: string },
): string {
  const lines = [
    `# Happy Hours WP2 Stage 2.4 Canary Report (${meta.mode.toUpperCase()})`,
    '',
    `- **Run At:** ${meta.runAt}`,
    `- **Mode:** \`${meta.mode}\``,
    `- **Model:** \`${meta.model}\``,
    `- **Place:** ${meta.place}`,
    `- **Overall Verdict:** **${report.passed ? 'PASS' : 'FAIL'}**`,
    '',
    '## Stage 2.4 Gate Scorecard',
    '',
    '| Gate | Actual | Threshold | Status |',
    '|---|---:|---:|---|',
    ...report.gates.map((g) => `| ${g.label} | ${g.actual} | ${g.threshold} | ${g.passed ? 'PASS' : 'FAIL'} |`),
    '',
    '## Summary',
    '',
    `- Control queries (0 paid calls): ${report.summary.controlCount} (${report.summary.controlPaidCalls} LLM calls)`,
    `- Live Tier 2 queries: ${report.summary.liveCount} (${report.summary.liveAiVerifiedCount} AI-verified)`,
    `- Latency: median ${report.summary.medianLatencyMs} ms, p99 ${report.summary.p99LatencyMs} ms`,
    `- Follow-up prefix cache hit share: ${(report.summary.followUpCacheHitShare * 100).toFixed(1)}%`,
    `- Total spend: $${report.summary.totalSpendUsd.toFixed(4)}`,
  ];
  return lines.join('\n') + '\n';
}
