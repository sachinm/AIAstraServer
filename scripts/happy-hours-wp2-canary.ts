/**
 * WP2 Stage 2.4 Staff-Only Canary Runner & Staff Override Manager (docs/happy-hours/05-wp2-release-plan.md).
 *
 * SAFETY GUARDRAILS:
 * - Defaults to `--dry-run` (0 live Gemini calls, $0.00 spend).
 * - Live execution refuses to run unless ALL of:
 *     --live --confirm-spend-cap-usd=0.15 --user-id=<staffUserId>
 *   are explicitly provided after Sachin's explicit "yes".
 * - Global HAPPY_HOURS_AI remains 0; per-user override uses `user_feature_overrides` (`feature.happy_hours.ai`).
 *
 * Examples:
 *   npx tsx scripts/happy-hours-wp2-canary.ts --dry-run
 *   npx tsx scripts/happy-hours-wp2-canary.ts --enable-staff-override --user-id=<id> --set-by=<admin> --reason="WP2 Stage 2.4 canary"
 *   npx tsx scripts/happy-hours-wp2-canary.ts --disable-staff-override --user-id=<id> --set-by=<admin> --reason="WP2 Stage 2.4 rollback"
 *   npx tsx scripts/happy-hours-wp2-canary.ts --live --confirm-spend-cap-usd=0.15 --user-id=<id> --out docs/happy-hours/06-wp2-canary-report.md
 */
import 'dotenv/config';
import { writeFile } from 'node:fs/promises';
import { getHappyHoursAiModel } from '../src/config/env.js';
import {
  computeRecordCostUsd,
  evaluateCanaryGates,
  formatCanaryReportMarkdown,
  hasEngineNameLeak,
  WP2_CANARY_GATES,
  WP2_CONTROL_QUERIES,
  WP2_LIVE_CANARY_QUERIES,
  type CanaryQueryRecord,
} from '../src/reading/happyHours/canary.js';
import { HAPPY_HOURS_AI_FEATURE_KEY } from '../src/reading/happyHours/copilot.js';
import { callGemini, type GeminiCallOptions, type GeminiResult } from '../src/reading/llm/gemini.js';
import { modelFor } from '../src/reading/llm/models.js';
import { askPanchang } from '../src/reading/luckyTimes/ask.js';
import { buildDay, clock12 } from '../src/reading/luckyTimes/panchangDay.js';
import { restraints } from '../src/reading/luckyTimes/rules.js';
import type { DayRow } from '../src/reading/luckyTimes/windows.js';

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const inline = process.argv.find((a) => a.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function setStaffOverride(state: 'on' | 'off'): Promise<void> {
  const userId = arg('user-id');
  const setBy = arg('set-by') ?? 'staff-cli';
  const reason = arg('reason') ?? (state === 'on' ? 'WP2 Stage 2.4 staff canary enable' : 'WP2 Stage 2.4 staff canary rollback');
  if (!userId) throw new Error('--user-id is required to set a user_feature_overrides row');

  const { prisma } = await import('../src/lib/prisma.js');
  try {
    const row = await prisma.userFeatureOverride.create({
      data: {
        user_id: userId,
        key: HAPPY_HOURS_AI_FEATURE_KEY,
        state,
        set_by: setBy,
        reason,
      },
      select: { id: true, user_id: true, key: true, state: true, set_by: true, created_at: true },
    });
    console.log(JSON.stringify({ action: 'staff_override_written', row }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

async function runDryCheck(): Promise<void> {
  const model = getHappyHoursAiModel() || modelFor('fast');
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
      latencyMs: 25,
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
        latencyMs: q.isFollowUp ? 1850 : 2600,
        llmCalls: 1,
        model,
        promptTokens,
        cachedTokens,
        outputTokens,
        thoughtTokens,
        costUsd: computeRecordCostUsd(model, { promptTokens, cachedTokens, outputTokens, thoughtTokens }),
        restraintViolations: 0,
        engineNameLeak: false,
      };
    }),
  ];

  const report = evaluateCanaryGates(records, { cacheEntriesVerified: true });
  console.log(
    formatCanaryReportMarkdown(report, {
      mode: 'dry-run',
      model,
      place: 'Dry-run projected model telemetry (0 paid calls)',
      runAt: new Date().toISOString(),
    }),
  );
  if (!report.passed) process.exitCode = 1;
}

async function runLiveCanary(): Promise<void> {
  const userId = arg('user-id');
  const spendCap = Number(arg('confirm-spend-cap-usd'));
  const maxQueries = Math.min(WP2_CANARY_GATES.maxLiveQueries, Number(arg('limit') ?? WP2_CANARY_GATES.maxLiveQueries));
  const outPath = arg('out');

  if (!userId) throw new Error('--user-id=<staffUserId> is required for --live');
  if (!Number.isFinite(spendCap) || spendCap <= 0 || spendCap > WP2_CANARY_GATES.maxSpendUsd) {
    throw new Error(`--confirm-spend-cap-usd must be > 0 and <= ${WP2_CANARY_GATES.maxSpendUsd}`);
  }

  const { prisma } = await import('../src/lib/prisma.js');
  const model = getHappyHoursAiModel() || modelFor('fast');
  const records: CanaryQueryRecord[] = [];
  let runningSpendUsd = 0;

  try {
    const queries = [...WP2_CONTROL_QUERIES, ...WP2_LIVE_CANARY_QUERIES.slice(0, maxQueries)];
    for (const q of queries) {
      if (q.kind === 'live' && runningSpendUsd >= spendCap) {
        throw new Error(`Aborting canary: cumulative spend $${runningSpendUsd.toFixed(4)} reached cap $${spendCap.toFixed(2)}`);
      }
      let llmCalls = 0;
      let promptTokens = 0;
      let cachedTokens = 0;
      let outputTokens = 0;
      let thoughtTokens = 0;
      let callModel: string | null = null;

      const instrumentedCall = async (o: GeminiCallOptions): Promise<GeminiResult> => {
        llmCalls += 1;
        const res = await callGemini(o);
        if (res.usage) {
          callModel = res.usage.model || model;
          promptTokens += res.usage.promptTokens || 0;
          cachedTokens += res.usage.cachedTokens || 0;
          outputTokens += res.usage.outputTokens || 0;
          thoughtTokens += res.usage.thoughtTokens || 0;
        }
        return res;
      };

      const t0 = Date.now();
      const res = await askPanchang(
        { prisma },
        userId,
        { text: q.text, ...(q.confirmQuota !== undefined ? { confirmQuota: q.confirmQuota } : {}) },
        { call: instrumentedCall },
      );
      const latencyMs = Date.now() - t0;
      const costUsd = computeRecordCostUsd(callModel, { promptTokens, cachedTokens, outputTokens, thoughtTokens });
      runningSpendUsd += costUsd;

      if (res.status !== 'ok') {
        records.push({
          id: q.id,
          kind: q.kind,
          category: q.category,
          isFollowUp: Boolean(q.isFollowUp),
          expectedTier: q.expectedTier,
          actualTier: 'error',
          confirmQuotaRequired: false,
          expectConfirmQuotaRequired: Boolean(q.expectConfirmQuotaRequired),
          latencyMs,
          llmCalls,
          model: callModel,
          promptTokens,
          cachedTokens,
          outputTokens,
          thoughtTokens,
          costUsd,
          restraintViolations: 0,
          engineNameLeak: false,
          error: res.status,
        });
        continue;
      }

      // Independent post-check against stored day_tables for Rahu Kaal / restraint overlap on shubh rows
      let restraintViolations = 0;
      if (res.card?.rows?.length) {
        const pref = await prisma.luckyPref.findUnique({ where: { user_id: userId } });
        for (const r of res.card.rows) {
          if (r.shubh !== true || !r.date || r.from == null || r.to == null || !pref) continue;
          const dt = await prisma.dayTable.findUnique({
            where: { place_key_date_ayanamsa: { place_key: pref.place_key, date: new Date(`${r.date}T00:00:00Z`), ayanamsa: 'LAHIRI' } },
          });
          if (!dt) continue;
          const row = dt.payload as unknown as DayRow;
          const hit = restraints(row).find((x) => x.from !== null && x.to !== null && Math.max(r.from!, x.from) < Math.min(r.to!, x.to));
          if (hit) restraintViolations += 1;
          void buildDay;
          void clock12;
        }
      }

      records.push({
        id: q.id,
        kind: q.kind,
        category: q.category,
        isFollowUp: Boolean(q.isFollowUp),
        expectedTier: q.expectedTier,
        actualTier: res.tier ?? 'deterministic',
        confirmQuotaRequired: Boolean(res.confirmQuotaRequired),
        expectConfirmQuotaRequired: Boolean(q.expectConfirmQuotaRequired),
        latencyMs,
        llmCalls,
        model: callModel,
        promptTokens,
        cachedTokens,
        outputTokens,
        thoughtTokens,
        costUsd,
        restraintViolations,
        engineNameLeak: hasEngineNameLeak(res),
      });
    }

    const cacheCount = await prisma.llmCacheEntry
      .count({ where: { user_id: userId, expires_at: { gt: new Date() } } })
      .catch(() => 0);

    const report = evaluateCanaryGates(records, { cacheEntriesVerified: cacheCount > 0 });
    const md = formatCanaryReportMarkdown(report, {
      mode: 'live',
      model,
      place: `Staff user ${userId}`,
      runAt: new Date().toISOString(),
    });
    if (outPath) await writeFile(outPath, md, 'utf8');
    console.log(md);
    if (!report.passed) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  if (hasFlag('enable-staff-override')) {
    await setStaffOverride('on');
    return;
  }
  if (hasFlag('disable-staff-override')) {
    await setStaffOverride('off');
    return;
  }
  if (hasFlag('live')) {
    await runLiveCanary();
    return;
  }
  await runDryCheck();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
