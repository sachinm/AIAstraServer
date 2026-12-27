# 35 - Happy Hours: the personal Panchang (2026-12-26)

| When | Layer | What changed | Why | Where | Who | Undo | Verified by |
|---|---|---|---|---|---|---|---|
| 2026-12-26 | PyJHora server adapter | `muhurta` calc 5: the Panchang day; Vijaya, Tuesday's night Dur Muhurta, panchaka rahita and tithi spans corrected. `daily_grade` calc 4: house from the natal Sun. No engine edit | `docs/happy-hours/02` Stage 0 | `AIAstra_Radha` `feat/v1.5.0-panchang-day` | Claude | Revert the commit | New tests against two published days; `test_doc34_daily.py`. Full suite not run; not released |
| 2026-12-26 | AdAstra API | Place from the phone or about 80 cities; rules of the day; significance; `GET /api/lucky/day`, `/month`; `POST /api/lucky/ask` (no model call). The personal overlay now reads `daily_grade`; older overlay rows are pulled again when read | Stages 1 to 3 | `feat/happy-hours` | Claude | Revert the merge | 61 tests, `tsc` |
| 2026-12-26 | Web | Aaj, Panchang, Muhurta, Masa, Bhava, Sankalpa; ask bar with browser speech | Stages 1 to 3 | `AIAstra_WEB` `feat/happy-hours` | Claude | Revert the merge | Unit tests, typecheck, browser journey, screenshots in `docs/screenshots/happy-hours-panchang/` |
| 2026-12-26 | Docs only | `docs/happy-hours/03`: handoff and wireframes for the building agent | Sachin's request | `docs/happy-hours-handoff` | Claude | Revert | Wireframes rendered at 390 and 1280 px |

No migration, no paid model call, nothing pushed or deployed.
