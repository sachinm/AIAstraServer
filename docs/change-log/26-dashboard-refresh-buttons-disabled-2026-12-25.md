# 26 · Dashboard refresh buttons disabled

**Date:** 2026-12-25. **Asked by:** Sachin ("Just disabled the refresh icon on each dashboard", until the Gemini cache
cost work is done, target 3 January). **Done by:** Claude Code session "December agent cost analysis".

**What:** website only. `AIAstra_WEB` commit `6ac8e89` on `release-candidate-staging`: with `VITE_REFRESH_PAUSED=1`
(set in `.env.staging`) the fresh-reading button, the old reading-stamp button and the phone refresh icon are drawn
disabled, and the reminder dot and "deeper reading" notice are hidden. The phone icon stays usable when a free first
reading of a Love or Work lens is waiting behind it.

**Not changed:** the server. `POST /api/boards/:board/refresh` still accepts a refresh from a page opened before this
deploy, and first opening Love or Work still runs a build that re-makes the You reading (see `docs/TODOS.md`).

**Verified:** `tsc --noEmit` clean; board tests 324 passed, 1 failed (`BoardV3.gate` "reads the board every 5 s", which
fails the same without the change). Deploy run 51910043132.

**Undo / switch back on:** remove the `VITE_REFRESH_PAUSED=1` line from `.env.staging` on
`release-candidate-staging` and push. `develop` does not have this commit yet.

**Live check 2026-12-25:** deploy run 51910043132 succeeded; vedic-astrology.app returns 200 and its board script contains "Refresh paused". Not looked at in a signed-in browser.
