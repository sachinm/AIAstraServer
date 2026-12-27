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

### Stage 2.1 — Engine Release (`AIAstra_Radha` `v1.5.0`) — **LIVE**
- **Deployed:** Merged `a09fafd` into `main` (`fb1062f42`), tagged `v1.5.0`, GitHub Actions run `52045209137` (`Deploy Lambda (OIDC)`) succeeded (`aiastra-pyjhora` live).
- **Verification Gate:** Smoke test `muhurta` (`calc_version = 5`) and `daily_grade` (`calc_version = 4`) on the live `aiastra-pyjhora` Lambda for San Jose (`2027-01-07`, `2027-01-21`) and Pune (`2027-01-19`, `2027-01-22`) confirming `skipped_tithi`, `bhadra[]`, `calendar{}`, `moonrise: null` on no-moonrise dates, and `house_from_sun`.
- **Rollback:** Re-point the `aiastra-pyjhora` Lambda alias to `v1.4.5`.

### Stage 2.2 — Server Migration, Deploy & Day-Table Re-Pull (`AIAstra_Server`) — **API & MIGRATION LIVE; CATALOG SYNC & RE-PULL PENDING**
- **Completed:**
  1. Applied additive migration `20261227100000_birth_time_certainty` via `npx.cmd prisma migrate deploy` (`Database schema is up to date!`, verified `auth.birth_time_certainty DEFAULT 'exact'`).
  2. Deployed `develop` (`0b6fa87bd`) → `release-candidate-staging` (`91f284f8b`) via GitHub Actions run `52048799701` (`aiastra-server-api` live; `HAPPY_HOURS_AI=0`, `0` server/Prisma errors in `app_error_events`).
  3. Added per-user `feature.happy_hours.ai` override (`src/boards/features.ts`, `resolveHappyHoursAiAccess` in `copilot.ts`, wired into `ask.ts` and `/api/lucky/setup`), summed multi-round token telemetry in `copilot.ts`, and fixed `scripts/pull-day-tables.ts` (`--calc-version 5` / `--force`) so stale `calc_version = '4'` rows are never skipped.
- **Remaining before Stage 2.4:**
  1. Sync `chart_data_types` (`npm run chart-catalog:sync` with valid AWS creds or Admin sync) so `muhurta` moves `4 → 5` and `daily_grade` moves `3 → 4` (required before `rowsFor()` auto-refreshes stale `day_tables`).
  2. Run `npx tsx scripts/pull-day-tables.ts --place all --from 2026-12-01 --to 2027-02-28 --calc-version 5` to upgrade stored `day_tables` rows (currently 605 rows at `calc_version = 4`).
- **Rollback:** Re-deploy the previous `aiastra-server-api` Lambda version. The additive `auth.birth_time_certainty` column (`DEFAULT 'exact'`) does not break prior builds.

### Stage 2.3 — Web Release & Live Cross-Device Check (`AIAstra_WEB`) — **LIVE ON AMPLIFY STAGING**
- **Deployed:** Merged `develop` (`a08e5b256`) → `release-candidate-staging` (`908ef8f02`), GitHub Actions run `52049772147` (`Deploy web to Amplify (staging)`, app `d20sdo476h9w6c`) succeeded.
- **Verification Gate:**
  - Verify Aaj, Panchang, Muhurta, Masa, Bhava, `location-pill`, `"Manage plans"` Sankalpa drawer, `AlmanacBand`, `ForYourDayCard` (Wireframe 11), `FollowUpCard` (Wireframe 8), Wireframe 9 uncertain birth-time UI, slim `AskBar`, and Tier 1 `AnswerSheet` (`ask-reply`) on staging.
  - Verify `> 5 s` slow-city progress message on a fresh uncached city (`WP1.5`).
  - Execute the WP1.6 cross-device microphone checklist on Desktop Chrome, Android Chrome, and iOS Safari.
  - Confirm **0 paid LLM calls** logged on full browsing + Tier 1 questions.
- **Rollback:** Instant Amplify rollback to the previous staging build in `d20sdo476h9w6c`.

### Stage 2.4 — Controlled Paid AI Canary (`< $0.15`, Staff-Only) — **HARNESS READY; AWAITING SACHIN'S EXPLICIT "YES"**
- **Prerequisite:** Explicit "yes" from Sachin naming provider key (`gemini-2.5-flash` via `modelFor('fast')` / `HAPPY_HOURS_AI_MODEL`), query cap (**20 live Tier 2 queries**), and spend cap (`< $0.15` total estimated; `READING_SPEND_CAP_USD = $0.45` per-call guard).
- **Action (after "yes"):**
  1. Keep global `HAPPY_HOURS_AI=0`; enable `feature.happy_hours.ai` strictly for Sachin's staff account:
     `npx tsx scripts/happy-hours-wp2-canary.ts --enable-staff-override --user-id=<staffUserId> --set-by=sachin --reason="WP2 Stage 2.4 canary"`
  2. Run the 20-query capped canary & gate evaluator:
     `npx tsx scripts/happy-hours-wp2-canary.ts --live --confirm-spend-cap-usd=0.15 --user-id=<staffUserId> --out docs/happy-hours/06-wp2-canary-report.md`
- **Verification Gate:**
  - Median latency `<= 4 s`, p99 `< 10 s` (`HAPPY_HOURS_AI_TIMEOUT_MS=10000`).
  - Prefix cache hit share `> 70%` on follow-up questions in `aiadastra_admin` (`Usage` / `Agents`), with `llm_cache_entries` recycled cleanly after 45 minutes (`READING_CACHE_RECYCLE_MINUTES=45`).
  - Exact USD spend `< $0.15` across 20 queries; **0** Rahu Kaal or restraint violations; **0** leaked engine names (`Radha`, `pyjhora`, `jhora`).
- **Rollback:** `npx tsx scripts/happy-hours-wp2-canary.ts --disable-staff-override --user-id=<staffUserId> --set-by=sachin --reason="WP2 Stage 2.4 rollback"` (queries transparently fall back to Tier 1 deterministic answers).

### Stage 2.5 — Beta Cohort & GA Rollout
- **Action:** Expand `HAPPY_HOURS_AI=1` to beta cohort accounts -> full GA after canary sign-off.
- **Verification Gate:**
  - Confirm first real newly signed-up account incurs **0 paid calls** across onboarding, all 5 Panchang tabs, and Tier 1 questions until its first confirmed Tier 2 question.
  - Monitor `app_error_events`, `QuestionGate` quota commits/releases (`402 quota_exhausted` vs fallback `uses: 0`), 45-min `llm_cache_entries` sweep, and `life_events` (`category: 'muhurta_beginning'`) outcome feedback rates.
- **Rollback:** Set `HAPPY_HOURS_AI=0` on `aiastra-server-api` Lambda (instant graceful fallback to Tier 1 deterministic Muhurta tools with zero downtime).
