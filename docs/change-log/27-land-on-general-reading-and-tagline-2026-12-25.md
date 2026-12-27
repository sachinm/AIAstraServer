# 27 · Landing on General Reading; tagline "Lifestyle Vedic Astrology P.A."

**Date:** 2026-12-25. **Asked by:** Sachin. **Done by:** Claude Code session "December agent cost analysis".
**Where:** website only, `AIAstra_WEB` commit `0fe97dd` on `release-candidate-staging`.

**What and why**
1. Signed-in people land on General Reading (`/dashboard/chat`) instead of the You board: after sign-in, after sign-up and
   its welcome screens, from the header logo, and from any unknown address. Opening You queues its paid first reading, so
   landing there spent money on every new account. One constant holds the address: `src/lib/landing.ts`.
2. The tagline "Your Personal Vedic Astrologer" is now "Lifestyle Vedic Astrology P.A." on the home, sign-in and sign-up
   pages, the signed-in header, page titles, the search description, structured data, and the share tags and picture.

**Until:** Sachin's condition: the caching cost increase is dealt with, the way a dashboard reading is made is revised, a
reading costs under $0.30, and the refactoring is finished.

**Not changed:** You, Love and Work are still in the menu, and opening one still starts its first reading.

**Undo:** set `SIGNED_IN_HOME` to `/dashboard/you`; for the tagline change `PRODUCT_TAGLINE`, `index.html`, the landing
page and the share picture (`node scripts/generate-og-image.mjs`).

**Verified before:** `tsc` clean; full web suite 1,111 passed, 1 failed (`BoardV3.gate`, already failing before).

**Live check 2026-12-25:** deploys 51912746346 and 51913005471 succeeded. Home, sign-in, sign-up and pricing carry the new tagline and no old one. The CDN kept the old share picture (one-year cache), so commit `0910208` gave it a new name, `/images/og-adastra-ai-v2.png`; the live file matches. Not checked signed in: the header and the landing on General Reading. `develop` does not have `6ac8e89`, `0fe97dd` or `0910208` yet.
