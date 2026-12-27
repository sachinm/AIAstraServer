# Happy Hours: handoff for the building agent

Written 2026-12-26. **Start here.** This file and [`03-wireframes.html`](03-wireframes.html) are enough to build from;
[`02`](02-plan-personal-panchang.md) is the approved plan behind them, and the
[engine inventory](../deep-research/panchang-calendar-apps/02-panchang-computation-and-engine-inventory.md) holds the
astronomy. Read `AGENTS.md` in this repo first, above all "Happy Hours is a purist Panchang".

## 1. The product in five lines

A person opens Happy Hours and sees **their own Panchang**: the Hindu day where their phone is, what each limb signifies,
one ruling for the day, and how the day stands to their Rashi, birth star, Lagna and Surya Rashi, for thirty days ahead.
They can speak to it, and it answers aloud. It is not a weather report, a score, or a generic table.

## 2. Rules that may not be changed (Sachin's words, 2026-12-26)

1. **Rahu Kaal is absolute.** No screen, answer or model reply may offer a beginning inside it.
2. **Traditional names lead:** Abhijit Muhurta, Rahu Kaal, Gulika Kaal. An English gloss goes under, never instead.
3. **No weather map,** scores, percentages or forecast tone. Keep the sanctity of the Panchang.
4. **Amavasya:** nothing auspicious begins. **Purnima:** begin only after Bhadra ends.
5. **Every limb shows its significance;** the page then gives **one** ruling, so two cards never contradict each other.
6. **Daily Timings keeps its form:** name, how it is reckoned, exact time, green or red marker.
7. **The place is where the phone is,** kept to about 10 km.
8. The engine is the only source of astrological data. Node orders and words it; it derives nothing.
9. **No paid model call without Sachin's yes,** naming the key, the count and the cost. No push, release or deploy without
   his yes. Never show the engine's name to a person.

Order of rules, in `src/reading/luckyTimes/rules.ts`: Rahu Kaal → Amavasya → Bhadra, Yamaganda, Gulika Kaal, Dur Muhurta,
Varjyam → Rikta tithi, Vyatipata, Vaidhriti → Chandrashtama, adverse Tara → Abhijit → other favourable times.

## 3. Where things stand

Merged into **local** `develop` in three repos. **Not pushed, not deployed.** Commits: server `2ea70a7`, web `d5faa82`,
engine `a09fafd`. If your clone lacks them, they have not been pushed yet: ask Sachin.

| Built and tested | Where |
|---|---|
| Engine adapter `v1.5.0`: Hindu date, spans, Bhadra, moonrise, corrections | `AIAstra_Radha/src/jhora/daily_export.py` |
| Place from the phone, or about 80 cities | `luckyTimes/places.ts`, `cities.ts` |
| Rules, significance, day, month, ask | `luckyTimes/rules.ts`, `significance.ts`, `panchangDay.ts`, `ask.ts` |
| Routes | `src/routes/luckyRoutes.ts` |
| Screens and ask bar | `AIAstra_WEB/src/pages/lucky/`, `src/lib/panchangApi.ts` |
| Real test data: 31 engine days near San Jose, with a made-up birth | `evals/fixtures/day-tables/panchang-v5/` |

**Known limits.** Checked against published pages for two days only. The full engine suite has not been run on `v1.5.0`.
A real microphone and the live engine's speed for a new city are untested. The tables cite Muhurta Chintamani by chapter
from memory; no verse was read. Findings are in `docs/TODOS.md`, "Filed 2026-12-26 by the Happy Hours build".

## 4. Contracts as built

Times are minutes from the date's local midnight and may pass 1440. All routes need sign-in and `LUCKY_ENABLED=1`.

| Route | Request | Response |
|---|---|---|
| `GET /api/lucky/setup` | | `{place, placeName, places[], scenarios[], picks[]}` |
| `PUT /api/lucky/place` | `{place}` or `{lat, lon, tz}` | 204, or 200 `{place}`; 400 |
| `GET /api/lucky/day?date=` | no date = the running Hindu day | `{place, today, day}`; 409 no place; 503 not ready |
| `GET /api/lucky/month?from=` | ten days a call, thirty in all | `{today, from, days[], missing[], slow[]}` |
| `POST /api/lucky/ask` | `{text, date?, context?}` | `{say, ask?, show?, context, handoff?}`; no model |

Types are in `src/lib/panchangApi.ts` (web). Before sunrise the running Hindu day is the previous date.

## 5. Work packages

Do them in order; those marked ∥ can run side by side. One branch each, off `develop`.

### WP1. Prove and finish what is built
| # | Task | Done when |
|---|---|---|
| 1.1 | Run the full engine suite on engine `develop` | green, or each failure explained |
| 1.2 | Compare ten days with a published Panchang: two cities, each with an Amavasya, a Purnima, a Tuesday, a Wednesday and a skipped tithi; include 7 Jan and 21 Jan 2027 | every window within 1 min, tithi and star ends within 3; differences written down |
| 1.3 | Birth time unknown: find or add how the profile records it; withhold Lagna and houses, and say why (wireframe 9) | test: no Lagna or house in the response |
| 1.4 | "How did it go?": when a person says they will begin something, offer to remember it; ask once afterwards (wireframe 8) | saved in the existing ledger, owner-only, asked once |
| 1.5 ∥ | Time a new city's first day and thirty days on the live engine | figures recorded; a first day over 5 s shows progress |
| 1.6 ∥ | Try the microphone by hand: Chrome on Android, Safari on iPhone, desktop Chrome | results noted; typing works everywhere |
| 1.7 ∥ | Check the significance and rule tables against an edition of Muhurta Chintamani | each row has a verse, or is marked "by custom" |

### WP2. Release (each step needs Sachin's yes)
Engine tag `v1.5.0` → server → pull stored days again with `scripts/pull-day-tables.ts` → web. The old web works on the new
server; the new web does **not** work on the old server. Check after each step; the roll-back is the previous version.

### WP3. The AI answers and presents (Sachin's Phase 3)
The bar understands anything about time in free words and shows only what was asked (wireframe 10).

- **The model speaks; the code decides.** Give it read-only tools over the existing functions and nothing else:
  `get_day(date)`, `get_month(from)`, `check_time(act, date, minute)`, `find_times(act, from, to)`. The last two come from
  splitting the fixed-time and free-choice branches out of `ask.ts`.
- **Send** the tool results, the person's "For you" lines, known facts and declined topics. **Never** their name,
  coordinates or birth details.
- **Check before sending:** every clock time and date in the reply must be in a tool result, and none may recommend a time
  inside a restraint. On failure retry once, then send today's rule-based answer.
- **Presenting:** the reply names one card to show: a timing, a limb, a day, or a short list of days. No free-form layout.
- At most one question back. Medical, wedding and "should I" handling stays as in `ask.ts`, decided **before** the model.
- Flag `HAPPY_HOURS_AI`, off by default. Register the agent (`src/agents/registry.ts`, `src/techniques/catalog.ts`).
  Follow `src/reading/cardChat/` for model access, spending cap and quota.
- **Done when:** 60 recorded questions pass against recorded replies; a new-account test counts paid calls (none before the
  first question, at most one answer per question); then a small paid run that Sachin has approved.

### WP4. It knows what today is likely about (Sachin's Phase 4)
Aaj opens with "Likely on your mind today": up to three acts, each with its good and avoid times (wireframe 11).

- Choose from **known facts only**, in this order: a plan dated today; the person's Sankalpa plans; recent questions;
  confirmed facts, such as a job search. The house Chandra passes through may order them, never add one.
- With no facts, ask one question ("What are you beginning this week?") instead of guessing.
- Each act shows why it is there ("You planned this") and can be dismissed for good.
- Reuse `scenarioDay` under `rules.ts`. New acts (buy a vehicle, buy gold, join a job, open a shop, pay or collect) each
  need a cited source.
- **Done when:** two people in one city see different acts, each traceable to a stored fact; a person with no facts sees
  the question.

## 6. Screens

All in [`03-wireframes.html`](03-wireframes.html), phone and desktop. 1 to 7 are built: treat them as the reference and
keep them. 8 to 11 are to build. Finished screenshots: `AIAstra_WEB/docs/screenshots/happy-hours-panchang/`.

| # | Screen | State |
|---|---|---|
| 1 | Where are you? | built |
| 2 | Aaj | built |
| 3 | Panchang, five limbs | built |
| 4 | Muhurta | built |
| 5 | Masa, thirty days | built |
| 6 | Bhava, twelve houses | built |
| 7 | Ask bar and its states | built |
| 8 | How did it go? | WP1.4 |
| 9 | Birth details missing or uncertain | missing: built; uncertain: WP1.3 |
| 10 | The AI's answer with one card | WP3 |
| 11 | Likely on your mind today | WP4 |

Look: quiet almanac page, fine rules, amber as the one accent, green and red only as shubh and ashubh. Touch targets at
least 44 px. Light and dark. No emoji. Markers always carry a text label for screen readers.

## 7. How to work

- **Worktrees:** link `node_modules`, copy `.env`; never install. Literal paths only (`AGENTS.md`). Do not touch the main
  server checkout: it holds other sessions' uncommitted work.
- **Server:** `npx tsc --noEmit`; `npx vitest run tests/unit/reading/luckyTimes`.
- **Web:** `npm run typecheck`; `npx vitest run src/pages/lucky`;
  `npx playwright test --config e2e/playwright.config.ts e2e/lucky-times.spec.ts` (also makes the screenshots).
- **Engine:** the `.venv` in `AIAstra_Radha`; `python -m pytest src/jhora/tests/test_v150_panchang_day.py`. No edits to
  engine files; only the adapter.
- Keep the test that no offered time overlaps a restraint on any day. If it fails, the change is wrong, not the test.
- Each package: tests, screenshots, a row in `docs/change-log/`, findings in `docs/TODOS.md`, merge `--no-ff` into
  `develop`. Stop any server you start.

## 8. Waiting on Sachin

| Question | Until he answers |
|---|---|
| Do Chandrashtama and an adverse Tara close the whole day? It left about 10 clear days of 30 for the test birth | keep strict |
| Does an AI answer count against the monthly questions? | build it to count, behind the flag |
| Push and release | do neither |

**Not in scope:** festival lists, wedding, housewarming or naming muhurtas, signed-out pages, other languages, the Tamil
Gowri or Vakya almanacs, notifications, ads.
