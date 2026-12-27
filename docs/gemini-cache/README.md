# Gemini caches: when they are made, how they are tracked, and when they die

Rule set by Sachin on 2026-11-22; the limit lowered from 45 to 30 minutes, never renewed, on 2026-12-25. The login-time chat cache (7 days) was removed the same day. This file is the reference for every agent and every change that touches a Gemini
cache. `AGENTS.md` ("Gemini caches live for one request, 30 minutes at most") and `CLAUDE.md` point here.

## The rule

1. **A Gemini cache is made only for model work that reads the same large input more than once:**
   - the post-registration preparation run (the dashboards' sub-agents and linemen, `docs/techniques/11` §4.5);
   - a dashboard's card reading (the Oracle and the Personalizer for the cards the person chose);
   - a chat or card-chat answer, made when the question is asked.

   **Never** at sign-up, login, profile save or chart completion. A person who has not asked for anything has no cache.
2. **Every cache goes into the queue the moment it is made.** Its id is written to `llm_cache_entries` (the cache
   ledger) with: name, provider, model, user, kundli, the request it belongs to, its purpose, `created_at` and
   **`expire_by = created_at + 30 minutes`**. A cache that is not in the ledger is a defect.
3. **It is deleted as soon as its request is done.** A request is one preparation run, one dashboard's card reading
   (when the Oracle and the Personalizer have written every card), or one chat answer. All of a request's caches are
   deleted together, in one step, when it completes or fails.
4. **30 minutes is the hard limit, no matter what.**
   - The cache is created at Gemini with a lifetime of at most 30 minutes, so Gemini itself ends it even if every
     process of ours fails.
   - No renewal and no extension past `created_at + 30 min`: and a cache is never renewed: when it lapses, the next use makes a new one.
   - An expiry sweep runs every 5 minutes and deletes every cache whose `expire_by` has passed. A failed delete stays
     in the queue and is retried at the next sweep.
5. **Every step is logged:** create, hit, miss, delete, failed delete, expired by the sweep. Each model call records its
   cache status (`hit`, `miss`, `created`, `create_failed`, `rejected`, `off`) in the call ledger (`model_calls`,
   `docs/admin/14`). The admin Ops section shows it per reading.
6. **Drills never make a real cache.** Inside a drill the cache layer is simulated like the model call.

## Why

Cache storage is billed by the hour. A 7-day cache made at sign-up is paid for every hour whether or not the person
ever reads anything, and the caches that are useful (the chart prefix the sub-agents share) are needed for minutes, not
days. Deleting at the end of the request, with a 30-minute ceiling, keeps the cost tied to work actually done.

## How it works in the code

| Piece | Where | What it does |
|---|---|---|
| Reading caches (sub-agents, Oracle, Personalizer) | `src/reading/llm/promptCache.ts` | creates a cache for a prefix read more than once, records it in `llm_cache_entries` |
| The request's lease | `src/reading/llm/cacheLease.ts` | `withCacheLease(...)` records every cache a request used and deletes them all when the request ends |
| The expiry queue and sweep | `src/reading/llm/cacheSweep.ts` (`llm-cache-sweep` event, `runScheduledSweep`) | deletes every cache past `expire_by`; retries failed deletes |
| Call ledger | `model_calls` (`docs/admin/14`) | the cache status of every model call |
| Settings | `READING_EXPLICIT_CACHE` (on), `READING_EXPLICIT_CACHE_TTL_SECONDS` (at most 1800), `READING_CACHE_RECYCLE_MINUTES` (45, the idle clean-up timer; it cannot lengthen a cache), `GEMINI_CACHE_TTL_SECONDS` (at most 1800) | |

## State on 2026-11-22 and what changes

| Today | Change | Branch |
|---|---|---|
| A 7-day chat cache is made at sign-up, login, profile save and chart completion (`authService.ts:179,367`, `profileService.ts:105`, `kundliQueueService.ts:491`); `GEMINI_CACHE_TTL_SECONDS` defaults to 604,800 | Those calls removed; chat makes its cache when a question is asked | `fix/registration-pull` |
| Chat caches are tracked in DynamoDB pointers, not in `llm_cache_entries`, and are not swept | Chat caches written to `llm_cache_entries` with `expire_by`; lifetime capped at 45 minutes | `feat/ops-drill-ledger` |
| Reading caches: 30-minute lifetime, **sliding** (a hit can extend it), deleted after a build by the lease, recycled 45 minutes after last use | Lifetime capped at `created_at + 45 min` (no extension past it); `expire_by` column; sweep every 5 minutes deletes overdue caches | `feat/ops-drill-ledger` |
| Cache use visible only as totals (admin Engine › Cache) | Per call and per reading in the Ops section | `feat/ops-drill-ledger`, admin `feat/ops-section` |

When both branches are released this table moves to "done" and the rule above is the whole description.
