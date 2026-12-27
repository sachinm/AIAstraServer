# 14 · Ops: the Live Drill, the Reading Breakdown and the Agent Flow (approved 2026-11-22)

Written and approved 2026-11-22 (Sachin). Plan for the admin Ops section;
no code is changed by this document. Sources: three read-only maps made today (the
admin repo, the model-call layer, the pipeline) and the new-registration pull test run today.

## Context

Sachin wants to see a new person's whole journey on staging before real users arrive, and to see every dashboard
reading taken apart:

1. **Live Drill** (admin module): start, from the admin app, a full live run of a new registration on AWS: engine pull,
   checks, digest, slices written to the database, the preparation queue, every sub-agent and lineman of every
   dashboard, up to what the Oracle receives. Every prompt (system and user) is assembled exactly as live; **only the
   model call is replaced** by a simulated answer that is shaped like the real one, saved like the real one, and read by
   the next agent like the real one. Time per step is recorded, so we learn how long a dashboard takes.
2. **Reading Breakdown** (admin module): any dashboard reading (live or drill), by date, taken down to the sum of its
   parts: which agents ran, which model, which technique and which version of its prompt, what each was given and
   returned, what came from cache and what was made fresh, and every error, classified by type with how it is resolved
   ("data did not cache", "a step failed", "the engine refused", "output was cut").

Why now: today's registration test **failed**: only 126 of 195 engine types were stored, the chart never reached
ready, and nothing showed it. A drill and a breakdown that show every step would have caught it.

## 1. Start (checked 2026-11-22)

**The admin app** is its own repo, `C:\Users\Owner\Documents\work\aiadastra_admin`: `web/` (Vite, React 18, Tailwind,
home-made kit in `components/ui.tsx`, `WorkspaceLayout`, `SpanTimeline`, inline-SVG charts) and `api/` (Express 5,
`pg`, staff login with OTP). Deployed by `deploy-admin-web.yml` (Amplify `d1qhwivm0xxltl`, branch `staging`) and
`deploy-admin-api.yml` (Lambda `aiadastra-admin-api`) on a push to `release-candidate-staging`. The admin API reads the
database directly and calls the main server's `/api/admin-lab/*` routes with signed headers (`serverClient.ts`;
server `routes/adminLabRoutes.ts`, mounted when `ADMIN_LAB=1`). A page is added in four places: `App.tsx` route,
`Layout.tsx` nav, `lib/adminApi.ts`, `api/src/app.ts` + `contract.ts`. The Research Lab today lives inside the
Techniques Lab ("Synthetic" source) and works on `research_*` tables only; `kundli_slices` is shown nowhere.

**The model-call layer:** every model call goes through `callGemini` / `streamGemini` (`llm/gemini.ts:277,312`, posting
at `:230`) or `callBedrockJson` (`llm/bedrock.ts:71`, Clarify and Ask only). Board agents also accept an injected
`callGemini`, but the production path does not pass one, and older paths call the provider directly. Validators accept
an answer only if it cites evidence keys that were in the prompt (`lens/lineman.ts:141`, `clocks/reader.ts:160`,
`cards/oracle.ts:282,400`, `self/v3/personalizer.ts:266`). The existing fake (`tests/helpers/fakeGemini.ts`) knows three
shapes only.

**What is recorded today:** `agent_runs` holds status, error text, token counts, ms, cost and technique id, but **no
prompt, no response, no technique version, no cache status, no error type**. `technique_outputs` holds the parsed
answer. No dashboard prompt is stored anywhere. Cache use is visible only in aggregate (Engine › Cache).

**Isolation risk:** a simulated answer written under a real person's chart would be served to them: keys hold only
input, prompt and model hashes, and live reads take the newest row. The shared prompt-cache registry
(`llm_cache_entries`) would also adopt fake cache names.

**Today's registration test (fake user `seeduser-regtest-1122`, kundli `665dfcd0`):** 126 of 195 types stored; when
the second half of the pull throws, `pullRest` reports "nothing left" and the digest is built on the partial set
(logged 6 times in 7 days on Lambda); the Lambda pulls 4 at a time on `connection_limit=1` (176 pool timeouts in 7
days); the staging database dropped twice during the test; level 3 was never pulled for Vimshottari and Narayana. Sign-up
also creates a paid Gemini cache (`ensureGeminiCacheForUser`). Chart `f3d117b0` is a deactivated research account that
every sweep skips.

**Not yet committed:** phase 2 of doc 11 (queue, store, M57) is built in `wt/server-prep-p2` and type-checks; the
registration test script is in `wt/server-prep-p1`. Both stopped before committing when plan mode began.

## 2. End goal

- From the admin app, "Start drill" runs a new registration on staging AWS, end to end, in about the time a real one
  takes, with **no paid model call**, and shows it live, step by step.
- Every step of a drill and of every live reading is tracked with: when, which agent, which model, which technique and
  version, input and output size, time, cost (real or estimated), cache hit / miss / created / failed, and errors by
  type with the resolution.
- Any dashboard reading can be opened and taken apart down to its engine rows.
- A drill never touches a real person's data, readings, caches, quota or notifications.

## 3. Deliverable

**Server** (`AIAstra_Server`, branch from `develop`):
- `src/reading/drill/context.ts`: an `AsyncLocalStorage` drill context. While it is set, **the provider layer itself**
  (`gemini.ts` `post` and `cacheFor`, `bedrock.ts` `send`, `promptCache.ts` create) hands the call to the simulator and
  never reaches the network. This covers every path, injected or not. A guard throws if a real provider call is
  attempted inside a drill.
- `src/reading/drill/simulator.ts`: builds an answer from the call's `responseSchema`: every required field filled,
  enums from the schema, ids and evidence keys taken from the prompt text (the `{key}` braces and listed span ids), so
  each validator accepts it and the next agent reads it. Text fields carry a visible marker ("SIMULATED · agent ·
  technique") and a length near the agent's expected output, so token counts and timing are realistic. Optional
  per-agent fault injection (cut output, invalid answer, timeout, rate limit) to exercise the error paths.
- Simulated time: `pace=real` waits the expected model time (expected output tokens ÷ 100 tokens/s + 1.5 s first
  token, from today's measurements); `pace=fast` records it without waiting. Cost is priced at the real model id and
  marked estimated.
- `src/reading/drill/runner.ts`: the drill, as a `live-drill` self-invoke event on the deployed server Lambda (chained
  when it nears the 15-minute limit):
  1. Create a drill account and chart (`auth.drill = true`, birth data from the form or from a research subject). Drill
     accounts are excluded from every sweep, list, notification, alert, billing and the paid sign-up cache.
  2. The real registration path (`enqueueKundliSync` → `runKundliSync`), real engine calls; each stage timed.
  3. Manifest and status; digest; slices written to `kundli_slices` (the "as if uploaded" step), each slice's size and
     hash recorded.
  4. The preparation queue for every dashboard (doc 11 phase 2), run for the drill chart regardless of `READING_PREP`.
  5. Every sub-agent and lineman with its real prompt and a simulated answer: today's family readers, clock readers,
     lens linemen; the phase-3 period readers, weave and roles unit as they land (they pass through the same seam).
  6. The Oracle's inputs per dashboard assembled and stored; optionally (default on) the card Oracle and Personalizer
     simulated too, so time-to-cards is measured.
  7. A summary: time to chart ready, to each dashboard ready, to cards; calls, tokens, projected cost; errors.
- **One call ledger for live and drill: migration M58** (numbers re-checked when written):
  - `model_calls`: one row per model call: run id, drill id (null for live), kundli id, board, lens, card, agent id,
    node, technique id, **technique version** (catalogue version + prompt hash), model, provider (`gemini`,
    `bedrock`, `simulated`), started at, ms, first-token ms, tokens in / cached / out / thinking, cost (real or
    estimated), **cache status** (`hit`, `miss`, `created`, `create_failed`, `rejected`, `off`), continued (cut and
    resumed), **status**, **error class**, error detail, validator issues, and the **prompt** (system and user parts)
    and **response** text. Prompt and response text are always stored for drills; for live calls behind
    `READING_CALL_LOG=1` (on for staging while all rows are test data; 30-day retention; filed for the privacy plan).
  - `agent_runs` gains `technique_version`, `cache_status`, `error_class`, `drill_id`, `model_call_ids`,
    `served_from_call_id`; `model_calls` has `served_from_call_id` too.
  - `drills` and `drill_steps`: one row per drill and one per step (stage, started, ended, status, counts, error).
  - `auth.drill` boolean.
- `src/reading/errors/classify.ts`: one error taxonomy used by the call ledger, `withAgentRun`, the queue and the
  drill:

  | Class | Example | Resolved by |
  |---|---|---|
  | `rate_limit`, `provider_5xx`, `timeout`, `network` | 429, 503, aborted | automatic retry with back-off |
  | `output_cut` | MAX_TOKENS | continued automatically; shown if continuation fails |
  | `invalid_answer` | schema miss, key not in the ledger, beats missing | repair call; then prompt fix (shown with the issue list) |
  | `input_missing` | a requirement not found, an engine gap | re-pull, or the upstream job re-run |
  | `engine_refused`, `engine_error` | unsupported type, engine 5xx | named gap; engine request |
  | `cache_failed`, `cache_rejected`, `cache_miss_unexpected` | create failed, stale name, a miss where a hit was expected | runs uncached; cache config fix |
  | `db_unavailable`, `db_pool_timeout` | today's staging failures | retry; connection settings fix |
  | `spend_stop`, `lease_lost`, `gate_locked` | cap reached, another worker took over | queued for the next round |
- Admin routes on the server (`/api/admin-lab/...`, signed as today): `POST drills`, `GET drills`, `GET drills/:id`
  (steps, jobs, calls), `DELETE drills/:id` (removes the drill chart and everything under it), `GET calls/:id` (prompt
  and response), `GET breakdown/:kundliId/:board?date=` (the reading tree), `GET errors?since=&class=`.
- **Fixes found by today's test, done first** (they block a meaningful drill):
  - `pullRest`: a thrown pull no longer reports "nothing left"; the worker re-invokes itself and the digest waits
    for the required set (manifest verdict), not for "nothing left".
  - The engine pull's database use: writes batched so 4 engine calls in flight do not need 4 connections; the
    pool-timeout case classified and retried.
  - Level-3 types (`dasha.*.l3`) and the other unpulled registration types pulled as part of registration.
  - Inactive charts: the sweep skips them, and the status says "inactive" instead of "pulling".
  - The paid sign-up cache (`ensureGeminiCacheForUser`) is skipped for drill accounts. Whether it should run for real
    sign-ups is filed for Sachin.

**Admin** (`aiadastra_admin`, branch from `develop`):
- **Engine › Live drills** (`/engine/drills`, `/engine/drills/:id`), in the workspace layout:
  - Start form: a research subject or birth details; dashboards to prepare; pace (real / fast); through the Oracle and
    Personalizer (yes / no); optional fault injection.
  - Live view (polls every 2 s): a timeline (`SpanTimeline`) of stages → queue jobs → each call, with elapsed time
    against the plan's targets (chart ready, every dashboard ready, cards); counts of calls, tokens, projected cost.
  - Click any call: the system prompt, the user parts, the simulated answer, tokens, cache status, technique version,
    and the validator's verdict.
  - Slices: every slice written, its size, tokens and hash, viewable.
  - Errors panel: grouped by class, with "resolved by" and the step it blocked.
  - List of past drills with their times, so changes can be compared drill to drill; "Delete drill data".
- **Engine › Reading breakdown** (`/engine/readings`): pick a person or a drill, a dashboard and a date →
  the tree: dashboard → lenses → cards → the Oracle story and plain story → lens thread → weave and period cells →
  family findings, clock sheets, roles → slices → engine rows. Every node shows agent, model, technique id and version,
  made at, from cache or fresh, time, tokens, cost, and any error with its class. A "sum of its parts" table under it
  totals time, tokens and cost by layer. Filter "only errors" and "only cache misses".
- **These are operations, not research** (Sachin, 2026-11-22): a new nav section **Ops** in `Layout.tsx`, beside People /
  Usage / Engine, holding three pages: **Live drills**, **Reading breakdown** and **Agent flow**. Routes move to
  `/ops/drills`, `/ops/readings`, `/ops/flow`. The Research Lab stays where it is, untouched.
- **Cached answers, shown for what they are.** When a reading used a stored answer instead of a fresh call, the node
  says so and shows **the run that originally made it**: its date, agent, model, technique version, prompt and
  response, and why it was reused (same input hash, still inside its dates). `model_calls` and `agent_runs` carry
  `served_from_call_id` so every cache hit links back to its source call. A cache miss where a hit was expected is
  flagged as `cache_miss_unexpected` with the reason (input changed, dates passed, prompt version changed, row deleted).
- **Prompts of every agent, Oracle and Personalizer included.** Each call opens to its system prompt, its user parts
  (the cached prefix marked as such), the answer, tokens, time and the validator's verdict. For the Personalizer the
  personal-data gate's `fieldsSent` list is shown with it.
- **Agent flow** (`/ops/flow`): technique illustrations of how the multi-agent DAG is set up to work, drawn from the
  code's own registry, not hand-kept:
  - the DAG per dashboard and lens: engine rows → slices → natal core / dated frame → family readers, period readers,
    clock readers, roles → weave → lens linemen → card Oracle → Personalizer, with which node feeds which
    (`cards/pipeline.ts` `PIPELINE_CONSUMERS`, `prep/requirements.ts`, `prep/order.ts`, `agents/registry.ts`);
  - each node: its technique id and version, model and thinking level, output ceiling, timeout, cache rule, what it
    reads and who reads it, and its current prompt (system and user template);
  - the same picture over a drill or a live reading: each node coloured by what happened (fresh, cached, failed,
    simulated) with its time, so the flow and the run are one view;
  - one illustration per technique step (the confirmation steps of doc 12 §4, the roles of doc 13), linked from the
    node that runs it.
  The server serves the graph as JSON (`GET /api/admin-lab/flow?board=&lens=`), built from the registries so the picture
  cannot drift from the code; the admin page draws it as an inline-SVG DAG in the existing chart style.
- All three use the existing kit (`WorkspaceLayout`, `SpanTimeline`, `TableWrap`, `StackedBars`).

## 4. How it works when done

```mermaid
flowchart LR
  A[Admin: Start drill] --> B[Admin API] -->|signed| C[Server: POST drills]
  C --> D[live-drill event on the server Lambda]
  D --> E[Drill account + chart] --> F[Real engine pull, manifest, digest, slices]
  F --> G[Preparation queue, every dashboard]
  G --> H[Sub-agents and linemen: real prompts]
  H -->|drill context| S[Simulator: schema-shaped answer, timed, priced]
  S --> H
  H --> I[Oracle inputs per dashboard; optional simulated Oracle and Personalizer]
  D --> L[(drills, drill_steps, model_calls, agent_runs)]
  L --> V[Admin: Live drill view / Reading breakdown]
```

## 5. Steps in sequence

1. Commit the pending work: phase 2 (`wt/server-prep-p2`, its five commits and filed findings; M57) and the
   registration test script and findings (`wt/server-prep-p1`).
2. The registration fixes of §3 (`pullRest`, database use, level-3 and missing types, inactive charts, no sign-up cache
   for drills). Re-run the registration test on a new fake seed user, engine calls only: it must reach chart ready
   with every required type.
3. M58; `errors/classify.ts`; the call ledger written by `gemini.ts`, `bedrock.ts` and `promptCache.ts`; the new
   `agent_runs` columns filled by `withAgentRun`. *Beside step 4.*
4. Drill context, simulator, runner, the `live-drill` event, the drill account exclusions, the admin-lab routes.
5. Admin: the Ops section with Live drills. *Beside step 6.*
6. Admin: Reading breakdown (with cached-answer provenance and every prompt) and Agent flow (the DAG from the
   registries; `GET /api/admin-lab/flow`). Works on live readings from step 3 onward, and on drills.
7. Release to staging (engine unchanged; server with M57 and M58 applied first; admin API and web through their
   workflows), then run three drills: one fast, one at real pace, one with fault injection. Report the times against
   the plan's targets and every error class seen.

Code runs on Opus 5.5 at high effort; worktrees and installs by a Haiku agent; tests written but run only when Sachin
allows (his instruction today: no tests). No paid model call anywhere.

## 6. Phases

| Phase | Steps | Ships | Closing check |
|---|---|---|---|
| A Make the pull real | 1–2 | phase 2 committed, registration fixes | a fake new registration reaches chart ready with every required type |
| B See everything | 3–4 | call ledger, error classes, drills on the server | a drill run from a script completes with no provider call and its steps in the tables |
| C Admin | 5–6 | the two modules | screenshots of a live drill and of one breakdown |
| D Prove | 7 | release; three drills | the timing table and the error classes seen |

## 7. Recommendation

Intercept at the provider layer with a drill context, not by threading a fake through every agent: it covers every path
(including the older ones that ignore injection), makes "no paid call during a drill" a guarantee, and keeps the drill
exercising the real code. Isolate by a dedicated drill account per drill rather than marker columns on every store: live
reads cannot reach a drill chart, and deleting a drill is one cascade.

## Verification

- Server and admin: `tsc` clean; tests written for the simulator (each agent's schema accepted by its own validator),
  the classifier, the provider guard (a drill never reaches the network), the exclusions; run when Sachin allows.
- Staging: the registration test passes; a fast drill shows every stage, every call's prompt and answer, cache status
  and timings; a real-pace drill gives the time to chart ready, to every dashboard and to cards; the fault drill shows
  each injected error under its class with its resolution; CloudWatch shows no Gemini or Bedrock request during drills.

