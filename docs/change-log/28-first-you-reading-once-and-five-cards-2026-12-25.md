# 28 · The first You reading is bought once, and only after five cards are chosen

**Date:** 2026-12-25 (26 Dec UTC). **Asked by:** Sachin ("fix the double build and deploy to live"; "inform the user
they need to select 5 at least to set the dashboard"). **Done by:** Claude Code session "December agent cost analysis".

**Where:** server `9755fdc` and web `46de57a`, both on `release-candidate-staging`.

**Why**
- Two of three December sign-ups paid for the first You reading twice. `buildDigest` deleted every `area_builds` row of
  the kundli when it finished, including the "building" marker of a reading already running.
- The reading ran although the person had chosen three cards (the 25 December sign-up), or none: it was queued by opening the page.

**What**
- The digest rebuild keeps running markers and the card state document.
- The first You reading waits until the person has saved at least five cards (`CARDS_READ_MIN`).
- The picker and card removal need five cards (was three) and say "Select at least five cards to set up your dashboard".

**Cost note:** five chosen cards also get their own card readings (about $0.08 more today, from November's measured
card costs, about $0.16 from January). See `docs/TODOS.md`.

**Undo:** `git revert 9755fdc` (server) and `git revert 46de57a` (web) on `release-candidate-staging`, then push.

**Verified before:** server `tsc` clean, full suite 15 failures, the same 15 as live before; web `tsc` clean, board tests
all pass except `BoardV3.gate` "reads the board every 5 s" (failing before).

**Live check 2026-12-26:** server run 51920498284 and web run 51920503220 succeeded; both Lambdas on `api-9755fdc5796b`, Active; `/health` 200; the site 200 and its board script holds the new message. Not yet proven by a new sign-up: the next one should log a single `reading_build_done` for board `self`, after the cards are saved.
