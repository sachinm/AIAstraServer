# 01 — Free Hindu calendar apps: what the ad-funded tier offers, who uses it day to day, and how AdAstra would answer the same questions

Status: **research, 2026-12-26. Not a build plan; no code changed.** Companion to
[`02-panchang-computation-and-engine-inventory.md`](02-panchang-computation-and-engine-inventory.md) (how the panchang
is computed, what the engine holds, what can be ported through the server adapter).

Scope: the everyday, non-festival use of Hindu calendar and panchang apps by three groups (householders, business
people, working adults), in India and in the diaspora. Festival listings are out of scope.

**Evidence marks.** **[V]** checked by three independent verifiers against the page (25 claims, all 3–0). **[1]** read
once by a research agent, not cross-checked. **[C]** a company's or third party's own figure. Pages were read on
2026-12-26. The research agents ran on Fable 5.2.

## 0. Answer first

1. **The free tier gives away nearly the whole panchang.** A person who only wants the table is well served. Being
   another table is not a product for AdAstra.
2. **It earns in three ways:** ads with a cheap ad-free tier; ads plus astrologer consultations; or a subscription
   with no ads. AI astrologers are, by one company's account, already about half its revenue.
3. **The tables do not answer the question.** Two sites mark the same slot both good and bad on the same day, without
   saying which wins. That is the opening for an assistant.
4. **Evidence on who uses which feature is thin.** One survey supports date-setting for family events. We found no
   survey or usage data on traders, working adults or the diaspora. §4 marks what is reasoning.
5. **What to build** is in [`docs/happy-hours/01`](../../happy-hours/01-plan-conversational-happy-hours.md).

## 1. What is offered free, besides festivals

| Product | Free daily content seen | Evidence |
|---|---|---|
| **Drik Panchang**, web day page | five limbs with end times; Rahu Kalam, Yamaganda, Gulikai, Dur Muhurtam, Varjyam; Abhijit, Brahma, Vijaya, Nishita, Amrit Kalam; Anandadi and Tamil yoga; Disha Shool; Chandrabalam and Tarabalam lists; Panchaka Rahita and rising-sign windows | [V] |
| **Drik Panchang**, iOS app | also day and night Choghadiya, Hora and rising signs with a countdown; Panchaka, Ganda Moola, Bhadra flags; any city; both month systems | [V] from the listing; app not tested |
| **Drik Panchang**, vehicle purchase dates | a row per day for the year; the reader must still check the rising sign and Rahu Kaal | [1] |
| **Prokerala**, daily page | five limbs; kalams, Dur Muhurat, Varjyam, Abhijit, Amrit Kaal, Brahma Muhurat; Chandrashtama. Choghadiya, hora and panchak are separate pages | [V]; links [1] |
| **AstroSage**, daily page | limbs to the second; eight avoid windows, Abhijit as the only good one; Disha Shoola; Tara and Chandra Bala lists; a chart at sunrise | [V] |
| **mPanchang**, choghadiya page | 16 slots with Vaar Vela and Kaal Vela marked, and a recommended activity per slot | [V]; activity column [1] |
| **Hindu Calendar** (Alok Mandavgane), Android | offline panchang, choghadiya, hora, rising signs, kalams from local sunrise | [1] |
| **align27** | personal: green, amber and red days, named moments, planner, Moon-in-8th alert. Which parts are free is not stated | [V] |

Not established: Kalnirnay, the Tamil, Telugu, Gujarati and Marathi apps, and the marriage, housewarming, naming and
business finders.

## 2. How it is paid for

| Product | Model | Reach |
|---|---|---|
| Drik Panchang | iOS: ads, removed for $0.99 a month or $9.99 a year; no consultation or puja sale among its purchases [V] | US iOS 4.8 from about 5.9K ratings [V]; about 4.8M Android installs [C] |
| mPanchang | five display-ad slots defined on the page; "Talk to Astrologer / Ask Muhurat" links placed under the *good* slots; a $14.99 yearly report [V] | not found |
| AstroSage | consultations, gemstones, reports, AI astrologers [1] | about 83.5M Android installs, 4.33 [C] |
| Hindu Calendar | ads and in-app purchases [C] | about 18.1M Android installs, 4.25 [C] |
| align27 | no ads mentioned; $9.99 a month, $79.99 a year [V]; $9.99 for one question [1] | US iOS 4.7 from about 2.9K ratings [V] |

Android figures are AppGoblin's, crawled 2026-12-16, not the store's. A 2019 US review of the Drik app complains of a
banner, a locked full-screen ad and a video ad [1]: one review, not a pattern.

## 3. Why the static table falls short

- **It contradicts itself.** On 27 December 2026 in New Delhi, AstroSage lists 12:01–12:42 both as Abhijit (good) and
  as Kalavela (avoid) [V]. mPanchang marks 11:04–12:22 as its best choghadiya, good for all work, and as Vaar Vela,
  which its own FAQ says to avoid even then [V]. Both overlaps are traditional; what is missing is which rule wins.
- **It stops before the answer** [1]: the vehicle table leaves two more lookups to the reader.
- **It defaults to another city.** Drik opens on New Delhi and Prokerala on Ujjain [V].
- **It does not know the reader,** who must find their own star in a list.

## 4. Who uses it, and for what

| Group | Evidence found | What is reasoning |
|---|---|---|
| **Householders** | 87% of Hindus in India fix important dates, such as a wedding, by auspicious times (Pew, 2021) [V]. It asked about important dates, not daily checks or apps | purchases, travel, a puja at home |
| **Business people** | Indore, October 2024: traders estimated over Rs 120 crore of gold sold on Pushya Nakshatra; people also buy account books, and jewellers opened early [1]. One city, a trader's estimate | choghadiya and hora for opening, signing, paying |
| **Working adults** | AstroSage says 55% of the questions its 18–34 users ask its AI astrologer are about jobs and marriage [C]. Those are astrology questions, not timing questions | interviews, applications, joining, resigning, travel |

Nothing usable was found on the US or UK diaspora. The question catalogue in §6.4 is therefore a design list to test
with real users, not a record of what people ask.

## 5. AI astrology chat today

- **AstroSage** [C]: AI astrologers earned about Rs 91 crore in January–November 2026, about 51% of revenue, up from
  Rs 10.9 crore; over 14 crore questions to one of them. Company figures, relayed by Outlook India.
- **align27** added an assistant, Nila, in late 2026 [1]. The listing does not say what it reads.
- **Samvat**, a ChatGPT app, offers panchang, hora and choghadiya in chat, and says its timings are not complete
  rulings for a specific activity [1].
- **A general chatbot got it wrong** [1]: an astrologer reports that ChatGPT recommended a surgery date with the wrong
  Moon phase and missed a retrograde.

People will pay to ask. We found no product shown to combine an exact local day table, the person's own chart and
what the person has said. That is absence of evidence from a small sample, not proof that none exists.

**On calculation,** the sites agree on a sunrise-to-sunrise day, per-city values and eighths of the day [V]. For one
tithi on 27 December they end it at 17:12, 17:13 and 17:15:36; the cause is unknown. Two Drik Panchang pages disagree
about sunrise [1]: its FAQ prescribes the centre of the disc without refraction, while its settings page says the
default is the top edge, with older pages fixed to the centre. A comparison must record which page it used.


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
   answer is: the timing of a start, not a promise about the outcome. Sachin's direction (2026-12-26) is a
   conversation led by the model, equipped for the person; the windows are still decided in code, and template wording
   is the fallback.
6. **Remember and follow up.** The act and its time become an event in the person's ledger; the assistant asks later
   how it went. Confirmed answers are the only measure of whether the method helps (`AGENTS.md` rule 4).

What it costs: the window itself needs no model call and no engine call; the conversation around it does use a model. Whether a timing answer counts against the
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

The plan's §10 carries the ones needed to start.

1. **Does a timing answer count against the monthly questions?** The conversation uses a model, so each answer has a cost.
2. **Is there any generic, signed-out "today" view** (the calendar apps' entry point), or is everything behind a chart?
3. **Per-city day tables:** pulled on demand for any city, or a fixed list that grows.
4. **Regional schemes by the person's choice:** choghadiya or Gowri; amanta or purnimanta month names.
5. **Event muhurtas** (housewarming, naming, a new office): in scope, later, or never. The rule tables need a
   verse-level pass first.

## Sources

Read 2026-12-26 unless dated.

- Drik Panchang: https://www.drikpanchang.com/panchang/day-panchang.html , https://www.drikpanchang.com/shubh-dates/vehicle-buying-auspicious-dates-with-muhurat.html , https://www.drikpanchang.com/faq/faq-ans2.html , https://www.drikpanchang.com/settings/drikpanchang-settings.html ; iOS https://apps.apple.com/us/app/id1321271821
- Prokerala: https://www.prokerala.com/astrology/panchang/
- AstroSage: https://panchang.astrosage.com/panchang/aajkapanchang
- mPanchang: https://www.mpanchang.com/muhurat/choghadiya/
- align27: https://apps.apple.com/us/app/id1364184571
- AppGoblin (Android estimates, crawl 2026-12-16): https://appgoblin.info/apps/com.ojassoft.astrosage , https://appgoblin.info/apps/com.alokmandavgane.hinducalendar , https://appgoblin.info/apps/com.drikp.core
- Outlook India, 2026-11-27 (company figures): https://www.outlookindia.com/national/astrosage-ai-rahasya-veda-ai-astrologer-1-million-followers-rs-60-crore-revenue-astrology-app-india
- Pew Research Center, 2021-06-29: https://www.pewresearch.org/religion/2021/06/29/religious-practices-2/
- Free Press Journal, 2024-10-25: https://www.freepressjournal.in/indore/pushya-nakshatra-people-go-on-shopping-spree-buy-over-120-crore-gold
- Samvat listing: https://chatgpt.com/plugins/plugin_asdk_app_6ac21d92e2588191a60eac5aa324ec96
- The Daily Bliss, 2025-06-08: https://thedailybliss.substack.com/p/chatgpt-is-not-a-jyotishi-whaaaaat
