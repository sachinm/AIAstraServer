# Career reading DAG: stages, agents, models and the order of techniques

Life aspect: **career** (job search, job change, promotion, security, and the long-range wealth variant).
Written 2026-12-26 from the rounds run on 2026-12-12 to 2026-12-25 for kundli `75b0d618` (the record is
[05-run-record-2026-12-25.md](05-run-record-2026-12-25.md)). The data read is in [02](02-data-slices.md), the system prompt
of every agent in [03](03-system-prompts.md), and the recipe for another person in [04](04-run-for-another-person.md).

## 0. What this is, in one paragraph

A multi-agent reading that answers a dated career question from the stored rows of one kundli and nothing else. One
orchestrator model (Claude Fable 5.1 in these runs) fixes the subject, pulls the rows read-only, builds plain-text sheets
by joining rows, writes one shared brief, fans out thirty to a hundred-plus reader agents (Claude Sonnet, background, fast
mode) that each read one item by one school or one layer and return scores in a fixed grammar, runs checker agents beside
them (advocate, sceptic, sheet check, rule sources, independence, public facts), tallies the scores by family in Python,
then writes the astrologer's ledger as the **Oracle** and the plain-words answer as the **Personalizer**. Nothing
astrological is computed anywhere in the pipeline: every house, dignity, date and star comes from a stored row produced by
the calculation engine, and every join is a date comparison or a lookup in a stored table.

How it relates to the other two career pipelines in this repo:

| Pipeline | Where | Runs on | Shape |
|---|---|---|---|
| Runtime reading flows | `src/reading/` (`READING_FLOW` single, graph, oracle; Self v3 build; cards) | Gemini through `READING_MODEL_*` | readers → code count → Oracle → Personalizer → repair |
| Blind career engine (Gemini Neon series) | `docs/techniques/career-blind/00`–`13`, `src/reading/careerBlind/` | code engine + Gemini Stage 7 personalizer | extractor → selector → 4 workers → convergence → playbook → gates |
| **This DAG** (session-run, stored rows, many schools) | this folder, `docs/briefs/2026-12-25-*` | Fable 5.1 seat + Sonnet readers + Python | pull → sheets → brief → fan-out → tally → Oracle → Personalizer |

This DAG is the research-grade form: it is how a human-supervised reading was produced in a Claude Code session. Its
prompts are drafts in the canonical prompt workspace (`docs/system-prompt/planning/00` §1.2 governs promotion into
`src/reading/prompts/`).

## 1. The DAG

```mermaid
flowchart TD
    S0["S0 Fix the subject<br/>orchestrator (Fable 5.1)<br/>kundli id, question, horizon, residence, as-of date, standing rules"]
    S1["S1 Pull, read-only<br/>scripts/audit/pull-stored-kundli.ts<br/>scripts/audit/pull-window-readonly.ts<br/>no model, no engine call"]
    S2["S2 Readiness check<br/>Sonnet agents, one per data step<br/>stored / missing / disagreeing"]
    S3["S3 Build sheets<br/>Python joins (j1_build.py and kin)<br/>no ratings, no derivation"]
    S4["S4 Sheet check<br/>Sonnet agent, inline read-only Python<br/>60 to 80 values against raw rows"]
    S5["S5 Write the brief<br/>orchestrator<br/>docs/briefs/&lt;date&gt;-&lt;kundli&gt;-&lt;question&gt;-agents.md"]
    S6["S6 Reader fan-out<br/>Sonnet, 30 to 113 agents, background, fast<br/>A schools · B charts · C conditions · D clocks · E yearly charts · F transits"]
    S7["S7 Checker fan-out<br/>Sonnet, in parallel with S6<br/>G1 advocate · G2 sceptic · G3 sheet · G4 rule sources · G5 independence · H1 H2 public facts"]
    S8["S8 Collect and tally<br/>Python (j1_tally.py, j1_final.py)<br/>family weights from G5, sensitivity, stretch averages"]
    S9["S9 Oracle astrologer<br/>Fable 5.1<br/>technical ledger: dates, supporting items, tiers, conflicts, trust"]
    S10["S10 Personalizer<br/>Fable 5.1<br/>plain words, same dates, house style, one question"]
    S11["S11 Guard<br/>deterministic<br/>engine-name redaction only (doc 82)"]
    S12["S12 File<br/>docs/TODOS.md findings · docs/change-log row · brief kept"]
    S0 --> S1 --> S2 --> S3 --> S4 --> S5
    S5 --> S6
    S5 --> S7
    S4 -. mismatch: fix builder, rebuild, re-rate affected cells .-> S3
    S6 --> S8
    S7 --> S8
    S8 --> S9 --> S10 --> S11 --> S12
```

Sequential where a stage needs everything before it (S0 to S5, S8 to S12). Parallel where items are independent (S6 and S7
together; inside S6 every item at once). The S4 loop ran once in the day-level round: a sheet defect found by three agents
sent the builder back to S3, and the affected items were re-rated instead of restarting the round.

## 2. Node table

| Node | Who / model | Reads | Emits | As run | On failure |
|---|---|---|---|---|---|
| S0 | Orchestrator, Fable 5.1 | the question in chat, `AGENTS.md`, `SOUL.md`, memory rules | subject card: kundli id, residence `place_key`, horizon, question type, as-of date | minutes | stop and ask only if the kundli is ambiguous (the "Sachin's kundli" rule) |
| S1 | Script, no model (Haiku may run it) | `kundlis`, `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `transit_range_skies`, `kundli_transit_overlays`, `day_tables`, `kundli_day_overlays` | JSON files in the session scratch folder (see 02 §3) | 1 to 3 min | a missing row is "not stored"; a missing sky or overlay needs an engine pull, which needs approval |
| S2 | Sonnet, one agent per step (natal, divisional, dashas, annual, sky, day tables) | the JSON files with `python -I` | stored / missing / withheld / disagreeing; ready, ready with a caution, not ready | 5 to 10 min, background | re-run the one agent; a "not ready" step is named in the brief as no weight |
| S3 | Python written by the orchestrator | the JSON files | sheets (`*_natal.txt`, `*_clocks.txt`, `*_year.txt`, `*_timeline.txt`, `*_days.txt`, `*_changes.txt`) with a header that says stored values only, no ratings | seconds to run, 20 to 40 min to write | a crash is fixed in the script; the sheet is rebuilt whole |
| S4 | Sonnet (items G3, H4) | sheets and raw rows | mismatch list with cell, sheet value, stored value | 10 min | fix the builder, rebuild, re-rate only the cells that changed grade |
| S5 | Orchestrator | readiness reports, settled points from earlier rounds, technique notes under `docs/deep-research/` | the brief file (shared rules, files, settled points, report shape, items) | 20 to 40 min | a brief error is edited once and the agents told; never a second brief for the same round |
| S6 | Sonnet, background, fast mode | the brief, the sheets, `docs/deep-research/`, the web for a school's own text | a report under the word cap and score lines in the fixed grammar | 15 to 60 min for the whole fan-out | HTTP 429 (usage limit): resume each stopped agent with one message after the reset; never restart from scratch |
| S7 | Sonnet, background | same as S6 plus raw rows (G3), rule notes (G4), the item list (G5), the web (H) | findings, not scores (except G1 and G2, which also score) | with S6 | same as S6 |
| S8 | Python written by the orchestrator | the reports saved to `*_reports/<item>.txt`, the G5 weights | the table per unit (day, half-day, week, half-month, month, period) and the sensitivity list | minutes | a report whose lines do not parse is read by hand; the item is marked "no scores" |
| S9 | Oracle, Fable 5.1 | tally, every report, the checks, settled points, open findings | the astrologer's ledger (03 §3.16) | 30 to 60 min | a conflict the ledger cannot settle is written as a conflict |
| S10 | Personalizer, Fable 5.1 | the ledger, what the person said in chat, the house style | the chat answer (03 §3.17) | 20 to 40 min | none; the answer is delivered with its caveats |
| S11 | Deterministic | the answer | the answer with engine names redacted in place | instant | none |
| S12 | Orchestrator | findings, edits made | `docs/TODOS.md` items, `docs/change-log/<n>-*.md` row, the brief stays in `docs/briefs/` | 10 min | a finding not filed before the session ends is the rule broken (`CLAUDE.md`) |

Agent transcripts in the task output files were **empty (0 bytes)** in these runs: a report exists only as the message
the agent sends back, so S8 begins by saving every report to a file by hand.

## 3. Models and seats

| Seat | Model as run | Rule |
|---|---|---|
| Orchestrator, Oracle, Personalizer, sheet builder, tally | Claude Fable 5.1 (the session model, one seat; the user named this model for the reading) | `AGENTS.md` item 000: Fable advises and does not run as a sub-agent; here it was the session itself |
| Every reader and checker | Claude Sonnet, fast mode, background | `AGENTS.md` items 000 and 0000; `SOUL.md` §0 |
| Fixed scripts (pulls) | Haiku at medium effort when delegated; run by the session when not | `AGENTS.md`, "Installs and worktree creation go to Haiku" |
| Joins and tallies | Python, no model | the readiness rule: counts and joins are allowed, derivations are not |

Two facts bound this choice and must travel with the prompts:

1. **Privacy ruling.** `docs/privacy/01` excludes Claude Fable 5 and 5.1 as production synthesis models: Bedrock retains
   their traffic up to 30 days with possible human review, which contradicts the product's privacy claim. So Fable 5.1 held
   the Oracle and Personalizer seats **in the session**, for a research reading; in the product those seats are
   `READING_MODEL_ORACLE` (falls back to `READING_MODEL_SYNTH`, then the Gemini flash default) and `SELF_PERSONALIZER_MODEL`
   (`src/config/env.ts`). The prompts in 03 are written model-neutral and carry a header naming the seat holder.
2. **QA-phase data.** Since 2026-11-08 every stored kundli is test data for QA, which is why a session model could read the
   rows and why no reading from these runs was written to `docs/readings/` (the user's own readings are answered in chat; no
   document unless asked, 2026-12-11).

## 4. Horizons: the form of the reading at each zoom

Each zoom reused the sheets of the zoom before it and added one finer sheet. The sequence as run:

| Zoom | Brief | Readers | Unit and score grammar | New sheet |
|---|---|---|---|---|
| Readiness and method | `2026-12-25-rath-method-reading-agents.md` (Sources A, B, C) | 23 + 34 | prose: what is stored, what the texts say | raw JSON only |
| Half-year, one school | `2026-12-25-sumit-h1-2027-career-agents.md` | 32 | grade strong / moderate / mixed / weak per item | `h1_timeline`, `h1_dashas`, `h1_year` |
| Quarter, all layers | `2026-12-25-sumit-q1-2027-all-layers-agents.md` | 36 | For / Against / Mixed, month lines, grade | `q1_vargas`, `q1_argala_aspects`, `q1_states`, `q1_dashas`, `q1_year`, `q1_daily` |
| Quarter, by school | `2026-12-25-sumit-q1-2027-schools-agents.md` | 53 | `VOTES J1..M2` (-2..+2 per half-month) and `QUESTIONS` (promotion, role change, stability, pay, backing, visibility) | `s1_schools`, `s1_daily`, `s1_double_transit` |
| Month, by event and week | `2026-12-25-sumit-jan-2027-events-agents.md` | 113 | `EVENT <layoff|jobchange|promotion|other> W1..W4` or `SUPPORT W1..W4` | `m1_daily`, `m1_clocks` |
| Year, by month | `2026-12-25-sumit-year-2027-agents.md` | 56 | `EVENT <...> = J F M A M J J A S O N D` or `SUPPORT = ...` | `y1_timeline`, `y1_clocks`, `y1_days`, `y1_annual27` |
| Year, one school | `2026-12-25-sumit-rath-year-2027-agents.md` | 44 | same as the year round, Rath's rules only, tiers [A] [B] [C] | reuses `y1_*` |
| Long range, wealth variant | `2026-12-25-sumit-long-range-wealth-agents.md` | 57 | `SIZE 0..4`, `AMOUNT yes|no`, `TRILLION supported|not supported|cannot say`, `WHEN P1..P8` | `w1_natal`, `w1_clocks`, `w1_years`, `w1_slow` |
| Day, by action | `2026-12-25-sumit-q1-2027-daily-job-search-agents.md` | 48 | `DAY MM-DD [AM|PM] r i o` (-2..+2 for reach out, interview, offer), `TOP`, `DAYLEVEL`, `confidence` | `j1_days`, `j1_changes` |

Before these, two rounds set the frame: the career triangulation and Rath extracts of 2026-12-12 and the back-test of
2026-12-18 (`docs/briefs/2026-12-18-sumit-career-backtest-agents.md`), which found the project's career dating rules no
better than chance on twelve of the person's own job changes and found nothing better in a wide search of 5,108 rules.
Every later brief carries that sentence.

## 5. The order of techniques inside a reading

Every reader follows this order for its item; the Oracle follows it across items. It is the project's order of judgement
(`src/reading/prompts/method.md`, `docs/reading-engine/43` and the `career-reading` and `transit-reading` skills) with the
school layer added.

1. **Frame.** Houses and lords for work: 10th status, 6th service, 7th trade, 2nd and 11th pay, 9th and 5th ends of a
   job, 8th breaks, 12th loss or distance. Karakas: Mercury, Sun, Saturn. Points: Arudha Lagna (image), A10 (position),
   Ghati Lagna (power), Hora Lagna (money). D10 first; D1 and D9 confirm; other divisions only for their own subject
   (D2 money, D3 effort and colleagues, D4 place, D5 authority, D6 disputes, D8 breaks, D11 gains, D24 skill, D30 trouble,
   D60 final check). Scorpio and Aquarius carry two lords; the stored lord may be Rahu or Ketu and most schools use the
   natural lord, so the sheets print both.
2. **Promise.** For each frame planet: dignity **with its stored cancellation result**, stored yogas (withheld means not
   judged), argala and virodhargala, avastha, strength tables, arudhas and special lagnas. A planet is never called
   debilitated, combust or weak without the cancellation line beside the word.
3. **Clocks, by family.** Primary: Vimshottari, the conditional dasha whose eligibility row says it applies (here
   Chathuraaseethi Sama: 10th lord in the 10th), Narayana of D1 and of D10. Secondary: Karaka, Chara, Sudasa. Confirmers:
   Yogini, Tithi Ashtottari. Clocks whose eligibility row says `applies: False` get no weight. One planet is one vote
   (Saturn seen from three reference points is one signal). A dated window needs two clock families and a slow trigger.
4. **Yearly chart.** The Tithi Pravesha chart in force (its own start to the next), its D10, the yearly Tithi Ashtottari
   inside it, Mudda and Patyayini, the solar return with Tajika and sahams. It confirms or contradicts; it never opens a
   window on its own. The year ruler is disputed (weekday lord in a student's note, hora lord in P.V.R. Narasimha Rao's
   paper), so both are given.
5. **Slow transits.** Saturn, Jupiter, Rahu, Ketu: sign, house from the ascendant, from the Moon and from Arudha Lagna
   (all read from the stored overlay), stations, what birth point each sits on. Double transit of Jupiter and Saturn on a
   house, split at the sign-change dates because the stored monthly row merges a month in which either planet moves.
6. **Fast transits.** Sun, Mercury, Venus, Mars by degree against birth points (a contact is two stored degrees within
   about three degrees in the same sign), Mercury's retrograde span, new and full Moons, eclipses.
7. **Day.** The Moon's house from the ascendant, the Moon and Arudha Lagna; the tara from the birth star; the lunar day
   group; the karana (Vishti avoided); the weekday; planetary hours, choghadiya, Abhijit and the avoid bands, read in
   half-days (10:00 and 15:00 states from stored change times).
8. **Combine.** Family means, then a weighted total (§6). Count how many families are positive and negative.
9. **Check.** Advocate and sceptic; rule sources (classical, modern, project synthesis, unsourced); independence (which
   items share inputs); sheet check against raw rows; public facts kept apart from astrology.
10. **Write.** The Oracle's ledger first (technical, attributed, with trust), then the Personalizer's answer (plain words,
    same dates).

Attribution runs through every step: "in the ... school", a source for every rule (file and line, or URL), a teacher
named only for a rule read in that teacher's own text, never in a teacher's voice, each rule marked own text, student or
school, classical text, third party, project rule, or our inference.

## 6. Combination and weights

**Quarter by school (`s1`).** Each school's `VOTES` (-2..+2 per half-month) was summed with confidence as a tie-breaker;
schools that said "not stored" scored 0 and were listed as silent.

**Day by action (`j1`).** The independence checker (G5) grouped the 48 items into six families because many read the same
inputs; the tally averages inside a family, then weights the families:

| Family | Weight | Items |
|---|---|---|
| Moon and day limbs | 0.25 | A8, A10, A12, [A13 + A14], F3, F4 |
| Period lords | 0.20 | A2, A4, [B1..B5], [C1, C3, C4, C5, C6], D1, D5 |
| Yearly charts and their clocks | 0.18 | A3, A6, D6, D7, E1, E2, E3 |
| Fast planets | 0.15 | A9, C2, C7, F2 |
| Sign dashas and Jaimini | 0.12 | A1, A5, D2, D3, D4 |
| Slow planets | 0.10 | A7, A11, F1 |
| Change-date clusters | 0 | D8 (shows when clocks shift, not which way) |

Grades for the day table: best at or above 0.50, good at or above 0.30, fair at or above 0.10, quiet below. A date is
called **robust** only if it stays in the top group under the alternative weightings (equal weights, Moon family removed,
one school at a time). The weights are the checker's judgement; nothing in them is tested against outcomes.

## 7. What the checks changed

- The sheet check (G3) found wrong half-day cells in the first day sheet (karana on 46 half-days, lunar day on 7, star on
  5). The builder was fixed, the sheet rebuilt, one item re-rated 14 half-days; one half-day changed grade. The same defect
  had touched the two earlier day-level answers, which the final answer replaced and said so.
- The independence check (G5) collapsed 48 items into six families; agreement across items was less than it looked.
- The rule-source check (G4) found that only the Moon's houses with vedha, chandra bala and the calendar classes (lunar-day
  groups, star classes, Vishti, Abhijit) are classical; the job-search scenario rows are the project's own synthesis; the
  Mercury-retrograde avoidance has no classical source; Abhijit conflicts with the Wednesday rule.
- The sceptic (G2) found that most "good days" are shared by everyone with this Moon sign and birth star, and that only one
  stretch had support specific to the chart from two separate clocks.
- The cluster item (D8) gave direction to nothing and was weighted zero.

## 8. Limits that travel with every answer

Career dating rules failed the person's own back-test; no day rule was ever tested; the stored Chara dasha is not K.N.
Rao's version (his table came from a desktop export); Sudasa and D10 Narayana match the desktop program at levels 1 and 2
only; a D10 debility has records that disagree on its cancellation; dasha boundary days can be a day early at the residence;
the birth time looks rounded, so charts finer than D30 get no weight; nothing yearly or transit-based is stored after 2036,
and the day overlay was stored for some months only. Each of these is either a settled point in the brief or an item in
`docs/TODOS.md`.
