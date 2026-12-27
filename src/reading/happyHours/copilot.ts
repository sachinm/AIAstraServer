/**
 * Tier 2 Happy Hours Muhurta Copilot (`happy_hours.copilot`, SPEC.md §4.2).
 * Handles compound, multi-act, comparative, and multi-day questions over `PersonalTimingPack` + pure `tools.ts`,
 * verified strictly by `verifier.ts`, wrapped with `withCacheLease`, `withAgentRun`, `outputBudget`, `QuestionGate`,
 * and `informIndividualCacheUsed`. Falls back transparently to Tier 1 `fallback` with quota released on any failure.
 */
import type { PrismaClient } from '@prisma/client';
import { withAgentRun } from '../../agents/registry.js';
import { effectivePlan } from '../../billing/plans.js';
import { readFeatureOverrides, type FeatureState } from '../../boards/features.js';
import { questionGate, type PlanStatus, type QuestionTicket } from '../../billing/questionGate.js';
import {
  getHappyHoursAiMaxOutputTokens,
  getHappyHoursAiMaxToolRounds,
  getHappyHoursAiModel,
  getHappyHoursAiTimeoutMs,
  getReadingSpendCapUsd,
  isHappyHoursAiEnabled,
} from '../../config/env.js';
import type { AskContext, AskReply } from '../luckyTimes/ask.js';
import type { DayRow, PersonalDay } from '../luckyTimes/windows.js';
import { outputBudget } from '../cardChat/answer.js';
import { withCacheLease } from '../llm/cacheLease.js';
import { informIndividualCacheUsed } from '../llm/cacheSweep.js';
import { callGemini, type GeminiCallOptions, type GeminiResult } from '../llm/gemini.js';
import { modelFor } from '../llm/models.js';
import { promptText } from '../slices/natalPrefix.js';
import {
  checkTimeTool,
  explainRulesTool,
  findTimesTool,
  getDayTool,
  getMonthTool,
  type DayBundle,
} from './tools.js';
import {
  COPILOT_RESPONSE_SCHEMA,
  HAPPY_HOURS_COPILOT_AGENT,
  HAPPY_HOURS_COPILOT_PROMPT,
  HAPPY_HOURS_COPILOT_TECHNIQUE,
  type CopilotRawResponse,
  type PersonalTimingPack,
  type QuotaNotice,
  type ToolCallRecord,
  type ToolCallSpec,
} from './types.js';
import { verifyCopilotReply } from './verifier.js';

export interface CopilotDeps {
  prisma: PrismaClient;
  /** Injectable test seam; defaults to `callGemini` so unit/eval tests make zero paid calls. */
  call?: (o: GeminiCallOptions) => Promise<GeminiResult>;
  capUsd?: number;
  informUsed?: Parameters<typeof informIndividualCacheUsed>[1];
  now?: () => Date;
}

export const HAPPY_HOURS_AI_FEATURE_KEY = 'feature.happy_hours.ai';

export type HappyHoursAiAccessSource =
  | 'override_on'
  | 'override_off'
  | 'override_premium'
  | 'override_premium_locked'
  | 'env';

export interface HappyHoursAiAccess {
  enabled: boolean;
  source: HappyHoursAiAccessSource;
}

function hasFeatureOverrideDelegate(prisma: PrismaClient): boolean {
  const p = prisma as unknown as { userFeatureOverride?: { findMany?: unknown } } | null;
  return typeof p?.userFeatureOverride?.findMany === 'function';
}

/**
 * Resolves whether Tier 2 Happy Hours AI Copilot is active for a specific user (WP2 Stage 2.4 / 2.5).
 * Precedence: newest `user_feature_overrides` row for `feature.happy_hours.ai` (`on` | `off` | `premium`)
 * overrides global `HAPPY_HOURS_AI` env. Fails closed to global env on DB read error so Tier 1 never breaks.
 */
export async function resolveHappyHoursAiAccess(
  prisma: PrismaClient,
  userId: string,
  opts?: {
    featureOverrides?: (prisma: PrismaClient, userId: string) => Promise<Map<string, FeatureState>>;
    now?: () => Date;
  },
): Promise<HappyHoursAiAccess> {
  let override: FeatureState | undefined;
  try {
    if (opts?.featureOverrides) {
      override = (await opts.featureOverrides(prisma, userId)).get(HAPPY_HOURS_AI_FEATURE_KEY);
    } else if (hasFeatureOverrideDelegate(prisma)) {
      override = (await readFeatureOverrides(prisma, userId)).get(HAPPY_HOURS_AI_FEATURE_KEY);
    }
  } catch {
    override = undefined;
  }

  if (override === 'on') return { enabled: true, source: 'override_on' };
  if (override === 'off') return { enabled: false, source: 'override_off' };
  if (override === 'premium') {
    const db = prisma as unknown as {
      billingAccount?: {
        findUnique?: (args: {
          where: { user_id: string };
          select: { is_paid: true; paid_plan: true; paid_until: true };
        }) => Promise<{ is_paid: boolean; paid_plan: string | null; paid_until: Date | null } | null>;
      };
    };
    if (typeof db?.billingAccount?.findUnique !== 'function') {
      return { enabled: false, source: 'override_premium_locked' };
    }
    try {
      const acct = await db.billingAccount.findUnique({
        where: { user_id: userId },
        select: { is_paid: true, paid_plan: true, paid_until: true },
      });
      const plan = effectivePlan(acct, opts?.now?.() ?? new Date());
      return plan === 'plus' || plan === 'unlimited'
        ? { enabled: true, source: 'override_premium' }
        : { enabled: false, source: 'override_premium_locked' };
    } catch {
      return { enabled: false, source: 'override_premium_locked' };
    }
  }

  return { enabled: isHappyHoursAiEnabled(), source: 'env' };
}

export interface CopilotOpts {
  userId: string;
  kundliId?: string | null;
  question: string;
  date: string;
  nowDate?: string;
  nowMin?: number;
  context: AskContext;
  pack: PersonalTimingPack;
  initialTools: ToolCallRecord[];
  dayRowsByDate: Map<string, { row: DayRow; personal?: PersonalDay }>;
  fallback: AskReply;
  confirmQuota?: boolean;
  aiAccessSource?: HappyHoursAiAccessSource;
}

export type CopilotOutcome =
  | { status: 'quota_exhausted'; usage: PlanStatus }
  | ({ status: 'ok' } & AskReply);

const VALID_TOOLS = new Set<ToolCallSpec['tool']>([
  'get_day',
  'get_month',
  'check_time',
  'find_times',
  'explain_rules',
]);

/** Normalizes flat Gemini `COPILOT_RESPONSE_SCHEMA` toolCalls items into `{ tool, args }`. */
export function normalizeToolCall(item: unknown): ToolCallSpec | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.tool !== 'string' || !VALID_TOOLS.has(obj.tool as ToolCallSpec['tool'])) return null;
  const tool = obj.tool as ToolCallSpec['tool'];
  if (obj.args && typeof obj.args === 'object' && !Array.isArray(obj.args)) {
    return { tool, args: obj.args as Record<string, unknown> };
  }
  const args: Record<string, unknown> = {};
  for (const k of ['date', 'from', 'to', 'days', 'act', 'minute', 'windowKey'] as const) {
    if (obj[k] !== undefined) args[k] = obj[k];
  }
  return { tool, args };
}

function executeToolCall(
  spec: ToolCallSpec,
  dayRowsByDate: Map<string, { row: DayRow; personal?: PersonalDay }>,
  defaultDate: string,
  nowDate: string,
  nowMin: number,
): ToolCallRecord {
  const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

  switch (spec.tool) {
    case 'get_day': {
      const d = isIso(spec.args.date) ? spec.args.date : defaultDate;
      const entry = dayRowsByDate.get(d);
      if (!entry) {
        return { tool: 'get_day', args: { date: d }, allowedClocks: [], allowedDates: [], result: { error: 'date_not_loaded', date: d } };
      }
      const res = getDayTool(entry.row, entry.personal, d === nowDate ? nowMin : null, { date: d });
      return {
        tool: 'get_day',
        args: { date: d },
        allowedClocks: res.allowedClocks,
        allowedDates: res.allowedDates,
        result: {
          date: res.date,
          weekday: res.day.weekday,
          sunrise: res.day.sunrise,
          sunset: res.day.sunset,
          ruling: res.day.ruling,
          limbs: res.day.limbs.map((l) => ({ limb: l.limb, name: l.name, from: l.from, to: l.to, then: l.then, favours: l.favours, forbids: l.forbids })),
          timings: res.day.timings,
          begin: res.day.begin,
          restraints: res.restraints,
          dayLongRestraints: res.dayLongRestraints,
          forYou: res.day.forYou,
        },
      };
    }
    case 'get_month': {
      const from = isIso(spec.args.from) ? spec.args.from : nowDate;
      const daysLimit = typeof spec.args.days === 'number' && spec.args.days > 0 ? Math.min(30, Math.round(spec.args.days)) : 10;
      const bundles: DayBundle[] = [...dayRowsByDate.entries()]
        .filter(([d]) => d >= from)
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(0, daysLimit)
        .map(([date, v]) => ({ date, row: v.row, personal: v.personal }));
      const res = getMonthTool(bundles, from, nowDate, { limit: daysLimit });
      return { tool: 'get_month', args: { from, days: daysLimit }, allowedClocks: res.allowedClocks, allowedDates: res.allowedDates, result: res };
    }
    case 'check_time': {
      const d = isIso(spec.args.date) ? spec.args.date : defaultDate;
      const minute = typeof spec.args.minute === 'number' && Number.isFinite(spec.args.minute) ? Math.round(spec.args.minute) : nowMin;
      const actId = typeof spec.args.act === 'string' ? spec.args.act : null;
      const entry = dayRowsByDate.get(d);
      if (!entry) {
        return { tool: 'check_time', args: { date: d, minute, act: actId }, allowedClocks: [], allowedDates: [], result: { error: 'date_not_loaded', date: d } };
      }
      const nextDays: DayBundle[] = [...dayRowsByDate.entries()]
        .filter(([nd]) => nd > d)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => ({ date, row: v.row, personal: v.personal }));
      const res = checkTimeTool(entry.row, entry.personal, actId, d, minute, { nowDate, nowMin, nextDays });
      return { tool: 'check_time', args: { date: d, minute, act: actId }, allowedClocks: res.allowedClocks, allowedDates: res.allowedDates, result: res };
    }
    case 'find_times': {
      const sorted = [...dayRowsByDate.keys()].sort();
      const from = isIso(spec.args.from) ? spec.args.from : (sorted[0] ?? nowDate);
      const to = isIso(spec.args.to) ? spec.args.to : (sorted[sorted.length - 1] ?? from);
      const actId = typeof spec.args.act === 'string' ? spec.args.act : null;
      const bundles: DayBundle[] = sorted
        .filter((d) => d >= from && d <= to)
        .map((date) => ({ date, ...dayRowsByDate.get(date)! }));
      const res = findTimesTool(bundles, actId, from, to, { nowDate, nowMin, limit: 5 });
      return { tool: 'find_times', args: { from, to, act: actId }, allowedClocks: res.allowedClocks, allowedDates: res.allowedDates, result: res };
    }
    case 'explain_rules': {
      const d = isIso(spec.args.date) ? spec.args.date : defaultDate;
      const windowKey = typeof spec.args.windowKey === 'string' ? spec.args.windowKey : undefined;
      const entry = dayRowsByDate.get(d);
      if (!entry) {
        return { tool: 'explain_rules', args: { date: d, windowKey }, allowedClocks: [], allowedDates: [], result: { error: 'date_not_loaded', date: d } };
      }
      const res = explainRulesTool(entry.row, entry.personal, windowKey);
      return { tool: 'explain_rules', args: { date: d, windowKey }, allowedClocks: res.allowedClocks, allowedDates: res.allowedDates, result: res };
    }
  }
}

function buildSuffix(opts: CopilotOpts, toolRecords: readonly ToolCallRecord[], retryViolations?: readonly string[]): string {
  const lines: string[] = [
    `TODAY: ${opts.pack.today} · FOCUS_DATE: ${opts.date} · PLACE: ${opts.pack.placeLabel} (${opts.pack.tzName})`,
    `CONTEXT: ${JSON.stringify(opts.context)}`,
    `DECLINED_TOPICS (never mention): ${opts.pack.declinedTopics.length ? opts.pack.declinedTopics.join(', ') : 'none'}`,
    `CONFIRMED_FACTS: ${opts.pack.factsSummary.length ? opts.pack.factsSummary.join('; ') : 'none'}`,
    `PAST_OUTCOMES: ${opts.pack.pastOutcomesSummary.length ? opts.pack.pastOutcomesSummary.join('; ') : 'none'}`,
    `TOOL_OUTPUTS (${toolRecords.length}):`,
    ...toolRecords.map((r, i) =>
      `[${i + 1}] ${r.tool}(${JSON.stringify(r.args)}) allowedDates=${JSON.stringify(r.allowedDates)} allowedClocks=${JSON.stringify(r.allowedClocks)}\n${JSON.stringify(r.result)}`,
    ),
    `QUESTION: ${opts.question}`,
  ];
  if (retryViolations?.length) {
    lines.push(
      `REPAIR_REQUIRED: Your previous answer failed strict verification (${retryViolations.join(', ')}). Fix every violation: cite ONLY verbatim dates and clocks from TOOL_OUTPUTS, ensure zero restraint overlap on shubh:true rows and rememberOffer, <=5 card rows, <=1 question mark, and no % / x/10 / weather / engine terms.`,
    );
  }
  return lines.join('\n\n');
}

function hasQuotaDelegates(prisma: PrismaClient): boolean {
  const p = prisma as unknown as { billingAccount?: unknown; questionUsage?: unknown } | null;
  return Boolean(p?.billingAccount && p?.questionUsage);
}

function parseCopilotJson(text: string): CopilotRawResponse | null {
  const clean = text.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  if (!clean) return null;
  try {
    return JSON.parse(clean) as CopilotRawResponse;
  } catch {
    return null;
  }
}

export async function answerWithCopilot(deps: CopilotDeps, opts: CopilotOpts): Promise<CopilotOutcome> {
  const nowDate = opts.nowDate ?? opts.pack.today;
  const nowMin = opts.nowMin ?? 720;
  const gate = hasQuotaDelegates(deps.prisma) ? questionGate(deps.prisma, deps.now ? { now: deps.now } : undefined) : null;
  const status = gate ? await gate.getStatus(opts.userId).catch(() => null) : null;

  if (status && status.remaining !== null) {
    if (status.remaining <= 0) {
      return { status: 'quota_exhausted', usage: status };
    }
    if (opts.confirmQuota === false) {
      const notice: QuotaNotice = {
        uses: 1,
        remaining: status.remaining,
        limit: status.limit,
        line:
          status.limit !== null
            ? `Uses 1 of your ${status.limit} questions this month`
            : `Uses 1 question (${status.remaining} remaining)`,
      };
      return {
        status: 'ok',
        say:
          status.limit !== null
            ? `This question uses 1 of your ${status.limit} questions this month (${status.remaining} left).`
            : `This question uses 1 question (${status.remaining} left).`,
        context: opts.context,
        tier: 'policy',
        confirmQuotaRequired: true,
        quotaNotice: notice,
      };
    }
  }

  const held = gate
    ? await gate.reserve(opts.userId)
    : ({ ok: true, ticket: { id: null, periodStart: null, userId: opts.userId } as QuestionTicket } as const);
  if (!held.ok) {
    return { status: 'quota_exhausted', usage: held.usage };
  }

  let settled = false;
  const releaseTicket = async () => {
    if (!settled && gate) {
      settled = true;
      await gate.release(held.ticket).catch(() => {});
    }
  };
  const commitTicket = async () => {
    if (!settled && gate) {
      settled = true;
      await gate.commit(held.ticket).catch(() => {});
    }
  };

  const fallbackReply = (): CopilotOutcome => {
    const notice: QuotaNotice | undefined = status
      ? { uses: 0, remaining: status.remaining, limit: status.limit, line: null }
      : undefined;
    return {
      status: 'ok',
      ...opts.fallback,
      tier: opts.fallback.tier ?? 'deterministic',
      ...(notice ? { quotaNotice: notice } : {}),
    };
  };

  const model = getHappyHoursAiModel() || modelFor('fast');
  const system =
    promptText(HAPPY_HOURS_COPILOT_PROMPT) ||
    'You are the Happy Hours Muhurta Copilot. Return strict JSON matching the schema. Cite only verbatim tool clocks and dates.';
  const cap = deps.capUsd ?? getReadingSpendCapUsd();
  const maxOut = getHappyHoursAiMaxOutputTokens();
  const maxToolRounds = getHappyHoursAiMaxToolRounds();
  const timeoutMs = getHappyHoursAiTimeoutMs();
  const initialSuffix = buildSuffix(opts, opts.initialTools);
  const budget = outputBudget(model, system.length + opts.pack.stablePrefix.length + initialSuffix.length, cap, maxOut);

  if (budget.maxOutputTokens < 128) {
    await releaseTicket();
    return fallbackReply();
  }

  const cacheOwner = { userId: opts.userId, kundliId: opts.kundliId ?? null };
  const callFn = deps.call ?? callGemini;

  try {
    const result = await withCacheLease(
      cacheOwner,
      'happy_hours.copilot',
      () =>
        withAgentRun(
          deps.prisma,
          HAPPY_HOURS_COPILOT_AGENT,
          {
            userId: opts.userId,
            kundliId: opts.kundliId ?? null,
            technique: HAPPY_HOURS_COPILOT_TECHNIQUE,
            task: 'happy_hours.copilot',
            input: {
              hasAct: Boolean(opts.context.act),
              hasDate: Boolean(opts.date),
              packTokens: opts.pack.estimatedPrefixTokens,
              initialTools: opts.initialTools.length,
              confirmQuota: opts.confirmQuota !== false,
              accessSource: opts.aiAccessSource ?? 'env',
            },
          },
          async () => {
            const startedAt = Date.now();
            const toolRecords: ToolCallRecord[] = [...opts.initialTools];
            let rounds = 0;
            let toolsCalled = 0;
            let retried = false;
            let retryViolations: string[] | undefined;
            let lastResult: GeminiResult | null = null;
            let verifiedOutcome: CopilotOutcome | null = null;
            let usageModel: string | null = null;
            let totalPromptTokens = 0;
            let totalCachedTokens = 0;
            let totalOutputTokens = 0;
            let totalThoughtTokens = 0;

            const maxCalls = maxToolRounds + 2;
            for (let step = 0; step < maxCalls; step++) {
              const elapsed = Date.now() - startedAt;
              const remainingMs = timeoutMs - elapsed;
              if (remainingMs < 500) break;

              rounds += 1;
              const suffix = buildSuffix(opts, toolRecords, retryViolations);
              const callBudget = outputBudget(
                model,
                system.length + opts.pack.stablePrefix.length + suffix.length,
                cap,
                maxOut,
              );
              if (callBudget.maxOutputTokens < 128) break;

              const g = await callFn({
                model,
                node: HAPPY_HOURS_COPILOT_AGENT,
                system,
                parts: [opts.pack.stablePrefix, suffix],
                responseSchema: COPILOT_RESPONSE_SCHEMA,
                thinking: 'low',
                maxOutputTokens: callBudget.maxOutputTokens,
                timeoutMs: remainingMs,
                cachePrefix: true,
                cacheOwner,
              });
              lastResult = g;
              if (g.usage) {
                usageModel = g.usage.model || usageModel;
                totalPromptTokens += g.usage.promptTokens || 0;
                totalCachedTokens += g.usage.cachedTokens || 0;
                totalOutputTokens += g.usage.outputTokens || 0;
                totalThoughtTokens += g.usage.thoughtTokens || 0;
              }

              const parsed = parseCopilotJson(g.text);
              if (!parsed) {
                if (!retried && Date.now() - startedAt < 6_000) {
                  retried = true;
                  retryViolations = ['invalid_json'];
                  continue;
                }
                break;
              }

              if (parsed.mode === 'tool_request') {
                if (toolsCalled >= maxToolRounds || !Array.isArray(parsed.toolCalls) || parsed.toolCalls.length === 0) {
                  if (!retried && Date.now() - startedAt < 6_000) {
                    retried = true;
                    retryViolations = ['tool_budget_reached_return_answer'];
                    continue;
                  }
                  break;
                }
                toolsCalled += 1;
                for (const rawItem of parsed.toolCalls.slice(0, 4)) {
                  const spec = normalizeToolCall(rawItem);
                  if (!spec) continue;
                  toolRecords.push(executeToolCall(spec, opts.dayRowsByDate, opts.date, nowDate, nowMin));
                }
                retryViolations = undefined;
                continue;
              }

              const verified = verifyCopilotReply(parsed, { toolRecords, dayRowsByDate: opts.dayRowsByDate });
              if (verified.ok && verified.sanitized) {
                await commitTicket();
                const remainingAfter = status?.remaining != null ? Math.max(0, status.remaining - 1) : null;
                const notice: QuotaNotice | undefined = status
                  ? {
                      uses: 1,
                      remaining: remainingAfter,
                      limit: status.limit,
                      line:
                        status.limit !== null && remainingAfter !== null
                          ? `${remainingAfter} of ${status.limit} questions remaining this month`
                          : null,
                    }
                  : undefined;
                verifiedOutcome = {
                  status: 'ok',
                  say: verified.sanitized.say,
                  ...(verified.sanitized.card ? { card: verified.sanitized.card } : {}),
                  ...(verified.sanitized.why.length ? { why: verified.sanitized.why } : {}),
                  ...(verified.sanitized.ask ? { ask: verified.sanitized.ask } : {}),
                  ...(verified.sanitized.show ? { show: verified.sanitized.show } : {}),
                  ...(verified.sanitized.rememberOffer !== undefined
                    ? { rememberOffer: verified.sanitized.rememberOffer }
                    : {}),
                  context: opts.context,
                  tier: 'ai',
                  ...(notice ? { quotaNotice: notice } : {}),
                };
                break;
              }

              if (!retried && Date.now() - startedAt < 6_000) {
                retried = true;
                retryViolations = verified.violations;
                continue;
              }
              break;
            }

            if (!verifiedOutcome) {
              await releaseTicket();
              verifiedOutcome = fallbackReply();
            }

            const cacheHitPct =
              totalPromptTokens > 0 ? Math.round((totalCachedTokens / totalPromptTokens) * 1000) / 10 : 0;

            return {
              value: verifiedOutcome,
              usage: usageModel
                ? {
                    model: usageModel,
                    promptTokens: totalPromptTokens,
                    cachedTokens: totalCachedTokens,
                    outputTokens: totalOutputTokens,
                    thoughtTokens: totalThoughtTokens,
                  }
                : undefined,
              output: {
                verified: verifiedOutcome.status === 'ok' && verifiedOutcome.tier === 'ai',
                rounds,
                toolsCalled,
                fallbackUsed: verifiedOutcome.status === 'ok' && verifiedOutcome.tier !== 'ai',
                totalPromptTokens,
                totalCachedTokens,
                cacheHitPct,
                chars: lastResult?.text.length ?? 0,
                finish: lastResult?.finishReason ?? null,
              },
            };
          },
        ),
      { record: false },
    );

    if (result.status === 'ok' && result.tier === 'ai') {
      try {
        informIndividualCacheUsed(cacheOwner, deps.informUsed);
      } catch {
        // never fail a reply over cache recycler scheduling
      }
    }
    return result;
  } catch {
    await releaseTicket();
    return fallbackReply();
  }
}
