# 98 — Clarifying Agent: Current System Map (As-Is) & Redesign Plan

Date: 2026-12-27  
Supersedes / updates: `docs/reading-engine/17-clarify-agent.md` (written 2026-10-25, stale across multiple M35/M38 changes) and complements `docs/admin/06-observability-security-and-clarify-monitor.md`.

---

## Part A — How the Clarifying Agent Currently Works (As-Is Map Before Redesign)

Before this redesign, `docs/reading-engine/17-clarify-agent.md` was out of date (it still documented `MAX_QUESTIONS = 2`, Bedrock-only calls, no `person_facts`, no `sibling`/`location`, no `system_prompts` DB registry, no `prewarmOracleReaders`, and no `clarify_monitor`). Below is the **exact live behavior** traced file-by-file across `AIAstra_WEB` and `AIAstra_Server` as of 2026-12-27.

### A.1 End-to-End Current Request & UI Flow

```text
[AIAstra_WEB] ChatSection.tsx handleSendMessage()
   │ 1. Immediately appends User bubble + empty AI placeholder bubble to messages[]
   │ 2. POST /api/chat/ask-stream { question, chatId, clarify: true, lat?, lon?, tz? }
   ▼
[AIAstra_Server] server.ts (/api/chat/ask-stream)
   │ 3. validateAskForUser() + questionGate.check() (no credit reserved yet)
   │ 4. If !focusIntent && clarify === true → clarifyOnAsk() [src/routes/clarifyRoutes.ts:84]
   ▼
[AIAstra_Server] src/reading/clarify/service.ts beginClarify()
   │ 5. declinedFor(prisma, userId, question) → stops deny/decline topics; sets needsChildAge if child_age_unconfirmed
   │ 6. classifyRules(question, asOf) [src/reading/buckets/classifier.ts] (pure rules, <2ms)
   │    - Scores 14 buckets by token/phrase cues; no technical-chart bucket; personal "what is my dasha?" misroutes
   │    - extractHorizon(): ONLY forward-looking horizons (explicitly skips y < y0)
   │ 7. Parallel data load (300ms budget for headline card):
   │    - headlineCard() → startPrefetch() (dossier + current MD/AD/PD)
   │    - lookupLocation() (user_current_location) → sets needsLocation=true on EVERY timing question if empty
   │    - confirmedFacts(prisma, userId) (person_facts)
   │ 8. startClarify() [src/reading/clarify/machine.ts]
   │    - Pre-fills slots.background from person_facts['work.status']
   │    - Computes openCriteria(): bucket → sibling → horizon → subject_person → sub_bucket → other_person → location
   │    - MAX_QUESTIONS = 5 (+ 2 uncapped: child_age, location = up to 7 asks!)
   │    - If open.length === 0 → status = 'READY' (skip clarify, stream reading immediately)
   │    - Else → status = 'ASKING', creates pending Ask with hardcoded rule question & chips
   │ 9. Persists ClarifyState JSON into reading_runs.intent.clarify (status='clarifying')
   │10. eventFor() → planAiClarifyTurn() → phraseAsk() [src/reading/clarify/planner.ts]
   │    - Model config: clarifyModelConfig() reads READING_MODEL_CLARIFY
   │      * Live .env has READING_MODEL_CLARIFY="bedrock:openai.gpt-oss-120b-1:0"
   │      * Account 442728149528 has 0 Bedrock quota & Lambda lacks bedrock:InvokeModel
   │      * Hard timeout CLARIFY_MODEL_TIMEOUT_MS = 900ms
   │      * On any error/timeout → silently falls back to hardcoded machine.ts rule wording
   │    - Even when AI succeeds, it ONLY rephrases ask.question (<=28 words); CANNOT decide "proceed" or change chips
   │    - Prompts loaded from system_prompts DB table (clarify.system, clarify.phrase_user, clarify.resolve_user, clarify.prashna_user)
   │11. clarifyOnAsk() emits SSE: start → clarify|propose → done { status: 'clarifying', runId }
   │12. Speculative paid Track B prewarm runs inside the same HTTP request:
   │    - READING_FLOW=oracle → prewarmOracleReaders()
   │    - READING_FLOW=graph  → prewarmNatalLayers() (runs paid promise/nakshatra specialists before user answers!)
   ▼
[AIAstra_WEB] ChatMainArea.tsx + ClarifyCard.tsx (inside the AI chat bubble!)
   │13. Renders ClarifyCard inside the chat transcript (no Ignore/Skip button!)
   │    - User taps chip or types text → POST /api/chat/answer { runId, value, viaChip, tz? }
   │    - Server runs absorbAnswer() → if unresolved free text, calls resolveFreeText() (900ms)
   │    - parseHorizonValue() REJECTS past ranges (m[2] >= asOf) and CLAMPS start date to asOf
   │    - Repeats ASKING up to 5 capped + 2 uncapped turns → transitions to PROPOSED
   │14. PROPOSED state renders boilerplate exactQuery:
   │    "I will read: <what> over <horizon>, using the D-10 chart, your 10th, 6th, 1st houses, your Sa-Ke period and transits."
   │    Buttons: [Yes, read it]  [Change] (Change wipes card and puts question back in textarea → re-traps user!)
   ▼
[AIAstra_WEB] User taps "Yes, read it" → POST /api/chat/confirm-stream { runId, chatId, edits?, lat?, lon?, tz? }
   │15. confirmAndBuildIntent() → confirmClarify() → prashnaRule() (+ optional judgePrashna()) → intentFromState()
   │    - Reserves 1 monthly question credit via questionGate.reserve()
   │    - Calls chatWithConfiguredProvider() → runReading()
   ▼
[AIAstra_Server] Downstream Reading Engine Handoff (THE HANDOFF BREAK)
   │16. Single flow (run.ts tailFor):
   │    - Receives UNDERSTOOD AS: <exactQuery> ABOVE QUESTION: <question>
   │    - NEVER receives intent.clarified (turns / user free-text answers / assumed)!
   │17. Graph flow (LIVE in .env: READING_FLOW="graph"):
   │    - Specialists (nodes/specialists.ts tailV2) NEVER receive intent.clarified!
   │    - Reconcile (nodes/reconcile.ts) NEVER reads intent.clarified!
   │    - Synthesizer (run.ts tailFor) NEVER receives intent.clarified!
   │18. Oracle flow (READING_FLOW="oracle"):
   │    - Readers R01..R13 (oracle/runReader.ts) receive only rule-guessed realWant, NOT clarified.turns!
   │    - Only final Oracle brief (oracle/brief.ts) sees clarifiedBlock(), and oracle/system.md puts realWant BEFORE the user's question!
   │19. Post-reading: runClarifyMonitor() [src/reading/clarify/monitor.ts] evaluates deterministic counterfactuals
   │    (extraAskTriggered, wouldAskingHaveHelped, contextHandoffOk, phrasingScore) → writes agent_runs + reading_traces.clarify_monitor
```

### A.2 Complete File Inventory (Current Clarify Subsystem)

| Layer | File | Current Responsibility |
|---|---|---|
| **Web UI** | `AIAstra_WEB/src/pages/chat-interface/ClarifyCard.tsx` | Renders `clarify`, `propose`, `declined` inside AI chat bubble; no dismiss/skip button |
| **Web UI** | `AIAstra_WEB/src/pages/chat-interface/ChatMainArea.tsx` | Mounts `ClarifyCard` inside message bubble; no proactive "How to ask" tips |
| **Web UI** | `AIAstra_WEB/src/pages/chat-interface/ChatSection.tsx` | Sends `clarify: true` on `ask-stream`; handles `answerClarify`, `confirmClarifyStream`, `handleClarifyChange` |
| **Web API** | `AIAstra_WEB/src/pages/UserData.ts` | `isClarifyEnabled()`, `answerClarify()`, `confirmClarifyStream()`, `sendChatMessageStream()` |
| **Web UI** | `AIAstra_WEB/src/pages/chat-interface/readingUi.ts` | `ClarifyView`, `toClarifyView()`, `clarifyPlaceholder()`, `SUBJECT_CHIPS` |
| **HTTP Routes** | `AIAstra_Server/server.ts` | Calls `clarifyOnAsk()` inside `POST /api/chat/ask-stream`; registers clarify routes |
| **HTTP Routes** | `AIAstra_Server/src/routes/clarifyRoutes.ts` | `clarifyOnAsk`, `POST /api/chat/answer`, `POST /api/chat/prewarm`, `POST /api/chat/confirm-stream` |
| **Classifier** | `AIAstra_Server/src/reading/buckets/taxonomy.ts` | 14 life-area buckets + `unknown`; required slots & default horizons |
| **Classifier** | `AIAstra_Server/src/reading/buckets/classifier.ts` | `classifyRules()`, `extractHorizon()` (future-only), `isExplain()`, `extractSubBucket()`, `extractPerson()` |
| **State Machine** | `AIAstra_Server/src/reading/clarify/machine.ts` | `startClarify()`, `absorbAnswer()`, `confirmClarify()`, `parseHorizonValue()` (blocks past), `exactQueryFor()`, `prashnaRule()` |
| **AI Planner** | `AIAstra_Server/src/reading/clarify/planner.ts` | `phraseAsk()`, `planAiClarifyTurn()`, `resolveFreeText()`, `judgePrashna()`, `CLARIFY_MODEL_TIMEOUT_MS=900`, `clarifyCache` |
| **Service** | `AIAstra_Server/src/reading/clarify/service.ts` | `beginClarify()`, `answerClarify()`, `confirmAndBuildIntent()`, `intentFromState()` |
| **Real Want** | `AIAstra_Server/src/reading/clarify/realWant.ts` | Regex inference of underlying concern (`why` always maps to `why_now`) |
| **State Store** | `AIAstra_Server/src/reading/clarify/store.ts` | `PrismaClarifyStore` (stored in `reading_runs.intent.clarify`, 30 min abandonment) & `MemoryClarifyStore` |
| **Prewarm** | `AIAstra_Server/src/reading/clarify/prewarm.ts` & `oracle/prewarmReaders.ts` | Track B speculative prewarm during Clarify |
| **Monitor** | `AIAstra_Server/src/reading/clarify/monitor.ts` | Deterministic post-reading audit (`reading.clarify_monitor` → `reading_traces.clarify_monitor`) |
| **LLM Config** | `AIAstra_Server/src/reading/llm/bedrock.ts` & `models.ts` | `clarifyModelConfig()`, Bedrock `ConverseCommand` wrapper, Gemini price table |
| **Prompts** | `AIAstra_Server/src/reading/prompts/registry.ts` | DB-backed versioned `system_prompts` (`clarify.system`, `clarify.phrase_user`, `clarify.resolve_user`, `clarify.prashna_user`) |
| **Guidance** | `AIAstra_Server/src/reading/coach/content.ts` | Per-bucket "How to ask" `COACH` cards & `askingGuide` GraphQL query |

### A.3 Catalogued Defects in the Current Design

1. **No Dismiss / Ignore escape hatch**: Users are trapped in 1–7 turns plus a mandatory `"Yes, read it"` confirmation screen inside the chat transcript.
2. **Past / retrospective questions are blocked & clamped**: `classifier.ts:extractHorizon` ignores `y < y0`; `machine.ts:parseHorizonValue` rejects `m[2] < asOf` and clamps `m[1] < asOf` to `asOf`; `selector.ts` only loads `[asOfYear-1, asOfYear, asOfYear+1]` annual charts; `realWant.ts` turns past `"why did"` into `"why this is happening now"`.
3. **Direct technical astrology queries trigger arbitrary life-area chips**: `"What is my dasha right now?"` misroutes to `explain_term` (glossary T10) or `unknown` (life-area chips), and even after bypassing Clarify would trigger full 15–30¢ multi-specialist fan-out instead of Fast Lane.
4. **Live model config is blocked & starved**: `.env` points at Bedrock `openai.gpt-oss-120b-1:0` (0 quota, missing Lambda IAM `bedrock:InvokeModel`), with a 900ms timeout causing silent fallback to rigid rules; even when alive, `planner.ts` can only rephrase pre-selected slots and cannot decide `proceed`.
5. **Broken downstream handoff**: `intent.clarified` is completely dropped in `graph` (live `.env` flow) and `single` flows, omitted from Oracle readers `R04..R13`, and overshadowed by rigid `UNDERSTOOD AS: I will read: ...` boilerplate and regex-guessed `realWant`.
6. **Speculative paid prewarm waste & unbilled review abuse surface**: `prewarmNatalLayers` / `prewarmOracleReaders` burn paid LLM tokens before the user commits.

---

## Part B — Approved Redesign (MVP Architecture, 1,000+ MAU Scale & 22-Scenario Matrix)

### B.1 Core Redesign Pillars (MVP)

1. **Non-Blocking Dismissible Inline Banner (`<ClarifyBanner />` above `<textarea>`)**
   - Dedicated `POST /api/chat/clarify-review` (authenticated, `NO_STORE`, zero quota deduction, per-user sliding-window rate limit `15 / 10 min` failing open to `proceed`).
   - Deterministic fast-pass (`< 5 ms`, `$0.00`) sends technical astrology queries (`chart_technical`), glossary queries (`explain_term`), and already-scoped past/present/future queries straight to reading.
   - Only genuinely broad/ambiguous queries invoke **one** fast AI triage call (`gemini:gemini-3.1-flash-lite`, `thinking: 'minimal'`, `CLARIFY_MODEL_TIMEOUT_MS=2500` fail-open, `~$0.0005` / `0.05¢`).
   - When AI returns `suggest`, `<ClarifyBanner />` renders a calm, dismissible helper `<div>` directly above the `<textarea>` with 1 concise suggestion (<= 24 words), 2–4 tailored optional chips (past + present + future + focus), **`Ask with details`**, and 1-click **`Ignore & ask now`** (`×` / `Escape`).
   - Eliminates the second `"Yes, read it"` confirmation screen completely; keeps `declined_topics` and `child_age` (`18+` vs `<18`) non-dismissible safety gates; preserves legacy `ClarifyCard` (`answer`/`confirm-stream`) for `CardChat` with a new **`Skip & ask as is`** (`skip: true`) button.
   - Adds a subtle collapsible **"How to ask"** tip bar right above the prompt box with past, technical, and future examples.
   - Gates speculative paid LLM prewarm behind `CLARIFY_PREWARM_LLM=0` (default off; zero-cost dossier/digest prefetch still runs during review).

2. **Full Past / Retrospective Horizon & Technical Chart Unlock**
   - `taxonomy.ts` + `classifier.ts` + `intake.ts`: Add `chart_technical` bucket (`requiredSlots: []`, routed through `isFastLane()` at `~0.3–0.8¢` / `~2 s`); fix `isExplain()` so personal possessives (`"what is my dasha"`) route to `chart_technical`; add full retrospective date parsing (`last year`, `last month`, `past N years/months`, `N years ago`, `in YYYY` for `1920..y0+20`, `since YYYY`, `between/from YYYY to YYYY`).
   - `machine.ts`: Remove `m[2] >= asOf` rejection and `m[1] < asOf` clamping in `parseHorizonValue()`; accept shorthand past tokens (`past_3m`, `past_6m`, `past_1y`, `past_2y`, `past_3y`, `past_5y`).
   - `selector.ts` + `prompts/annual.md`: Include horizon years in annual TP/Varsha digest overlay (`years`) and add honest caveat when historical transits fall outside stored `transit_snapshots`; update `annual.md` so retrospective TP/Varsha years overlapping a past horizon are read rather than rejected against `TODAY`.
   - `realWant.ts`: Split past-tense `"why did / why was"` (`why_then`) from present `"why is"` (`why_now`).

3. **Unified Clarify → Reading Engine Context Handoff (All 3 Flows)**
   - Shared `formatClarifiedContext()` ensures `USER'S ORIGINAL QUESTION (PRIMARY — ANSWER THIS DIRECTLY)` always leads and `ADDITIONAL CONTEXT CLARIFIED BY USER (SECONDARY)` enriches without overwriting across:
     - `single` flow (`run.ts` `tailFor`)
     - `graph` flow (`nodes/specialists.ts` `tailV2` & v1 tail + `run.ts` `tailFor`)
     - `oracle` flow (`oracle/runReader.ts` for non-natal readers + `oracle/brief.ts`)
   - Updated `oracle/system.md`, `v2/synth.md`, `synth.md`, and DB-versioned `clarify.system` + `clarify.review_user` prompts.

4. **Model Choice & Cost Telemetry**
   - Default recommended model: **`gemini:gemini-3.1-flash-lite`** (`~$0.0005` / `0.05¢` per AI-reviewed turn, `~0.6–1.4 s`, native `responseSchema`, already active in `.env`).
   - `gemini:gemini-2.5-flash-lite` (`~0.015¢`) and AWS Bedrock Gemma 3 (`bedrock:google.gemma-3-27b-it` / `12b-it` / `4b-it`, `~0.012–0.022¢`) supported via `READING_MODEL_CLARIFY` with full pricing entries in `src/reading/llm/models.ts`.

### B.2 1,000+ MAU Cost Scaling & AI Data Flywheels

- **Monthly AI spend at 1,000 MAUs (5,000 questions/mo)**: Drops from `$1,100–$2,038/mo` today → `$560–$985/mo` after MVP (Clarify itself is only `~$1.25/mo`, while fast-laning `chart_technical` + stopping speculative prewarm save hundreds/month) → `$170–$310/mo` (`3.4–6.2¢` avg/Q) after the 1,000+ MAU wave (Follow-Up Lane `~2–4¢`, digest-versioned persistent natal `reading_findings_cache`, unified `executionLane` router, distributed rate limit, and dual-vendor Bedrock Gemma failover).
- **4 Data Flywheels on Existing Schema**:
  1. Passive `person_facts` (`source='chat_inferred'`) 1-tap confirmation chips.
  2. Past-question milestones → `life_events` → empirical 40-clock dasha calibration (`timeline/calibrate.ts`).
  3. `reading_traces.clarify_monitor` dismiss-rate feedback loop → auto-promoting patterns to `$0` fast-pass & DB-versioned `system_prompts`.
  4. Proactive check-in nudges & 6-turn rolling thread memory (`reading_runs` + `kundli_activation`).

### B.3 Scope Boundary (Addressed in MVP vs. Deferred to Cadillac / V2+)

- **Addressed in MVP (13 scenarios)**: Technical astrology/dasha lookups (fast-pass + fast-lane), past questions with or without dates, broad/open-ended questions (single dismissible banner), 1-click ignore/skip, nuanced free-text handoff across all 3 flows, already-scoped present/future fast-pass, collapsible "How to ask" tips, multi-area focus suggestion, third-person/sibling disambiguation, safety/declined/minors non-dismissible gates, fail-open timeout & rate-limit resilience, and `CardChat` backward compatibility with skip.
- **Explicitly Deferred to Cadillac / 1,000+ MAU (9 scenarios)**: Multi-turn conversational coreference & Follow-Up Lane (currently stateless `ask-stream`), deep multi-year historical transits beyond `transit_snapshots` (+12m window), inline two-chart synastry intake (Template T8), 1-tap profile/life-event DB write-back, Hindi/Hinglish localization, interactive birth-time rectification, keystroke preview / page-refresh banner restore, post-answer drill-down pills, and dedicated rambling-voice cleanup.


---

## Part C — Clarify v2 Evolution (2026-12-30): Silent-First Parent Router, Cheap Technical/Utility Lanes & 12-Type Analytics

Building directly on Part B (M61), Clarify v2 (`feat/clarify-v2-router-and-cheap-flows`, `feat/clarify-v2-reflective-banner`, additive migration `M63`) completes the transition from an interrogation gate into an **additive, silent-first General Reading router**:

1. **Parent vs. Child Separation:** Parent `reading.clarify` (`general.clarify`) owns General Reading chat routing; Child `reading.clarify.card` (`card.clarify`, `src/reading/cardChat/clarify.ts`) owns Dashboard Card chat (`question_source='card_chat'`) without triggering General Reading flow switches.
2. **Silent-First Default (`>= 75%` zero-question proceed) & Dedicated Cheap Flows:** Direct multi-school technical Vedic queries route to `technical_chart_lane` (`src/reading/chartLookup/{extractor.ts,runLookup.ts}`, `reading.chart_lookup`), and date/Panchang/glossary queries route to `utility_panchang_lane` (`reading.utility_responder`) via `READING_MODEL_CHART_LOOKUP` — never invoking frontier Oracle or Personalizer.
3. **Chart-Placement Policy Removed:** Stripped `"Charts are never shown / I cannot reveal that information for you here."` from `oracle/system.md`, `registry.ts`, and PostgreSQL `system_prompts` (`oracle/system`, `pvr_oracle`, `clarify.system`), consuming normal question quota silently under self-only RBAC.
4. **Reflection, Compound Splitting, Urgency Bypass & True Skip-All:** Added `< 1ms` `detectUrgency()` (`src/reading/clarify/urgency.ts`), therapist-style reflection + `1–3` purpose-explicit questions + up to `3` decomposed sub-questions, single-click `skipAll` entire-set bypass across banner & stepped flows, session opt-out toggle in `ChatSection.tsx`, and removal of `exactQuery` boilerplate hijack lines.
5. **12-Type Question Analytics Logging (`M63`):** Persists non-PII `kundli_id`, `question_type`, `question_subtype`, `routed_flow`, `clarify_outcome`, and `question_source` across `messages`, `reading_runs`, and `reading_traces`.
6. **34-Case Pre-Release Benchmark Gate:** `evals/clarify/{dataset.ts,rubric.ts,run.ts}` verifies `>= 92%` score, `0` critical fails, and `100%` cheap-lane accuracy across candidate low-cost models (`gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`, Bedrock Gemma 3 / Claude Haiku / GPT-OSS / Nova) before public rollout.
