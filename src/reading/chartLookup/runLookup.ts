/**
 * Dedicated Ultra-Cheap Responder for `technical_chart_lane` (`reading.chart_lookup`) and
 * `utility_panchang_lane` (`reading.utility_responder`) (Clarify v2).
 *
 * Bypasses the expensive frontier Oracle, Personalizer, and 13-reader fan-out completely (~98% token savings).
 * Uses ONLY stored Radha digest/dossier/day_tables slices extracted by `extractor.ts` and formats a crisp,
 * accurate response via `READING_MODEL_CHART_LOOKUP` (`gemini:*` or `bedrock:*`).
 */
import type { PrismaClient } from '@prisma/client';
import { roleCan } from '../../auth/roles.js';
import { withAgentRun } from '../../agents/registry.js';
import { callBedrockText, chartLookupModelConfig } from '../llm/bedrock.js';
import { streamGemini } from '../llm/gemini.js';
import type { CacheOwner } from '../llm/promptCache.js';
import { scrubEngineNames } from '../oracle/flow.js';
import { CHART_REFUSAL_REPLY, userRoleOf } from '../policy/declined.js';
import { getAgentPrompt } from '../prompts/registry.js';
import type { Usage } from '../types.js';
import { extractChartLookupSlice, type ChartLookupExtractionInput } from './extractor.js';

export interface CheapLookupArgs extends ChartLookupExtractionInput {
  mode: 'technical_chart_lane' | 'utility_panchang_lane';
  question: string;
  userId: string;
  kundliId?: string | null;
  prisma?: PrismaClient | null;
  cacheOwner?: CacheOwner;
  onDelta?: (delta: string) => void;
  /** Optional explicit user role (tests / benchmark); otherwise resolved fail-closed from `auth.role`. */
  userRole?: string | null;
  /** Test seam / benchmark override for model string (e.g. `gemini:gemini-2.5-flash-lite` or `bedrock:...`). */
  modelOverride?: string;
}

export interface CheapLookupResult {
  answerText: string;
  usage: Usage[];
  model: string;
  ttftMs: number | null;
  ms: number;
  slicesIncluded: string[];
  missingSlices: string[];
}

export async function runCheapLookup(args: CheapLookupArgs): Promise<CheapLookupResult> {
  const t0 = Date.now();
  const isUtility = args.mode === 'utility_panchang_lane';
  const agentId = isUtility ? 'reading.utility_responder' : 'reading.chart_lookup';
  const techniqueId = isUtility ? 'general.utility_lookup' : 'general.chart_lookup';
  const nodeName = isUtility ? 'utility_responder' : 'chart_lookup';

  // Fail closed for unprivileged roles (novice / public / client_account_admin) attempting chart extraction
  if (!isUtility) {
    const role = await userRoleOf(args.prisma ?? null, args.userId, args.userRole);
    if (!roleCan(role, 'view_chart_placements')) {
      args.onDelta?.(CHART_REFUSAL_REPLY);
      return {
        answerText: CHART_REFUSAL_REPLY,
        usage: [],
        model: 'policy:chart_refusal',
        ttftMs: 1,
        ms: Date.now() - t0,
        slicesIncluded: [],
        missingSlices: [],
      };
    }
  }

  // Pure server-clock shortcut for pure "what is today's date?" utility queries ($0.00, <1ms)
  const onlyDate =
    isUtility &&
    args.slices.length === 1 &&
    args.slices[0] === 'today_date' &&
    !/\b(tithi|panchang|nakshatra|yoga|karana|muhurta|hora|sade\s+sati|explain|define|what\s+is\s+\w+\s+yoga)\b/i.test(args.question);

  if (onlyDate) {
    const pretty = new Date(`${args.asOf}T12:00:00Z`).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const text = `Today's date is **${pretty}** (${args.asOf}).`;
    args.onDelta?.(text);
    return {
      answerText: text,
      usage: [],
      model: 'code:server_clock',
      ttftMs: 1,
      ms: Date.now() - t0,
      slicesIncluded: ['today_date'],
      missingSlices: [],
    };
  }

  const extracted = extractChartLookupSlice(args);
  const system = getAgentPrompt(isUtility ? 'clarify.utility_system' : 'clarify.chart_lookup_system', args.prisma);
  const dataBlock = `VERIFIED DATA (AS OF ${extracted.asOf}):\n${JSON.stringify(extracted.data)}`;
  const missingNote = extracted.missingSlices.length
    ? `\nMISSING SLICES (state briefly if the user asked for them): ${extracted.missingSlices.join(', ')}`
    : '';
  const userPart = `USER QUESTION:\n${args.question}${missingNote}`;

  const cfg = args.modelOverride
    ? (() => {
        const raw = args.modelOverride.trim();
        if (raw.startsWith('bedrock:')) return { provider: 'bedrock' as const, model: raw.slice('bedrock:'.length) };
        if (raw.startsWith('gemini:')) return { provider: 'gemini' as const, model: raw.slice('gemini:'.length) };
        return { provider: 'gemini' as const, model: raw };
      })()
    : chartLookupModelConfig();

  const exec = async (): Promise<CheapLookupResult> => {
    if (cfg.provider === 'bedrock') {
      const out = await callBedrockText({
        model: cfg.model,
        node: nodeName,
        system,
        user: `${dataBlock}\n\n${userPart}`,
        maxTokens: isUtility ? 350 : 650,
        timeoutMs: 15_000,
        reasoningEffort: 'low',
      });
      const clean = scrubEngineNames(out.text, args.question);
      if (clean) args.onDelta?.(clean);
      return {
        answerText: clean,
        usage: [out.usage],
        model: out.usage.model,
        ttftMs: out.usage.ms,
        ms: Date.now() - t0,
        slicesIncluded: extracted.slicesIncluded,
        missingSlices: extracted.missingSlices,
      };
    }

    const r = await streamGemini(
      {
        model: cfg.model,
        node: nodeName,
        system,
        parts: [dataBlock, userPart],
        cachePrefix: false,
        ...(args.cacheOwner ? { cacheOwner: args.cacheOwner } : {}),
        thinking: 'minimal',
        maxOutputTokens: isUtility ? 350 : 650,
        temperature: 0.1,
        timeoutMs: 20_000,
      },
      (delta) => {
        if (delta) args.onDelta?.(scrubEngineNames(delta, args.question));
      },
    );
    const clean = scrubEngineNames(r.text, args.question);
    return {
      answerText: clean,
      usage: [r.usage],
      model: cfg.model,
      ttftMs: r.ttftMs,
      ms: Date.now() - t0,
      slicesIncluded: extracted.slicesIncluded,
      missingSlices: extracted.missingSlices,
    };
  };

  if (args.prisma) {
    return withAgentRun(
      args.prisma,
      agentId,
      {
        userId: args.userId,
        ...(args.kundliId ? { kundliId: args.kundliId } : {}),
        technique: techniqueId,
        task: args.mode,
        input: { slicesCount: extracted.slicesIncluded.length, missingCount: extracted.missingSlices.length },
      },
      async () => {
        const res = await exec();
        const u = res.usage[0];
        return {
          value: res,
          model: res.model,
          ...(u
            ? {
                usage: {
                  promptTokens: u.promptTokens,
                  cachedTokens: u.cachedTokens,
                  outputTokens: u.outputTokens,
                  thoughtTokens: u.thoughtTokens,
                },
              }
            : {}),
          output: {
            slicesIncluded: res.slicesIncluded.length,
            missingSlices: res.missingSlices.length,
            ms: res.ms,
          },
        };
      },
    );
  }
  return exec();
}
