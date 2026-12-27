# Happy Hours WP2: Revised Staged Release & Controlled AI Canary Plan

**Date:** 2026-12-27  
**Supersedes:** `docs/happy-hours/03-handoff-for-the-building-agent.md` §5 WP2 (non-AI release)  
**Prerequisite:** All deferred offline verification suites in `docs/TODOS.md` ("Deferred Pre-Release Verification & Test Execution (Enhanced WP1)") green, branches merged `--no-ff` into `develop`, and Sachin's visual sign-off on `375 / 820 / 1280` light & dark screenshots.

---

## 1. Guiding Principle & Compatibility Order

Enhanced WP1 ships a **3-tier hybrid architecture** (`HAPPY_HOURS_AI=0` and `HAPPY_HOURS_CHANDRASHTAMA_MODE=strict` by default):
- **Old web works on new server** (every REST addition in `/api/lucky/*` and GraphQL `birth_time_certainty` is backwards-compatible).
- **New web requires new server** (relies on `forYourDay`, `pendingFollowUp`, `card`, `why`, `rememberOffer`, `quotaNotice`, `confirmQuotaRequired`, and `/api/lucky/beginnings` + `/api/lucky/for-your-day/*`).
- **Mandatory deployment order:** Engine (`v1.5.0`) -> Server migration & API Lambda -> `day_tables` re-pull -> Web Amplify -> Staff-only Paid AI Canary -> Cohort Rollout.
- **Every stage requires Sachin's explicit "yes"** before execution (`AGENTS.md`).

---

## 2. Pre-Release Gates (Before Stage 2.1)

1. **Engine (`radha-happy-hours-wp1`):** Headless pytest (`--ignore=src/jhora/tests/test_ui.py --ignore=tests/test_ui.py`) and `test_v150_panchang_day.py` green; WP1.2 published Panchang cross-check completed for San Jose & Pune (`<= 1 min` window deltas, `<= 3 min` tithi/nakshatra end deltas).
2. **Server (`server-happy-hours-wp1`):** `npx.cmd tsc --noEmit`, `npm.cmd run prompts:check`, `tests/unit/reading/happyHours`, `tests/unit/reading/luckyTimes` (after resolving the untracked `evals/fixtures/day-tables/panchang-v5/` fixture gap logged in `docs/TODOS.md`), and `tests/unit/techniques/{contracts,summaries}.test.ts` + `rawSqlAllowList.test.ts` all green.
3. **Web (`web-happy-hours-wp1`):** `npm.cmd run typecheck`, `npx.cmd vitest run src/pages/lucky`, and `e2e/lucky-times.spec.ts` green, with `375 px`, `820 px`, and `1280 px` (light & dark) screenshots reviewed and approved by Sachin.
4. **Main Checkout Prisma Hygiene:** After `--no-ff` merge to `develop`, run `npx.cmd prisma generate` in `C:/Users/Owner/Documents/work/AIAstra_Server` (via Haiku sub-agent per `AGENTS.md`) so the shared `node_modules/.prisma` client includes `Auth.birth_time_certainty`.

---

## 3. Staged Rollout & Rollback Plan

### Stage 2.1 — Engine Release (`AIAstra_Radha` `v1.5.0`)
- **Action:** Merge `AIAstra_Radha` `develop` -> `main`, create annotated tag `v1.5.0` on `main`, triggering `aiastra-pyjhora` Lambda deployment (`AGENTS.md`).
- **Verification Gate:** Smoke test `muhurta` (`calc_version = 5`) and `daily_grade` (`calc_version = 4`) on the live `aiastra-pyjhora` Lambda for San Jose (`2027-01-07`, `2027-01-21`) and Pune (`2027-01-19`, `2027-01-22`) confirming `skipped_tithi`, `bhadra[]`, `calendar{}`, `moonrise: null` on no-moonrise dates, and `house_from_sun`.
- **Rollback:** Re-point the `aiastra-pyjhora` Lambda alias to `v1.4.5`.

### Stage 2.2 — Server Migration, Deploy & Day-Table Re-Pull (`AIAstra_Server`)
- **Action:**
  1. Apply additive migration `20261227100000_birth_time_certainty` via `npx.cmd prisma migrate deploy` and verify with `npx.cmd prisma migrate status`.
  2. Confirm Lambda env vars: `HAPPY_HOURS_AI=0`, `HAPPY_HOURS_CHANDRASHTAMA_MODE=strict`, `HAPPY_HOURS_SLOW_DAY_PROGRESS_MS=5000`, `READING_CACHE_RECYCLE_MINUTES=45`.
  3. Push `develop`, merge `develop` `--no-ff` into `release-candidate-staging`, and push `release-candidate-staging` (as `sachinm`) to deploy `aiastra-server-api` via `.github/workflows/deploy-api-lambda.yml`.
  4. Re-pull stored `day_tables` rows to `muhurta` `calc_version = 5` using `scripts/pull-day-tables.ts` across active reference places (`newyork`, `chicago`, `denver`, `sanjose`, `pune`).
- **Verification Gate:**
  - Verify `day_tables` rows carry `calc_version = 5` (and confirm `rowsFor()` auto-refreshes any remaining `v1.4.5` geo-place rows on read).
  - Verify existing web client continues working cleanly against new `aiastra-server-api`.
  - Verify `0` 5xx or Prisma errors in `app_error_events` and `aiadastra_admin` (`Usage › Errors`).
- **Rollback:** Re-deploy the previous `aiastra-server-api` Lambda version. The additive `auth.birth_time_certainty` column (`DEFAULT 'exact'`) does not break prior builds.

### Stage 2.3 — Web Release & Live Cross-Device Check (`AIAstra_WEB`)
- **Action:** Push `develop` -> merge `--no-ff` into `release-candidate-staging` -> push `release-candidate-staging` to trigger `.github/workflows/deploy-staging-amplify.yml` (`d20sdo476h9w6c`).
- **Verification Gate:**
  - Verify Aaj, Panchang, Muhurta, Masa, Bhava, `location-pill`, `"Manage plans"` Sankalpa drawer, `AlmanacBand`, `ForYourDayCard` (Wireframe 11), `FollowUpCard` (Wireframe 8), Wireframe 9 uncertain birth-time UI, slim `AskBar`, and Tier 1 `AnswerSheet` (`ask-reply`) on staging.
  - Verify `> 5 s` slow-city progress message on a fresh uncached city (`WP1.5`).
  - Execute the WP1.6 cross-device microphone checklist on Desktop Chrome, Android Chrome, and iOS Safari.
  - Confirm **0 paid LLM calls** logged on full browsing + Tier 1 questions.
- **Rollback:** Instant Amplify rollback to the previous staging build in `d20sdo476h9w6c`.

### Stage 2.4 — Controlled Paid AI Canary (`< $0.15`, Staff-Only)
- **Prerequisite:** Explicit "yes" from Sachin naming provider key (`gemini-2.5-flash` via `modelFor('fast')` / `HAPPY_HOURS_AI_MODEL`), query cap (**20 live Tier 2 queries**), and spend cap (`< $0.15` total estimated; `READING_SPEND_CAP_USD = $0.45` per-call guard).
- **Action:** Keep global `HAPPY_HOURS_AI=0`; enable `HAPPY_HOURS_AI=1` strictly for Sachin's staff account via `user_feature_overrides`. Execute 20 diverse compound/multi-day/conditional Muhurta questions (including fixed-time checks on Bhadra/Chandrashtama days, multi-act week searches, and quota confirmation flow).
- **Verification Gate:**
  - Median latency `<= 4 s`, p99 `< 10 s` (`HAPPY_HOURS_AI_TIMEOUT_MS=10000`).
  - Prefix cache hit share `> 70%` on follow-up questions in `aiadastra_admin` (`Usage` / `Agents`), with `llm_cache_entries` recycled cleanly after 45 minutes (`READING_CACHE_RECYCLE_MINUTES=45`).
  - Exact USD spend `< $0.15` across 20 queries; **0** Rahu Kaal or restraint violations; **0** leaked engine names (`Radha`, `pyjhora`, `jhora`).
- **Rollback:** Disable the staff `user_feature_overrides` entry immediately (queries transparently fall back to Tier 1 deterministic answers).

### Stage 2.5 — Beta Cohort & GA Rollout
- **Action:** Expand `HAPPY_HOURS_AI=1` to beta cohort accounts -> full GA after canary sign-off.
- **Verification Gate:**
  - Confirm first real newly signed-up account incurs **0 paid calls** across onboarding, all 5 Panchang tabs, and Tier 1 questions until its first confirmed Tier 2 question.
  - Monitor `app_error_events`, `QuestionGate` quota commits/releases (`402 quota_exhausted` vs fallback `uses: 0`), 45-min `llm_cache_entries` sweep, and `life_events` (`category: 'muhurta_beginning'`) outcome feedback rates.
- **Rollback:** Set `HAPPY_HOURS_AI=0` on `aiastra-server-api` Lambda (instant graceful fallback to Tier 1 deterministic Muhurta tools with zero downtime).
