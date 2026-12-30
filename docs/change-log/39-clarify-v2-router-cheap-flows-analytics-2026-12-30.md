# Change Log 39 — Clarify Agent v2: Silent-First Parent Router, Cheap Technical/Utility Flows, Chart-Policy Removal, 12-Type Analytics & Admin Benchmark Lab

**Date:** 2026-12-30  
**Branches:**
- `AIAstra_Server`: `feat/clarify-v2-router-and-cheap-flows`
- `AIAstra_WEB`: `feat/clarify-v2-reflective-banner`
- `aiadastra_admin`: `feat/admin-clarify-benchmark`

**Migration:** `20261230100000_clarify_v2_router_qtypes_m63` (additive)

## What Changed

1. **Parent (`General Reading`) vs. Child (`Dashboard Card`) Clarify Hierarchy:**
   - Registered Parent General Reading Router (`reading.clarify` / `general.clarify`) separately from Child Card Clarify (`reading.clarify.card` / `card.clarify` in `src/reading/cardChat/clarify.ts`).
   - Default General Reading behavior is **silent understanding & routing (`action: "proceed"`, 0 questions)** — synthesizing intent, tagging canonical 12-value `questionType`, selecting `flowRoute`, and directing life readings to exact registered techniques (`src/techniques/use.ts`).

2. **Dedicated Ultra-Cheap Multi-Agent Flows (`technical_chart_lane` & `utility_panchang_lane`):**
   - Added zero-LLM stored-slice extractor (`src/reading/chartLookup/extractor.ts`, supporting both `kundli_digest` and `dossier` fallbacks) and low-cost streaming responder (`src/reading/chartLookup/runLookup.ts`, env `READING_MODEL_CHART_LOOKUP`, default `gemini:gemini-3.1-flash-lite` after live verification showed `gemini-2.5-flash-lite` returns 404 for new API users; supports both `gemini:*` and `bedrock:*`).
   - Technical Vedic chart lookups (D1..D60 planets/houses/dignities, dashas, Jaimini karakas/arudhas, nakshatras, transits, Tithi Pravesha) and utility date/Panchang/glossary queries dispatch in `src/reading/run.ts` straight to `reading.chart_lookup` / `reading.utility_responder` — completely bypassing frontier Oracle, Personalizer, and 13-reader fan-out (`~98%` token savings; pure date questions answer at `\$0.00` via `code:server_clock`).

3. **Full Removal of Legacy Chart-Placement Non-Disclosure Block:**
   - Removed `"Charts are never shown... I cannot reveal that information for you here."` from `src/reading/prompts/oracle/system.md`, `src/reading/prompts/registry.ts`, `src/reading/prompts/generated.ts`, and PostgreSQL `system_prompts` rows (`oracle/system`, `pvr_oracle`, `clarify.system`) via additive migration `M63`.
   - Self-only RBAC (`assertOwnAccount`) remains enforced; technical/utility queries consume 1 standard question credit silently with zero quota nagging.

4. **Therapist Reflection, 1–3 Purpose-Explicit Questions, Compound Splitting, Urgency Bypass & True Skip-All:**
   - Added deterministic `< 1ms` urgency/impatience detector (`src/reading/clarify/urgency.ts`) returning immediate `proceed` + calm `ackLine` (`"Got it — I'll get this answered right away."`).
   - Upgraded `clarify.system` (v3) & `clarify.review_user` (v2) with silent multi-school Vedic mastery (Parashara, Jaimini, Sanjay Rath, Lunar Astro/BNN, Tajaka/Varshaphala, Prashna, Muhurta), warm reflection, compound decomposition (`decomposedQuestions[]`, max 3), and `0–3` purpose-explicit optional questions (`CLARIFY_MAX_QUESTIONS=3`, clamp `1..5`).
   - Added `reflection`, `confirmPrompt`, `decomposedQuestions`, and `questions` to `CLARIFY_REVIEW_RESPONSE_SCHEMA.required` so structured JSON outputs never drop suggestions, added deterministic past-only chip safety guards, and omitted `thinkingConfig` for Gemma models (`src/reading/llm/gemini.ts`).
   - Fixed a real production false-positive caught by benchmark case `C21`: `detectTopic` in `src/reading/policy/declined.ts` now expands `\bi['’`]ll\b` -> `i will` before apostrophe-stripping `normalize()`, preventing prompts containing `"I'll"` from falsely matching medical `HEALTH_WORDS` (`'ill'`).
   - Skipping Q1 (`skipAll: true` or typing `"skip"`) immediately skips ALL remaining questions in both General Reading & CardChat; Web adds `"Don't ask clarifying questions in this chat"` session opt-out and removes `ROUTING SUMMARY / ROUTING FOCUS` boilerplate hijack lines.

5. **Permanent 12-Value Question-Type Analytics & Clarify Benchmark Persistence (`M63`):**
   - Added canonical 12-value `QUESTION_TYPES` taxonomy (`src/reading/clarify/questionTypes.ts`) and 6 nullable indexed non-PII columns (`kundli_id`, `question_type`, `question_subtype`, `routed_flow`, `clarify_outcome`, `question_source`) on `messages`, `reading_runs`, and `reading_traces` (with graceful P2022 fallback before migration).
   - Added zero-PII benchmark persistence tables `clarify_benchmark_runs` & `clarify_benchmark_cases` (`PLAIN_BY_CONSTRUCTION`), shared runner `src/reading/clarify/{benchmarkDataset,benchmarkRubric,benchmarkRunner}.ts`, and 3 HMAC-guarded Admin Lab endpoints (`GET /api/admin-lab/clarify-benchmark/catalog`, `POST /api/admin-lab/clarify-benchmark/run`, `POST /api/admin-lab/clarify-benchmark/probe`) powering the new `aiadastra_admin` **Engine › Clarify benchmark** workspace (`/engine/clarify-benchmark`).

6. **Live 34-Case Pre-Release Benchmark Scorecard (`evals/reports/clarify/2026-12-30/`):**
   - Every Clarify agent and cheap-lookup response logged verbatim to `responses.jsonl`, `responses-full.md`, `scorecard.md`, and `report.json` (plus optional `--save-db` into PostgreSQL).
   - **`gemini:gemini-3.1-flash-lite` (Recommended Winner):** **99.7% avg score**, **34/34 passed**, **0 critical fails**, **64.7% silent proceed**, **100% cheap-lane accuracy**, `p50=62ms`, `\$0.013740` for 34 cases (`\$0.4041 / 1,000 Qs`), **0 chart refusals** — **GATE PASS**.
   - **`gemini:gemini-3.5-flash-lite`:** **97.4% avg score**, **31/34 passed**, **0 critical fails**, **100% cheap-lane accuracy**, `\$0.016161` for 34 cases (`\$0.4753 / 1,000 Qs`) — **GATE PASS**.
   - **`rules-offline-fake`:** **100% avg score**, **34/34 passed**, **0 critical fails**, `\$0.00` — **GATE PASS**.
