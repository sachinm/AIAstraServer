import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import {
  computeRecordCostUsd,
  evaluateCanaryGates,
  formatCanaryReportMarkdown,
  hasEngineNameLeak,
  WP2_CANARY_GATES,
  WP2_CONTROL_QUERIES,
  WP2_LIVE_CANARY_QUERIES,
  type CanaryQueryRecord,
} from '../../../../src/reading/happyHours/canary.js';
import {
  HAPPY_HOURS_AI_FEATURE_KEY,
  resolveHappyHoursAiAccess,
} from '../../../../src/reading/happyHours/copilot.js';
import { askPanchang } from '../../../../src/reading/luckyTimes/ask.js';
import { buildDay, clock12 } from '../../../../src/reading/luckyTimes/panchangDay.js';
import { setPlace, type LuckyDeps } from '../../../../src/reading/luckyTimes/service.js';
import type { DayRow } from '../../../../src/reading/luckyTimes/windows.js';
import { fakeLuckyPrisma } from '../../../helpers/fakeLuckyPrisma.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };

const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!;
const nov09Built = buildDay(nov09, undefined, 12 * 60);
const bestWin = nov09Built.ruling.best ?? nov09Built.begin[0]!;
const bestFrom = clock12(bestWin.from);
const bestTo = clock12(bestWin.to);

const GRADE_DAYS = fixture.days.map((d) => ({
  date: d.date,
  tara: { name: 'Sampat', good: true },
  chandra_bala: { house_from_moon: 3, good: true },
  grade: 'good',
  planets: {
    Mo: { sign_index: 3, natal_house: 4, house_from_moon: 3, house_from_sun: 2, retrograde: false },
    Su: { sign_index: 6, natal_house: 7, house_from_moon: 4, house_from_sun: 1, retrograde: false },
  },
}));

describe('WP2 per-user feature.happy_hours.ai override resolution', () => {
  const prevAi = process.env.HAPPY_HOURS_AI;

  afterEach(() => {
    if (prevAi === undefined) delete process.env.HAPPY_HOURS_AI;
    else process.env.HAPPY_HOURS_AI = prevAi;
  });

  it('staff override "on" enables Tier 2 AI while global HAPPY_HOURS_AI=0', async () => {
    process.env.HAPPY_HOURS_AI = '0';
    const prisma = {
      userFeatureOverride: {
        findMany: async () => [{ key: HAPPY_HOURS_AI_FEATURE_KEY, state: 'on' }],
      },
    } as unknown as PrismaClient;

    const access = await resolveHappyHoursAiAccess(prisma, 'staff-1');
    expect(access).toEqual({ enabled: true, source: 'override_on' });
  });

  it('per-user override "off" disables Tier 2 AI even when global HAPPY_HOURS_AI=1', async () => {
    process.env.HAPPY_HOURS_AI = '1';
    const prisma = {
      userFeatureOverride: {
        findMany: async () => [{ key: HAPPY_HOURS_AI_FEATURE_KEY, state: 'off' }],
      },
    } as unknown as PrismaClient;

    const access = await resolveHappyHoursAiAccess(prisma, 'user-kill');
    expect(access).toEqual({ enabled: false, source: 'override_off' });
  });

  it('override "premium" unlocks for plus/unlimited and stays locked for free plan', async () => {
    process.env.HAPPY_HOURS_AI = '0';
    process.env.PLAN_FREE_QUESTIONS = '5';
    process.env.PLAN_PLUS_QUESTIONS = '50';
    const makePrisma = (plan: 'free' | 'plus' | 'unlimited') =>
      ({
        userFeatureOverride: {
          findMany: async () => [{ key: HAPPY_HOURS_AI_FEATURE_KEY, state: 'premium' }],
        },
        auth: {
          findUnique: async () => ({ role: 'user' }),
        },
        billingAccount: {
          findUnique: async () => ({
            user_id: `u-${plan}`,
            desired_plan: plan,
            desired_interval: plan === 'free' ? null : 'month',
            is_paid: plan !== 'free',
            paid_plan: plan === 'free' ? null : plan,
            paid_interval: plan === 'free' ? null : 'month',
            paid_since: plan === 'free' ? null : new Date('2026-10-01T00:00:00Z'),
            paid_until: plan === 'free' ? null : new Date('2027-10-01T00:00:00Z'),
            question_quota: plan === 'unlimited' ? null : plan === 'plus' ? 50 : 5,
          }),
        },
        questionUsage: {
          findUnique: async () => null,
          count: async () => 0,
        },
      }) as unknown as PrismaClient;

    expect(await resolveHappyHoursAiAccess(makePrisma('free'), 'u-free')).toEqual({
      enabled: false,
      source: 'override_premium_locked',
    });
    expect(await resolveHappyHoursAiAccess(makePrisma('plus'), 'u-plus')).toEqual({
      enabled: true,
      source: 'override_premium',
    });
    expect(await resolveHappyHoursAiAccess(makePrisma('unlimited'), 'u-unlim')).toEqual({
      enabled: true,
      source: 'override_premium',
    });
  });

  it('falls back to global HAPPY_HOURS_AI env when no override exists or DB throws', async () => {
    process.env.HAPPY_HOURS_AI = '0';
    const emptyPrisma = {
      userFeatureOverride: { findMany: async () => [] },
    } as unknown as PrismaClient;
    expect(await resolveHappyHoursAiAccess(emptyPrisma, 'u1')).toEqual({ enabled: false, source: 'env' });

    process.env.HAPPY_HOURS_AI = '1';
    const failingPrisma = {
      userFeatureOverride: {
        findMany: async () => {
          throw new Error('db timeout');
        },
      },
    } as unknown as PrismaClient;
    expect(await resolveHappyHoursAiAccess(failingPrisma, 'u1')).toEqual({ enabled: true, source: 'env' });
  });
});

describe('WP2 askPanchang staff canary routing & multi-round token accounting', () => {
  const prevAi = process.env.HAPPY_HOURS_AI;
  const prevFree = process.env.PLAN_FREE_QUESTIONS;
  let deps: LuckyDeps;
  let recordedRuns: Array<{ usage?: Record<string, unknown>; output?: Record<string, unknown>; input?: Record<string, unknown> }>;

  beforeEach(async () => {
    process.env.HAPPY_HOURS_AI = '0';
    process.env.PLAN_FREE_QUESTIONS = '25';
    recordedRuns = [];
    const { prisma } = fakeLuckyPrisma();
    const p = prisma as unknown as Record<string, unknown>;
    p.agentRun = {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        recordedRuns.push({
          input: data.input_summary as Record<string, unknown> | undefined,
          output: data.output_summary as Record<string, unknown> | undefined,
          usage: {
            model: data.model,
            promptTokens: data.prompt_tokens,
            cachedTokens: data.cached_tokens,
            outputTokens: data.output_tokens,
            thoughtTokens: data.thought_tokens,
          },
        });
        return { id: `run-${recordedRuns.length}` };
      },
    };
    deps = {
      prisma,
      now: () => new Date('2026-11-09T18:00:00Z'),
      natalFor: async () => ({
        kundliId: 'k-wp2',
        fields: {
          natal_lat: 37.34,
          natal_lon: -121.89,
          natal_tz: -8,
          natal_year: 1986,
          natal_month: 5,
          natal_day: 14,
          natal_hour: 9,
          natal_minute: 30,
          natal_second: 0,
        },
      }),
      engine: async (type) => (type === 'daily_grade' ? { days: GRADE_DAYS } : { days: fixture.days }),
    };
    await setPlace(deps, 'staff-u', 'sanjose');
  });

  afterEach(() => {
    if (prevAi === undefined) delete process.env.HAPPY_HOURS_AI;
    else process.env.HAPPY_HOURS_AI = prevAi;
    if (prevFree === undefined) delete process.env.PLAN_FREE_QUESTIONS;
    else process.env.PLAN_FREE_QUESTIONS = prevFree;
  });

  it('routes staff account to Tier 2 AI while global HAPPY_HOURS_AI=0 and sums multi-round tokens', async () => {
    const mockCall = vi
      .fn()
      .mockResolvedValueOnce({
        text: JSON.stringify({
          mode: 'tool_request',
          toolCalls: [{ tool: 'get_day', date: '2026-11-09' }],
        }),
        finishReason: 'STOP',
        usage: {
          model: 'gemini-2.5-flash',
          promptTokens: 1500,
          cachedTokens: 0,
          outputTokens: 60,
          thoughtTokens: 20,
        },
      })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          mode: 'answer',
          say: `Today's clearest window for signing is ${bestWin.name} from ${bestFrom} to ${bestTo}.`,
          card: {
            kind: 'timing',
            title: 'Best Time to Sign',
            subtitle: '2026-11-09',
            rows: [
              {
                label: bestWin.name,
                detail: 'Clear of Rahu Kaal',
                date: '2026-11-09',
                from: bestWin.from,
                to: bestWin.to,
                timeText: `${bestFrom} to ${bestTo}`,
                shubh: true,
              },
            ],
          },
          why: [{ name: bestWin.name, detail: 'Clear window', source: 'Muhurta Chintamani' }],
          show: { view: 'aaj', date: '2026-11-09' },
        }),
        finishReason: 'STOP',
        usage: {
          model: 'gemini-2.5-flash',
          promptTokens: 1700,
          cachedTokens: 1360,
          outputTokens: 180,
          thoughtTokens: 40,
        },
      });

    const r = await askPanchang(
      deps,
      'staff-u',
      { text: 'Compare today and tomorrow for signing an agreement', confirmQuota: true },
      {
        call: mockCall,
        featureOverrides: async () => new Map([[HAPPY_HOURS_AI_FEATURE_KEY, 'on']]),
      },
    );

    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.tier).toBe('ai');
    expect(mockCall).toHaveBeenCalledTimes(2);
    expect(hasEngineNameLeak(r)).toBe(false);

    // Multi-round token summation: 1500+1700 = 3200 prompt, 0+1360 = 1360 cached, 60+180 = 240 output, 20+40 = 60 thought
    expect(recordedRuns.length).toBeGreaterThanOrEqual(1);
    const run = recordedRuns[recordedRuns.length - 1]!;
    expect(run.output).toMatchObject({
      verified: true,
      rounds: 2,
      toolsCalled: 1,
      totalPromptTokens: 3200,
      totalCachedTokens: 1360,
    });
  });

  it('keeps non-staff users on Tier 1 deterministic when global HAPPY_HOURS_AI=0', async () => {
    const mockCall = vi.fn();
    const r = await askPanchang(
      deps,
      'staff-u',
      { text: 'Compare today and tomorrow for signing an agreement', confirmQuota: true },
      {
        call: mockCall,
        featureOverrides: async () => new Map(),
      },
    );
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.tier).toBe('deterministic');
    expect(mockCall).not.toHaveBeenCalled();
  });
});

describe('WP2 Stage 2.4 Canary Corpus & Gate Evaluator', () => {
  it('defines exactly 20 live canary queries and 4 zero-cost control queries', () => {
    expect(WP2_LIVE_CANARY_QUERIES).toHaveLength(WP2_CANARY_GATES.maxLiveQueries);
    expect(WP2_CONTROL_QUERIES).toHaveLength(4);
    expect(WP2_CONTROL_QUERIES.some((q) => q.expectConfirmQuotaRequired)).toBe(true);
  });

  it('detects engine name leaks across say, card, why, and ask fields', () => {
    expect(hasEngineNameLeak({ say: 'Abhijit Muhurta runs from 11:45 am to 12:30 pm.' })).toBe(false);
    expect(hasEngineNameLeak({ say: 'Computed by Radha for today.' })).toBe(true);
    expect(hasEngineNameLeak({ say: 'Clear time.', why: [{ name: 'Rule', detail: 'From pyjhora', source: 'Test' }] })).toBe(true);
    expect(hasEngineNameLeak({ say: 'Clear time.', card: { kind: 'day', title: 'jhora day', rows: [] } })).toBe(true);
  });

  it('passes all Stage 2.4 gates on compliant 20-query run and renders markdown report', () => {
    const records: CanaryQueryRecord[] = [
      ...WP2_CONTROL_QUERIES.map((q) => ({
        id: q.id,
        kind: q.kind,
        category: q.category,
        isFollowUp: false,
        expectedTier: q.expectedTier,
        actualTier: q.expectedTier,
        confirmQuotaRequired: Boolean(q.expectConfirmQuotaRequired),
        expectConfirmQuotaRequired: Boolean(q.expectConfirmQuotaRequired),
        latencyMs: 20,
        llmCalls: 0,
        model: null,
        promptTokens: 0,
        cachedTokens: 0,
        outputTokens: 0,
        thoughtTokens: 0,
        costUsd: 0,
        restraintViolations: 0,
        engineNameLeak: false,
      })),
      ...WP2_LIVE_CANARY_QUERIES.map((q) => {
        const promptTokens = 1650;
        const cachedTokens = q.isFollowUp ? 1320 : 0;
        const outputTokens = 220;
        const thoughtTokens = 80;
        return {
          id: q.id,
          kind: q.kind,
          category: q.category,
          isFollowUp: Boolean(q.isFollowUp),
          expectedTier: q.expectedTier,
          actualTier: 'ai' as const,
          confirmQuotaRequired: false,
          expectConfirmQuotaRequired: false,
          latencyMs: q.isFollowUp ? 1850 : 2500,
          llmCalls: 1,
          model: 'gemini-2.5-flash',
          promptTokens,
          cachedTokens,
          outputTokens,
          thoughtTokens,
          costUsd: computeRecordCostUsd('gemini-2.5-flash', { promptTokens, cachedTokens, outputTokens, thoughtTokens }),
          restraintViolations: 0,
          engineNameLeak: false,
        };
      }),
    ];

    const report = evaluateCanaryGates(records, { cacheEntriesVerified: true });
    expect(report.passed).toBe(true);
    expect(report.summary.totalSpendUsd).toBeLessThan(0.15);
    expect(report.summary.followUpCacheHitShare).toBeGreaterThan(0.7);
    expect(report.summary.medianLatencyMs).toBeLessThanOrEqual(4000);
    expect(report.summary.p99LatencyMs).toBeLessThan(10000);

    const md = formatCanaryReportMarkdown(report, {
      mode: 'dry-run',
      model: 'gemini-2.5-flash',
      place: 'San Jose, US',
      runAt: '2026-12-27T04:00:00Z',
    });
    expect(md).toContain('**PASS**');
    expect(md).toContain('Stage 2.4 Gate Scorecard');
  });

  it('fails gates immediately on spend overrun, low cache hit, restraint violation, or engine leak', () => {
    const bad: CanaryQueryRecord[] = [
      {
        id: 'ctrl-04-quota-disclosure',
        kind: 'control',
        category: 'tier2_quota_disclosure',
        isFollowUp: false,
        expectedTier: 'policy',
        actualTier: 'policy',
        confirmQuotaRequired: true,
        expectConfirmQuotaRequired: true,
        latencyMs: 10,
        llmCalls: 0,
        model: null,
        promptTokens: 0,
        cachedTokens: 0,
        outputTokens: 0,
        thoughtTokens: 0,
        costUsd: 0,
        restraintViolations: 0,
        engineNameLeak: false,
      },
      {
        id: 'c01',
        kind: 'live',
        category: 'compare_days',
        isFollowUp: true,
        expectedTier: 'ai',
        actualTier: 'ai',
        confirmQuotaRequired: false,
        expectConfirmQuotaRequired: false,
        latencyMs: 11_200,
        llmCalls: 1,
        model: 'gemini-2.5-flash',
        promptTokens: 2000,
        cachedTokens: 400,
        outputTokens: 300,
        thoughtTokens: 100,
        costUsd: 0.2,
        restraintViolations: 1,
        engineNameLeak: true,
      },
    ];

    const report = evaluateCanaryGates(bad, { cacheEntriesVerified: false });
    expect(report.passed).toBe(false);
    const failedIds = report.gates.filter((x) => !x.passed).map((x) => x.id);
    expect(failedIds).toEqual(
      expect.arrayContaining([
        'spend_cap',
        'median_latency',
        'p99_latency',
        'prefix_cache_hit',
        'restraint_violations',
        'engine_leaks',
        'cache_recycle_ledger',
      ]),
    );
  });
});
