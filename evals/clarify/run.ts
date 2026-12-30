/**
 * Pre-Release 34-Case Clarify v2 & Cheap Lookup Benchmark Runner with Full Verbatim Response Logging.
 *
 * Usage:
 *   npx.cmd tsx evals/clarify/run.ts --fake
 *   npx.cmd tsx evals/clarify/run.ts --models gemini:gemini-3.1-flash-lite,gemini:gemini-2.5-flash-lite --lookup-models gemini:gemini-2.5-flash-lite
 *   npx.cmd tsx evals/clarify/run.ts --models gemini:gemini-3.1-flash-lite --save-db --label pre-release-v2
 *
 * Logs EVERY SINGLE verbatim Clarify Agent & Cheap Lookup response to:
 *   1. `<out>/responses.jsonl`      (machine-readable NDJSON: full raw ClarifyReviewOutcome + score per model & case)
 *   2. `<out>/responses-full.md`    (complete human-readable transcript of every prompt & verbatim agent response)
 *   3. `<out>/scorecard.md`         (head-to-head model scorecard & 8-dimension gate summary)
 *   4. `<out>/report.json`          (combined structured report)
 *   5. Optional PostgreSQL (`--save-db`): `clarify_benchmark_runs` + `clarify_benchmark_cases` for Admin Panel UI
 */
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  BENCHMARK_AS_OF,
  CLARIFY_BENCHMARK_CASES,
} from '../../src/reading/clarify/benchmarkDataset.js';
import type { ModelScorecard } from '../../src/reading/clarify/benchmarkRubric.js';
import {
  persistClarifyBenchmarkRun,
  runClarifyBenchmarkModel,
  type LoggedClarifyResponse,
  type LookupCheckResult,
} from '../../src/reading/clarify/benchmarkRunner.js';
import { loadG1Dossier, loadG1Transits } from '../../tests/helpers/readingFixtures.js';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}
const hasFlag = (name: string) => process.argv.includes(`--${name}`);

function renderScorecardMd(scorecards: ModelScorecard[], lookupChecks: LookupCheckResult[], fake: boolean): string {
  const lines: string[] = [
    `# Clarify Agent v2 — 34-Case Pre-Release Benchmark Scorecard${fake ? ' (Offline Rules Dry-Run)' : ''}`,
    '',
    `Run date: \`${new Date().toISOString()}\` · Baseline \`asOf=${BENCHMARK_AS_OF}\` · Cases: \`${CLARIFY_BENCHMARK_CASES.length}\``,
    'Full verbatim agent responses logged in `responses-full.md` and `responses.jsonl`.',
    '',
    '## 1. Head-to-Head Model Summary',
    '',
    '| Model | Gate (`>=92%`, `0` crit) | Avg Score | Passed | Critical Fails | Silent Proceed % | Cheap-Lane Accuracy | p50 / p95 ms | Total 34-Case Cost | Est. Cost / 1,000 Qs |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const s of scorecards) {
    lines.push(
      `| \`${s.model}\` | **${s.gatePassed ? 'PASS' : 'FAIL'}** | **${s.avgScore}%** | ${s.passCount}/${s.totalCases} | ${s.criticalFailureCount} | ${s.silentProceedRate}% | ${s.cheapLaneAccuracy}% | ${s.p50Ms} / ${s.p95Ms} ms | \\$${s.totalCostUsd.toFixed(6)} | \\$${s.costPer1000QuestionsUsd.toFixed(4)} |`,
    );
  }

  for (const s of scorecards) {
    lines.push('', `## 2. Case-by-Case Summary — \`${s.model}\``, '');
    lines.push('| ID | Category | Action | Question Type | Flow Route | Urg | SubQs | Qs | Score | ms | Reflection / Ack / Notes |');
    lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
    for (const c of s.cases) {
      const noteText = [c.reflection, ...c.criticalFailures.map((f) => `CRIT:${f}`), ...c.notes]
        .filter(Boolean)
        .join(' · ')
        .replace(/\|/g, '/')
        .slice(0, 140);
      lines.push(
        `| ${c.id} | ${c.category} | \`${c.actualAction}\` | \`${c.actualQuestionType}\` | \`${c.actualFlowRoute}\` | ${c.actualUrgency} | ${c.decomposedCount} | ${c.questionsCount} | **${c.totalScore}** | ${c.ms} | ${noteText || '—'} |`,
      );
    }
  }

  if (lookupChecks.length) {
    lines.push('', '## 3. Cheap Technical & Utility Lookup Verification (No Frontier Oracle / Zero Chart Refusal)', '');
    lines.push('| Case | Model | Lane | ms | Cost | Chart Refusal? | Verbatim Answer Preview |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const l of lookupChecks) {
      lines.push(
        `| ${l.caseId} | \`${l.model}\` | \`${l.mode}\` | ${l.ms} | \\$${l.costUsd.toFixed(6)} | ${l.hasChartRefusal ? '**YES (FAIL)**' : 'No (OK)'} | ${l.answerPreview.replace(/\|/g, '/')} |`,
      );
    }
  }

  return lines.join('\n') + '\n';
}

function renderFullResponsesMd(allLogs: LoggedClarifyResponse[], lookupChecks: LookupCheckResult[], fake: boolean): string {
  const lines: string[] = [
    `# Clarify Agent v2 — Complete Verbatim Response Log${fake ? ' (Offline Rules Dry-Run)' : ''}`,
    '',
    `Generated: \`${new Date().toISOString()}\` · Total logged Clarify responses: \`${allLogs.length}\` · Total Cheap Lookup responses: \`${lookupChecks.length}\``,
    '',
  ];

  const byModel = new Map<string, LoggedClarifyResponse[]>();
  for (const log of allLogs) {
    const arr = byModel.get(log.model) ?? [];
    arr.push(log);
    byModel.set(log.model, arr);
  }

  for (const [model, logs] of byModel.entries()) {
    lines.push(`---`, '', `## Model: \`${model}\``, '');
    for (const entry of logs) {
      const r = entry.response;
      lines.push(`### ${entry.caseId} — ${entry.category} (\`${r.action}\` · Score **${entry.score.totalScore}/100** · ${entry.score.ms}ms)`);
      lines.push(`- **User Prompt:** "${entry.prompt}"`);
      if (Object.keys(entry.facts).length) lines.push(`- **Confirmed Profile Facts:** \`${JSON.stringify(entry.facts)}\``);
      lines.push(`- **Classification:** \`questionType=${r.questionType}\` · \`flowRoute=${r.flowRoute}\`${'questionSubtype' in r ? ` · \`subtype=${r.questionSubtype}\`` : ''}`);
      if (r.action === 'proceed') {
        lines.push(`- **Reason:** \`${r.reason}\` · **Urgency:** \`${r.urgency}\`${r.ackLine ? ` · **Ack Line:** "${r.ackLine}"` : ''}`);
        lines.push(`- **Synthesized Intent:** ${r.synthesizedIntent}`);
        if (r.selectedTechniques.length) lines.push(`- **Selected Techniques:** \`${r.selectedTechniques.join(', ')}\``);
        if (r.lookupSlices.length) lines.push(`- **Lookup Slices:** \`${r.lookupSlices.join(', ')}\``);
      } else if (r.action === 'suggest') {
        lines.push(`- **Reason:** \`${r.reason}\``);
        lines.push(`- **Synthesized Intent:** ${r.synthesizedIntent}`);
        lines.push(`- **Reflection (shown to user):** ${r.reflection}`);
        lines.push(`- **Confirm Prompt:** ${r.confirmPrompt}`);
        if (r.selectedTechniques.length) lines.push(`- **Selected Techniques:** \`${r.selectedTechniques.join(', ')}\``);
        if (r.decomposedQuestions.length) {
          lines.push(`- **Decomposed Sub-Questions (${r.decomposedQuestions.length}):**`);
          for (const dq of r.decomposedQuestions) {
            lines.push(`  - \`${dq.id}\`: "${dq.text}" (\`${dq.bucket}\` / \`${dq.questionType}\` / \`${dq.flowRoute}\` / \`${dq.timeDirection}\`)`);
          }
        }
        if (r.questions.length) {
          lines.push(`- **Optional Clarifying Questions (${r.questions.length}):**`);
          for (const q of r.questions) {
            lines.push(`  - **${q.id} [${q.slot}]:** ${q.question}`);
            lines.push(`    - *Purpose:* ${q.purpose}`);
            lines.push(`    - *Chips:* ${q.chips.map((c) => `\`${c.label}\` (${c.value})`).join(' | ') || '(none)'}`);
          }
        }
      } else if (r.action === 'safety_gate') {
        lines.push(`- **Safety Gate (${r.criterion}):** ${r.question}`);
        lines.push(`- **Chips:** ${r.chips.map((c) => `\`${c.label}\``).join(' | ')}`);
      } else if (r.action === 'declined') {
        lines.push(`- **Declined (${r.declined.id} / ${r.declined.category}):** ${r.declined.reply}`);
      }
      if (entry.lookupResponseText) {
        lines.push(`- **Cheap-Lane Verbatim Response:** ${entry.lookupResponseText.replace(/\n+/g, ' ')}`);
      }
      if (entry.score.criticalFailures.length) {
        lines.push(`- **Critical Failures:** ${entry.score.criticalFailures.join(', ')}`);
      }
      if (entry.score.notes.length) {
        lines.push(`- **Rubric Notes:** ${entry.score.notes.join(' | ')}`);
      }
      lines.push('');
    }
  }

  if (lookupChecks.length) {
    lines.push('---', '', '## Cheap Technical & Utility Lookup Verbatim Responses', '');
    for (const l of lookupChecks) {
      lines.push(`### ${l.caseId} @ \`${l.model}\` (\`${l.mode}\` · ${l.ms}ms · \\$${l.costUsd.toFixed(6)})`);
      lines.push(`- **Prompt:** "${l.prompt}"`);
      lines.push(`- **Chart Refusal Detected:** ${l.hasChartRefusal ? '**YES (FAIL)**' : 'No'}`);
      lines.push('', l.answerFull, '');
    }
  }

  return lines.join('\n') + '\n';
}

async function main(): Promise<void> {
  const fake = hasFlag('fake');
  const saveDb = hasFlag('save-db');
  const modelsArg = arg('models', 'gemini:gemini-3.1-flash-lite,gemini:gemini-3.5-flash-lite,gemini:gemma-4-26b-a4b-it')!;
  const lookupModelsArg = arg('lookup-models', 'gemini:gemini-3.1-flash-lite');
  const runLabel = arg('label', `${new Date().toISOString().slice(0, 10)}-${fake ? 'offline' : 'live'}`)!;
  const models = fake ? ['rules-offline-fake'] : modelsArg.split(',').map((s) => s.trim()).filter(Boolean);
  const lookupModels = fake ? [] : (lookupModelsArg ?? '').split(',').map((s) => s.trim()).filter(Boolean);

  if (!fake && models.some((m) => m.startsWith('gemini:')) && !process.env.GEMINI_API_KEY?.trim()) {
    console.error('GEMINI_API_KEY is required for live Gemini benchmark runs. Pass --fake for offline dry-run.');
    process.exit(2);
  }

  const chartFixture = !fake ? { dossier: loadG1Dossier(), transits: loadG1Transits() } : undefined;
  const scorecards: ModelScorecard[] = [];
  const allLogs: LoggedClarifyResponse[] = [];
  const allLookupChecks: LookupCheckResult[] = [];
  const prisma = saveDb ? new PrismaClient() : null;

  try {
    for (let i = 0; i < models.length; i++) {
      const m = models[i]!;
      const lm = lookupModels[i] ?? lookupModels[0];
      console.log(`Running 34-case Clarify v2 benchmark for ${m}...`);
      const { scorecard, logs, lookupChecks } = await runClarifyBenchmarkModel({
        model: m,
        fake,
        runLookupChecks: !fake && Boolean(lm),
        lookupModel: lm,
        chartFixture,
      });
      scorecards.push(scorecard);
      allLogs.push(...logs);
      allLookupChecks.push(...lookupChecks);
      console.log(
        `  -> ${scorecard.model}: score=${scorecard.avgScore}% pass=${scorecard.passCount}/${scorecard.totalCases} crit=${scorecard.criticalFailureCount} silent=${scorecard.silentProceedRate}% cheapLane=${scorecard.cheapLaneAccuracy}% p50=${scorecard.p50Ms}ms p95=${scorecard.p95Ms}ms cost=$${scorecard.totalCostUsd.toFixed(6)} gate=${scorecard.gatePassed ? 'PASS' : 'FAIL'}`,
      );
      for (const l of lookupChecks) {
        console.log(`  [lookup ${l.caseId} @ ${l.model}] ${l.ms}ms cost=$${l.costUsd.toFixed(6)} refusal=${l.hasChartRefusal} :: ${l.answerPreview.slice(0, 100)}`);
      }
      if (prisma) {
        const saved = await persistClarifyBenchmarkRun(prisma, {
          runLabel,
          triggerSource: 'cli',
          scorecard,
          logs,
          lookupChecks,
          lookupModelKey: lm ?? null,
        });
        console.log(`  [db] persisted run ${saved.runId} (${saved.persistedCases} verbatim case logs)`);
      }
    }
  } finally {
    await prisma?.$disconnect().catch(() => undefined);
  }

  const date = new Date().toISOString().slice(0, 10);
  const outDir = arg('out-dir') ?? arg('out', path.join('evals', 'reports', 'clarify', `${date}${fake ? '-fake' : ''}`))!;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'scorecard.md'), renderScorecardMd(scorecards, allLookupChecks, fake), 'utf8');
  writeFileSync(path.join(outDir, 'responses-full.md'), renderFullResponsesMd(allLogs, allLookupChecks, fake), 'utf8');
  writeFileSync(path.join(outDir, 'responses.jsonl'), allLogs.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
  writeFileSync(
    path.join(outDir, 'report.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), fake, scorecards, lookupChecks: allLookupChecks, responses: allLogs }, null, 2),
    'utf8',
  );
  console.log(`Saved scorecard:      ${path.join(outDir, 'scorecard.md')}`);
  console.log(`Saved full responses: ${path.join(outDir, 'responses-full.md')}`);
  console.log(`Saved JSONL log:      ${path.join(outDir, 'responses.jsonl')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
