# Change log 23: the 7-day stored chart at Gemini removed; 45-minute limit on every stored chart (2026-12-25)

Ruling (Sachin, 2026-12-25): nobody approved a 7-day stored chart; no chart is stored at Gemini for more than
45 minutes. Trace that led here: `docs/TODOS.md`, items filed 2026-12-25 "December spend trace".

| When (UTC) | Layer | What changed | Why | Where | Who | Undo | Verified by |
|---|---|---|---|---|---|---|---|
| 2026-12-25 21:25 | AWS (Lambda `aiastra-server-api`, account 442728149528) | Environment variable `GEMINI_CACHE_ENABLED` `1` → `0`. The other 62 variables unchanged. | Stop the live API creating a 7-day stored chart on every signup, login, profile completion and kundli completion. | `aws lambda update-function-configuration`, via `amplifyv2` → `OrganizationAccountAccessRole`, session name `cache-off` | Claude session (December spend trace), on Sachin's "remove this immediately" | Set `GEMINI_CACHE_ENABLED=1` again (not wanted: breaks the ruling) | Read back: 63 keys, only this key differs, `LastUpdateStatus=Successful`, `State=Active` |
| 2026-12-25 ~21:40 | Gemini (the server's `GEMINI_API_KEY` project) | Deleted 2 stored charts: `cachedContents/hdod0t4uu2scnx68y276als4rvl6lfqr8dcvjzc8` (user `5c4a5043`, kundli `400bd04f`, 19,656 tokens, made 2026-12-19 17:34, would expire 2026-12-26 17:34) and `cachedContents/gw0iw50kiyp2bj2qtqzdh3wi6jsarqfuvxr0ky5o` (user `8a085ebd`, kundli `201d5c53`, 19,618 tokens, made 2026-12-19 08:43, would expire 2026-12-26 08:43). Both `gemini-3.8-flash`. | They were the only two caches on the key and matched the flat ~$0.47 a day on the bill. | Gemini REST `DELETE cachedContents/<name>` (free calls: 2 lists, 2 deletes) | Same session | None needed: a cache is a copy of chart data held in Postgres. **NO BACKUP**, none required | Second list returned 0 caches |
| 2026-12-25 | AdAstra API code (branch `feat/self-foundation-server`, uncommitted, **not deployed**) | Deleted `src/services/geminiCacheService.ts` and its callers in `authService.ts` (login, signup), `profileService.ts`, `kundliQueueService.ts` (kundli completion, with the unused `settledWithin` and `GEMINI_CACHE_WAIT_MS`), `geminiChatService.ts` (the old chat now always sends the chart); removed `getGeminiCacheTableName`, `getGeminiCacheTtlSeconds`, `getGeminiCachedContentsApiBase` from `src/config/env.ts`; removed the module's mocks from 10 test files. | The ruling. | Files named | Same session | `git checkout` the files and restore `geminiCacheService.ts` from commit `a7fe5b1` lineage (HEAD `546e822`) | `tsc --noEmit` and the affected unit tests (results in the session's report) |
| 2026-12-25 | AdAstra API code (same branch, uncommitted, **not deployed**) | `src/reading/llm/promptCache.ts`: `MAX_CACHE_LIFE_MS` = 45 min. `READING_EXPLICIT_CACHE_TTL_SECONDS` is capped at 2700; an extension never moves the expiry past created + 45 min (it used to slide 30 min on every use with no end); the sweeper deletes any cache on the key older than 45 min, whatever its name or registry row. `scripts/cache-pack-measure.ts`: `--ttl` capped at 2700. | The ruling: the 30-minute reading cache could be extended without limit while in use. | Files named; tests in `tests/unit/reading/promptCacheLifecycle.test.ts` | Same session | `git checkout` the two files | Same test run |
| 2026-12-25 (later) | AdAstra API code (same branch, **not deployed**) | Second ruling the same day (Sachin: "setup a new cache each time so each cache doesn't last more than 30 mins and has to be re-setup"): `promptCache.ts` no longer renews a cache at all. `geminiExtend`, `extend` and the `extended` counter are deleted; `MAX_CACHE_LIFE_MS` = 30 min; `READING_EXPLICIT_CACHE_TTL_SECONDS` can only shorten the 30 minutes; the sweeper deletes any cache on the key older than 30 minutes. `scripts/cache-pack-measure.ts` `--ttl` capped at 1800. This replaces the 45-minute cap in the row above. | The ruling. | `src/reading/llm/promptCache.ts`, `scripts/cache-pack-measure.ts`, `tests/unit/reading/promptCacheLifecycle.test.ts` | Same session | `git revert` the commit | `tsc --noEmit` (only the unrelated `v2api/service.ts` error), 44 cache tests pass |

## Left as it is

- DynamoDB table `aiastra-gemini-cache` (12 pointer rows, created 2026-09-15) is untouched. Nothing reads it once the
  code above ships; with `GEMINI_CACHE_ENABLED=0` nothing reads it now. Deleting the table is a separate decision.
- The Lambda variables `GEMINI_CACHE_TABLE` and `GEMINI_CACHE_TTL_SECONDS=604800` are still set and unused.
- The live Lambda still runs the old code with the switch off; the code removal and the 45-minute cap reach it on the
  next deploy. Until then the live reading cache is the old 30-minute one that renews itself while in use.

## How the 7-day cache came to be on (what the records show)

- Code: commit `a7fe5b1`, 2026-09-15 19:04 PT, "Add Gemini explicit context cache with DynamoDB pointers", default
  TTL `604_800` s. The DynamoDB table was created the same evening (2026-09-15 18:55 PT).
- 2026-09-17: the Terraform inventory records `GEMINI_CACHE_ENABLED=0` (free tier has no cache storage).
- Switched on: date unknown. CloudTrail hides the variable names in each change, and the Lambda logs keep 14 days.
  The oldest pointer row in DynamoDB is 2026-11-01 04:17 UTC, so it was on by then; the nearest configuration changes
  before that are 2026-10-26 02:12–05:19 UTC (session `ai@carbonlitesystems.com`).
