# 01 — Free Hindu calendar apps: what the ad-funded tier offers, who uses it day to day, and how AdAstra would answer the same questions

Status: **research, 2026-12-26. Not a build plan; no code changed.** Companion to
[`02-panchang-computation-and-engine-inventory.md`](02-panchang-computation-and-engine-inventory.md) (how the panchang
is computed, what the engine holds, what can be ported through the server adapter).

Scope: the everyday, non-festival use of Hindu calendar and panchang apps by three groups (householders, business
people, working adults), in India and in the diaspora. Festival listings are out of scope.

<!-- SECTIONS-0-5 -->

## 6. How it could work inside AdAstra: answer the question, do not show the table

Sections 2 to 5 describe a product that prints the same tables for everyone in a city and leaves the reader to do the
work. This section sets the same need against what AdAstra already holds. Everything here is research for a plan; the
plan itself follows "How a plan is written" in `AGENTS.md`.

### 6.1 What the assistant has that a calendar app does not

| The app | AdAstra |
|---|---|
| asks for a city each time, or once | the person's place is stored (and must become their own city, not a reference city: doc 02 §2.2) |
| asks the reader to pick their birth star or Moon sign from a list to read tara bala and chandra bala | the birth star, Moon sign and lagna are already known; the engine returns the person's own tara bala, chandra bala and day grade (`muhurta` with a birth; stored in `kundli_day_overlays`) |
| knows nothing about the reader's situation | the wizard's facts, the confirmed answers and the declined topics (`docs/reading-engine/48`) |
| lists every window for every purpose | thirteen scenario rules already cut the day for one act (`src/reading/luckyTimes/scenarios.ts`) |
| cannot ask anything | can ask one question first, and can ask afterwards how it went (`AGENTS.md`, "We are making a Vedic astrology personal assistant", rules 2 and 4) |
| stops at the day | can say how the day sits inside the person's running period, when the reading already holds that |

### 6.2 A generic panchang against "specific to this person, or not shown"

The day's panchang is the same for everyone in a city, and rule 1 of the product says a thing that is not specific to
the person is not shown. Three ways to hold both:

| Option | Verdict |
|---|---|
| A free, generic "today's panchang" page like the apps | Not as the lead. It is what the calendar apps already give away, with years of trust behind them, and it breaks rule 1 |
| Never show the day's facts | No. They are the evidence for the answer, and people who know the terms want to check them |
| **The day's facts appear only as the "why" under a personal answer (chosen)** | The answer is always about this person's act, at their place, on their day (their tara bala and chandra bala). The limbs and windows that produced it sit one tap away, in plain words first and the Sanskrit name second (doc 45 §3.3) |

### 6.3 The answer, step by step

No astrology in Node and no engine call in the request path: every value comes from rows already stored.

1. **Recognise the question.** A timing question about an act: "good time", "good day", "when should I", a clock time
   or a day, and an act (sign, buy, travel, join, open, send, interview). Today the chat has no such class;
   `src/reading/buckets/classifier.ts:147-149` knows `tithi` and `panchang` only as terms to explain.
2. **Fill three slots, asking at most one question.**
   - *The act* maps to a scenario rule. If the words do not settle it, that is the one question ("What are you
     signing: a job offer, a lease, a sale?").
   - *The when*: a fixed time ("my interview is at 3 on Thursday") or a free choice inside a range ("this week").
   - *The where*: the stored city. Asked only when none is stored.
   Facts follow memory: a person whose job is on file is not asked whether they have one. Seven of the thirteen scenario
   rules already carry such a question (`ask: 'who' | 'job' | 'relationship'`).
3. **Read** the day rows of the person's city for the range, the person's overlay for those days, and the rule.
4. **Decide in code.**
   - *Fixed time:* what is running then. Inside an avoid band or not; which hora and choghadiya; the person's day
     grade. Three outcomes: clear; workable, with the one thing to watch; better moved, with the nearest better window
     in case they can move it. When the time cannot move, the answer says what is in their hands (begin a few minutes
     after the band ends; send the papers in the earlier window).
   - *Free choice:* the best windows in the range, as the Lucky times board computes them today (`scenarioDay`,
     `src/reading/luckyTimes/windows.ts:325`), and "no strong time this week" said plainly with the least-bad option.
5. **Say it.** One sentence with the answer and the window; the reason in plain words; what to avoid; and what the
   answer is: the timing of a start, not a promise about the outcome. Template wording suffices for this; a model is
   needed only when the question carries free text that has to be understood, or when the person asks how the day
   fits their reading.
6. **Remember and follow up.** The act and its time become an event in the person's ledger; the assistant asks later
   how it went. Confirmed answers are the only measure of whether the method helps (`AGENTS.md` rule 4).

What it costs: the window itself needs no model call and no engine call. Whether a timing answer counts against the
person's monthly questions is a product decision (§7). A plan must state, for a brand-new account, what starts any
paid call and how many times (`AGENTS.md`, "Anything that spends money needs a first-run journey test").

### 6.4 Question catalogue

"Rows" are fields of the stored day row (engine type `muhurta`) unless another type is named. "Status" refers to the
groups of doc 02 §4: **A** served and read; **B** served, not read by the API; **C** in the engine, not served;
**D** in no layer. Every row also needs the person's own city (doc 02 §2.2), which is not available today outside the
five reference cities.

**Householders**

| Question | Rows that answer it | Personal facts | The one question asked first | Stored rows enough, no model | Status |
|---|---|---|---|---|---|
| "Is today all right to buy the car (gold, the fridge)?" | tithi and star class, weekday, avoid bands, horas, Abhijit; choghadiya; the Pushya and Amrita Siddhi days | tara bala, chandra bala | "Can it wait a few days, or is it today?" | Yes for the day and the windows | A, with B (choghadiya) and C (weekday-and-star yogas); no vehicle or gold rule exists yet (`money.invest_buy` is the nearest) |
| "What time should we leave on Saturday?" | horas, choghadiya (Char), Varjyam, Yamaganda, Rahu kalam, star class; disha shool; Dhanishtha panchaka for a journey south | tara bala, chandra bala | "Which direction are you heading?" | Yes for the windows; no for direction | A (`travel.set_out`), B, and C (disha shool, Dhanishtha panchaka) |
| "When is Rahu kalam today?" / "Is now a bad time to start?" | `rahu_kalam`, `yamagandam`, `gulikai`, `durmuhurtam`, `varjyam` | none | none | Yes | A |
| "What is a good time for the puja at home tomorrow?" | Abhijit, Brahma muhurta, Amrit Kalam, avoid bands, choghadiya | tara bala | "Morning or evening?" | Yes | A and B |
| "When does Ekadashi start and end? When is Amavasya, Purnima, Pradosham this month?" | tithi spans; the tithi at sunrise; moonrise (for Sankashti) | none | "Which city are you fasting in?" (if none stored) | No: only the noon tithi is stored; even-numbered karana ends give the tithi ends | C and D (tithi spans, sunrise limbs, moonrise, date finder) |
| "My star is Rohini. Is this a good week for me?" | `tara`, `chandra_bala`, `grade` per day | birth star, Moon sign (known) | none | Yes | A |
| "Which days this month should I keep quiet?" (chandrashtama) | `chandra_bala.house_from_moon = 8` | Moon sign (known) | none | Yes, inside the stored month | A |
| "When can we do the housewarming (naming, first haircut)?" | an event search over weeks: lagna table, month and combustion rules, the family's stars | the family members' birth stars | "Is the date range fixed by travel or guests?" | No | D (no event rules verified in this repo; `tajika-prashna-muhurta/muhurta-events.md` §9) |
| "Why does my mother's calendar show a different tithi today?" | the day row and its place; the almanac family (doc 02 §2.3, §2.5) | none | "Which calendar does she use?" | Yes for the explanation; no for the other almanac's value | A for ours; C (Surya Siddhanta) unchecked |

**Business people**

| Question | Rows that answer it | Personal facts | The one question asked first | Stored rows enough, no model | Status |
|---|---|---|---|---|---|
| "Best time today to open the shop (start the new books, make the first sale)?" | choghadiya (Labh, Shubh, Amrit), horas (Mercury, Jupiter), Abhijit, avoid bands, tithi and star class | tara bala, chandra bala | "Is this the first day of a new place, or today's opening?" | Yes | A, with B (choghadiya is not read) |
| "Which day this week should we sign the lease?" | the week's rows; rule `work.sign_contract`; Mercury's motion | tara bala, chandra bala | "Can the other side move the date?" | Yes | A |
| "The signing is at 4 pm tomorrow. Anything to watch?" | what runs at 16:00: avoid bands, hora, choghadiya; Mercury's motion | the day grade | none (the time is given) | Yes | A, B |
| "When is the next Pushya day for buying gold?" (Guru Pushya, Ravi Pushya) | star spans and weekday over the coming weeks | tara bala on that day | none | Only inside the stored horizon (28 days), and only from the noon star | C (star spans; date finder), D (the weekday-and-star flag) |
| "Should I pay the supplier today or tomorrow?" | rule `money.invest_buy`; choghadiya; tithi class | tara bala | "Is it a payment you choose to make, or one that is due?" | Yes | A, B |
| "Is Mercury retrograde? Should I delay the launch?" | `planet_motion` on the day row; stations in `transit_range` | the houses involved, if the reading is open | "What are you launching?" | Yes for the fact | A |
| "Good day to travel for the deal?" | as the travel row above | as above | "Which direction?" | Partly | A, C |
| "A date to open the new office (buy the delivery van)?" | event search | the owner's star | "Which month?" | No | D |

**Working adults**

| Question | Rows that answer it | Personal facts | The one question asked first | Stored rows enough, no model | Status |
|---|---|---|---|---|---|
| "When should I send the application this week?" | rule `work.send_resume` | tara bala, chandra bala; job on file | "Is there a deadline?" | Yes | A |
| "My interview is Thursday at 3. Is that all right?" | what runs at 15:00; rule `work.interview` | the day grade | none | Yes | A, B |
| "Which day should I ask for the raise?" | rule `work.ask_raise` | tara bala; role on file | "Is a review already scheduled?" | Yes | A |
| "They want me to join on the 1st or the 15th. Which?" | the two days' rows: tithi and star class, weekday, the person's grade | tara bala, chandra bala | none (two dates given) | Yes for the comparison; no "join a job" rule exists | A (nearest: `work.start_project`) |
| "Is it a good day to resign?" | the day's rows; and the reading's view of the work period, which matters more than the day | the running period and what the person has said about work | "Have you already decided to leave?" | The day: yes. The decision: that is a reading, not a panchang answer | A for the day |
| "Good time to submit the exam form (start the course)?" | rule `study.exam_submit` | tara bala | "What is the deadline?" | Yes | A |
| "When should I book the flight home?" | travel row above | as above | "Which dates are possible?" | Partly | A, C |

What the catalogue shows:

- **Most everyday questions are answerable today from stored rows, for a person in one of the five reference cities.**
  The first gap is the city, the second is the chat's missing reader, the third is the fields served and not read.
- **The fixed-time question is the commonest shape and the board does not serve it.** Lucky times ranks windows for a
  free choice; "my meeting is at 3" needs the reverse lookup of step 4.
- **Observance dates and event muhurtas are the real gaps in the data** (groups C and D), not the daily windows.
- **A question about a decision is not a panchang question.** "Should I resign" is answered by the reading; the day
  only times the act once the person has decided.

### 6.5 What follows for the work, in order

1. The person's own city for day tables (doc 02 finding 2).
2. A deterministic day-table reader the chat can call, with the fixed-time lookup (new) beside the free-choice ranking
   (exists).
3. Read the fields already served: choghadiya, Godhuli, Vijaya, Nishita (doc 02 group B).
4. The adapter packs of doc 02 §5, pack 1 first: tithi and star spans, sunrise limbs, moonrise, month names, disha
   shool, the Dhanishtha panchaka window, the weekday-and-star yogas.
5. More acts as rules, each with a cited source: buy a vehicle, buy gold, join a job, open the shop, pay or collect.
   The open TODO that asks for scenario rules to move from Node to the engine applies to every new one.

## 7. Decisions that are Sachin's

1. **Does a timing answer count against the monthly questions?** It costs no model call when the words are templated.
2. **Is there any generic, signed-out "today" view** (the calendar apps' entry point), or is everything behind a chart?
3. **Per-city day tables:** pulled on demand for any city, or a fixed list that grows.
4. **Regional schemes by the person's choice:** choghadiya or Gowri; amanta or purnimanta month names.
5. **Event muhurtas** (housewarming, naming, a new office): in scope, later, or never. The rule tables need a
   verse-level pass first.

<!-- SOURCES -->
