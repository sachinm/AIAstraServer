# Conversational happy hours: the plan (engine, server adapter, AdAstra)

Status: **plan for review, 2026-12-26. No code written.** "Happy hours" is the conversational successor of the Lucky
times board. Evidence: [`02` engine inventory](../deep-research/panchang-calendar-apps/02-panchang-computation-and-engine-inventory.md)
(code read at engine tag `v1.4.5`, nothing run) and
[`01` calendar apps](../deep-research/panchang-calendar-apps/01-free-calendar-apps-offering-users-and-questions.md).

Sachin's brief (2026-12-26): AI-driven and conversational; prepared, planned and fully equipped for the individual to
answer their questions; not the generic table that already exists elsewhere.

## 0. Recommendation

**Prepare a personal timing pack for each person, let code decide the windows, and let the model hold the
conversation.** The person asks "Is 3 pm Thursday all right to sign?"; the assistant already holds their city's day,
their birth star and Moon sign, their running periods and what they have told us. It asks one question only if the
answer turns on it, then gives a verdict, a better time if there is one, and the reason.

| Where | What is needed | Size |
|---|---|---|
| PyJHora engine | **No edit.** Four wrong or doubtful functions are corrected in the adapter; counterexamples are recorded | none |
| PyJHora server adapter | One release, `v1.5.0`: four corrections, full-day spans, about ten new day fields | small; mostly existing functions |
| AdAstra API and web | Own-city day tables, the personal timing pack, three timing tools, the conversation, follow-up | the main work |

| Alternative | Verdict |
|---|---|
| A generic daily panchang page | Rejected: the free apps already give it away, and it is not about the person |
| Give the model the raw day table and let it work out the answer | Rejected: it would be doing astrology and clock arithmetic, and could invent a window |
| Template answers with no model | Rejected as the product (the brief is a conversation); kept as the fallback when the model fails |
| Wait for the adapter release | Rejected: stored fields already answer most questions; the release adds depth |

## 1. Start: what exists (checked in code)

- The engine's `muhurta` type serves about twenty kinds of window per place and day, and with a birth the person's
  tara bala, chandra bala and day grade.
- The API stores `day_tables` for **five reference cities only** and each person must pick one
  (`src/reading/luckyTimes/service.ts:91`). Sunrise-based windows can be about an hour off elsewhere in a zone.
- `user_current_location` holds the place as typed and the time zone; **its latitude and longitude stay null**.
- Thirteen act rules and a window scorer exist (`scenarios.ts`, `windows.ts scenarioDay`). They rank free choices; none
  judges a time the person already has.
- The chat cannot reach any of it: `muhurta` and `daily_grade` have no chat reader.
- Stored day rows are not refreshed when the engine version changes.

## 2. End goal

A person types or taps a question about timing and gets an answer about *their* act, in *their* city, on *their* day:

> **You:** Is 3 pm Thursday okay to sign the lease?
> **AdAstra:** Is that time fixed, or can you move it?
> **You:** I can move it a bit.
> **AdAstra:** Go for 3:40 instead. 3:00 falls in a stretch best avoided for starting things, and it clears at 3:23. The
> next hour suits agreements, and Thursday is a supportive day for you. *Why?*

(Times illustrate the form; they are not a reading.) What can no longer go wrong: another city's times, a window no
stored row supports, a question already answered, or a promise about the outcome.

## 3. PyJHora engine: what is needed

**No engine file changes.** The rule is no edit without a counterexample Sachin has accepted, and every fix below can
be made beside the call, as the adapter already does for `drik.nakshatra`.

| Function (`drik.py`) | Problem | Handled by |
|---|---|---|
| `panchaka_rahitha` `:3115` | adds 1 to the tithi; noon limbs for all windows; windows start at noon | adapter A1 |
| `durmuhurtam` `:1308` | Tuesday's night window has a day muhurta's length | adapter A2 |
| `vijaya_muhurtha` `:3032`, `godhuli_muhurtha` `:3012` | day Vijaya equals Abhijit; Godhuli differs from the published window | adapter A3 |
| `tithi` `:581` | end time from speed at noon; up to 17 min off on record | adapter A4 |
| `moonrise`, `moonset` `:459` | old horizon convention | adapter B5 |
| `sunrise` `:369` near the poles | wrong value instead of an error | adapter returns null with a reason |
| `pushkara_yoga` `:3244` | wrong branch test | not served |

One step before any of it: **run the engine for New York, 22 December 2026**, and confirm the hand-worked
differences (inventory §3.3). If Sachin later wants the engine itself corrected, that table is the counterexample.

## 4. PyJHora server adapter: release `v1.5.0`

All in `src/jhora/daily_export.py`; `CALC_VERSIONS["muhurta"]` 4 → 5, `daily_grade` 3 → 4 (it shares `_panchanga`).

**A. Corrections**

| # | Change | Done when |
|---|---|---|
| A1 | `panchaka_rahita[]`: each rising-sign window split where the tithi or star changes, scored with its own limbs and the plain tithi, sunrise to sunrise. The old `panchaka` field is removed (no API code reads it) | the 15 published rows for the reference day are equal |
| A2 | Tuesday's night Dur muhurta ends one night muhurta after its start | 22:26–23:25 on the reference day |
| A3 | `vijaya_day` = 11th day muhurta; Godhuli after its definition is chosen from a source, else dropped | published window, within 1 min |
| A4 | Tithi start and end by bisection | equals the even-numbered karana's end |

**B. Additions**

| # | Field | From |
|---|---|---|
| B1 | `tithis[]`, `nakshatras[]` with true spans; `panchanga_at_sunrise` | the bisection already used for yogas and karanas |
| B2 | `special_yogas[]` (Amrita Siddhi, Sarvartha Siddhi and the adverse ones); replaces the lookup in Node | `tamil_yogam` tables |
| B3 | `bhadra[]` (the Vishti spans), `dhanishtha_panchaka` | `karanas[]`; `next_panchaka_days` |
| B4 | `disha_shool`; `abhijit.cancelled_reason` on Wednesday | `disha_shool` |
| B5 | `moonrise`, `moonset` on the sunrise convention, null when there is none | rise function, adapter flags |
| B6 | `lagnas[]` (rising signs with times) | already computed for A1 |
| B7 | `calendar{}`: lunar month in both systems, samvatsara, era years | `lunar_month_date`, `samvatsara`, `elapsed_year` |
| B8 | choghadiya times as `CLOCK` objects, `scheme: "choghadiya_north"` | existing |

B7 is last and may slip: the purnimanta branch is marked unvalidated in the engine. Not in this release: the Tamil
Gowri table, Vakya mode, event muhurtas, date finders.

**Tests and docs.** Published-value tests for the reference day plus one summer day and one Indian city;
`docs/daily-types.md` and `docs/API.md` brought up to date. Measure one month's time and size at `v1.4.5` first; if
`v1.5.0` adds more than a quarter, put B6 and B7 behind `params.extras`.
**Release:** `develop` → `main` → tag → Lambda, only on Sachin's yes, then re-pull every stored day row.

## 5. AdAstra: conversational happy hours

### 5.1 The personal timing pack (prepared ahead)

One stored object per person, rebuilt daily and whenever a fact in it changes. No model call builds it.

| Part | Holds | Source |
|---|---|---|
| Place | own city, coordinates, IANA zone | `user_current_location`, resolved against a bundled city list (no outside geocoder) |
| Days | 28 days of that city's windows | `day_tables`, keyed by the city |
| Personal days | tara bala, chandra bala, grade, quiet days, the Moon's house from the lagna | engine, `muhurta` and `daily_grade` with the birth |
| Season | running periods and dated windows for work, love and money | the stored digest; read, never recomputed |
| Life facts | job, relationship, plans, confirmed answers, declined topics | companion memory (doc 48) |
| Planned acts | what they said they will do and when; past acts and how they went | the ledger |
| Shortlist | best windows in the next 14 days for the acts likely for this person | `scenarioDay` over the parts above |

"Likely" follows known facts only: a person who said they are job hunting has interview and application windows ready;
nobody is assumed to be.

### 5.2 Who decides what

| Code (from stored engine rows) | Model |
|---|---|
| which windows are clear, workable or better moved | understands the question: act, time, flexibility |
| the nearest better window | chooses the one question worth asking, or none |
| the precedence when rules conflict | explains in plain words, for this person |
| the reasons, each naming its row | connects the answer to what they have told us |

The model calls three read-only tools and may state only times they return:

1. `check_time(act, start, end?)` → verdict, what is running, reasons, nearest better window.
2. `find_times(act, from, to, limits)` → ranked windows, or "none strong" with the least-bad one.
3. `explain(window)` → the traditional names and rules behind it.

**One precedence rule, written down once**, because published pages contradict themselves (one site lists the same
41 minutes as both the best and an avoided window): avoid bands first; then the act's own exclusions; then the
personal day; then favourable windows; choghadiya and hora only rank what is left. A conflict is told to the person.

After the reply, code checks that every clock time in it was returned by a tool. If not, it retries once, then sends
the template answer. This checks facts; it is not a word filter.

### 5.3 The conversation

- **One question at most before an answer,** and only when it changes the answer. Never one already on file.
- **Fixed time:** never just "bad". Say what is in their hands: start after 3:23, send the papers earlier.
- **"Should I resign?"** is a decision, not a timing question: hand over to the reading, then offer to time the day.
- **Follow-ups keep context:** "what about Friday?", "and for the car?".
- **Afterwards:** offer to remember the act; ask once, later, how it went. That is the only measure of accuracy.
- **Not timed:** emergencies and medical decisions. Care is never delayed for a window. Money questions get the
  timing of an act, never advice on what to buy.
- Plain words first; traditional names under "Why". No engine names. No promise about outcomes.

### 5.4 API, screens and states

| Item | Behaviour |
|---|---|
| Chat | a new timing class in the classifier (act plus a time or "when"); routes to the happy-hours agent with the pack |
| `GET /api/happy-hours/today` | the opener: one line for the person's day and two or three questions that fit them; 202 while the pack is being prepared; 409 when no city is known |
| `POST /api/happy-hours/place` | sets the city; starts its pull; 202 |
| Entry | an "Ask about a time" box on the Lucky times page and in chat. The calendar stays, as the picture behind an answer |
| Preparing | "Getting your city ready"; until then **no other city's times are shown** |
| Model failure | the template answer from the same tool result |

Targets, to be measured: opener under 500 ms from stored rows; full answer within 10 s.

### 5.5 Data and cost

- Additive migration: coordinates and zone for the city; `day_tables` keyed by any city; `timing_packs`;
  `timing_acts` (act, planned time, outcome), sealed and account-owned like other personal rows.
- Stale rows: refetch when `calc_version` differs from the catalogue.
- New city: pull 7 days first, then the rest in the background. People in one city share its rows.
- **First run, brand-new account:** entering a birth and a city makes engine calls only, no paid model call. The first
  paid call is the person's first sent message; one message is at most one answer (up to three tool rounds, one
  retry). A journey test counts them. Cost per answer must be measured on a small run **Sachin approves first**; it
  stays under the existing $0.45 per chat response.

## 6. Architecture

```
engine -> adapter v1.5.0 (muhurta, daily_grade)
             | per city, shared           | per person
             v                            v
         day_tables                 day overlays + digest + memory
                  \                      /
                   personal timing pack (daily, no model)
                             |
 message -> classify -> model <-> check_time / find_times / explain   (code, stored rows only)
                             |
                   time check -> answer -> act saved -> later: "How did it go?"
```

## 7. Ingredients

| Need | Who |
|---|---|
| Engine run for the reference day; `v1.5.0` branch | engine session |
| Release tag, Lambda, re-pull of day rows | deploy session, on Sachin's yes |
| Bundled city list with zones, on the server | server session (the engine repo already ships one) |
| Migration, pack, tools, agent, evals | server session |
| Conversation screen | web session |
| Sources for new act rules (buy a car, buy gold, join a job, open a shop, pay or collect) | research, one citation per rule |

## 8. Steps in sequence

| # | Step | Owns | Done when | Parallel |
|---|---|---|---|---|
| 1 | Run the engine for the reference day; measure a month | `tests/research/` in the engine repo | differences confirmed or struck out | with 3 |
| 2 | Adapter `v1.5.0` | `daily_export.py`, tests, docs | published-value tests pass | with 3–5 |
| 3 | Own-city day tables and version refresh | `luckyTimes/places.ts`, `service.ts`, migration | Kolkata and Detroit read their own rows | |
| 4 | `check_time`, `find_times`, `explain`, precedence | new `src/reading/happyHours/` | unit tests: every band edge, after-midnight times, conflicts | after 3 |
| 5 | Personal timing pack | same folder | two people in one city get different shortlists | with 4 |
| 6 | Agent, prompt, classifier class, time check | same folder, prompts, registry | 40 recorded questions from the catalogue pass on fixtures | after 4, 5 |
| 7 | Conversation screen | web | phone and desktop screenshots, all states | with 6 |
| 8 | Remember and follow up | ledger, memory | an act is saved, asked about once, stored | after 6 |
| 9 | Read the `v1.5.0` fields; new act rules | rules, tools | Node's star-and-weekday lookup is deleted | after 2 |

## 9. Phases

| Phase | Steps | Ships | Closing check |
|---|---|---|---|
| 1 Right times | 1, 3 | every person's own city | sunrise and kalams for five cities within 1 min of a published page |
| 2 The conversation | 4–7 | happy hours in chat, behind a flag | first-run journey test; a small paid run after approval |
| 3 Depth | 2, 9 | `v1.5.0` fields, five more acts | reference-day tests; re-pull recorded |
| 4 Learning | 8 | follow-up and outcomes | first confirmed outcomes stored |

Step 2 can run beside Phase 1. Later: housewarming, naming and marriage dates (rules need a verse-level check),
the Gowri table, "when is the next Pushya day".

## 10. Decisions for Sachin

1. **Start?** Steps 1 and 3 need no release, no money and no paid model call.
2. **Quota:** should a happy-hours message count against the monthly questions? Recommended: yes for a full answer, no
   for the clarifying question or the daily opener.
3. **Release `v1.5.0`** and the re-pull, when built.
4. **Name on screen:** "Happy hours" or "Lucky times". Recommended: Happy hours for the conversation.
