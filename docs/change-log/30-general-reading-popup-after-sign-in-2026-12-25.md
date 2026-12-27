# 30 · General Reading pops up after sign-in, over the You board

**Date:** 2026-12-25 (26 Dec UTC). **Asked by:** Sachin ("I logged in and I did not see General Reading open up on its
own. And there's no way to get back to the dashboards"). **Done by:** Claude Code session "December agent cost analysis".

**Fixes change 27:** that sent people to the chat page (`/dashboard/chat`), which did not pop up and had no close.

**What:** web only. Signed-in people land on `/dashboard/you` again, with the General Reading pop-up open over it; its X
(or Escape) leaves the dashboards. It opens once after sign-in or sign-up, and once per browser tab.

**Why landing on You is now safe:** since change 28 the server makes the first You reading only after five cards are
chosen, so opening the board costs nothing.

**Verified:** `tsc` clean; web tests 1,113 passed, 1 failed (`BoardV3.gate`, failing before); a browser run against a
stubbed server at 1440 px and 390 px: pop-up opens, closes to the card picker, stays closed after reload.

**Undo:** `git revert` the commit on `release-candidate-staging`.
