# 02 — The panchang as computed: the intricacies, what the engine already holds, and what can be ported through the server adapter

Status: **research, 2026-12-26. Not a build plan; no code changed.** Companion to
[`01-free-calendar-apps-offering-users-and-questions.md`](01-free-calendar-apps-offering-users-and-questions.md)
(what the free calendar apps offer, who uses it, and the questions an assistant would answer).

What was read, and how:

| Layer | Ref | How |
|---|---|---|
| PyJHora engine (`AIAstra_Radha/src/jhora/panchanga/`, `const.py`) | tag `v1.4.5` = `origin/main` `adebf1e` (2026-12-12), the released Lambda | code read from a `git archive` of the tag; **nothing was run** |
| PyJHora server adapter (`daily_export.py`, `prashna_export.py`, `export.py`, `api.py`, `docs/daily-types.md`) | same tag | code read |
| AdAstra API (`AIAstra_Server`) | `origin/develop` `2004fc8` (2026-12-26) | code read |
| Earlier research in this repo | `docs/reading-engine/47`, `49`; `docs/techniques/lucky/*`; `docs/deep-research/tajika-prashna-muhurta/*` | read; this file adds to them and corrects what has gone stale |
| One published day | Drik Panchang's day page and choghadiya page for New York, Tuesday 22 December 2026 (read 2026-12-26) | the engine's formulas worked by hand from that page's sunrise (07:17) and sunset (16:32) and compared with the page (§3) |

Line numbers are those of the tag. Every engine statement below is **code** evidence in the sense of
[`../README.md`](../README.md) (read, not executed) unless it says otherwise. "By formula" means the engine's code
applied by hand to the published sunrise and sunset, which is still not a run. The engine's working checkout on this
machine sits on a 27 November branch and under-reports; do not read it for this purpose.

## 0. Answer first

1. **The released engine already serves about twenty kinds of daily window** through one type, `muhurta`
   (calc_version 4): sunrise and sunset, Abhijit, Rahu kalam, Yamaganda, Gulika, Dur muhurta, Brahma muhurta, Godhuli,
   Vijaya (day and night), Nishita, the star-based Amrit Kalam and Varjyam, the 30 muhurtas, the 24 horas, every yoga
   and karana span of the day, **choghadiya (16)**, **panchaka rahita windows**, the noon panchang with the tithi and
   star class, planet motion (retrograde, stationary, combust) and, with a birth, tara bala, chandra bala and a day
   grade. Doc 47 §3.3 lists choghadiya and panchaka as "not served"; that is stale.
2. **The engine's `docs/daily-types.md` is behind its own code.** It does not mention `yogas`, `karanas`,
   `choghadiya`, `panchaka`, `planet_motion` or the `group` tags, and `docs/API.md` does not mention `muhurta` at all.
3. **The choghadiya served is the North Indian scheme**, despite the function's name `gauri_choghadiya`. Its two
   tables equal the weekday-lord rule in `tajika-prashna-muhurta/choghadiya.md` §4 for all seven days and nights,
   and its Tuesday rows equal Drik Panchang's page for a Tuesday (§3.2). The Tamil Gowri panchangam is not in the
   engine.
4. **Five served blocks are never read by the AdAstra API:** `choghadiya`, `panchaka`, `godhuli`, `vijaya_day` /
   `vijaya_night`, `nishita`. No file under `src/` names them.
5. **About twenty-five more functions exist in the PyJHora engine and are not served** (§4, group C): moonrise and
   moonset, the lunar month with adhika and nija, the samvatsara and era years, ritu, the Tamil solar date, disha
   shool, the Dhanishtha panchaka window, chandrashtama, the generic tara bala list, the udaya lagna table, Anandadi
   and Tamil yogas (including Amrita Siddhi and Sarvartha Siddhi), dwi/tri pushkara, aadal and vidaal yoga, the three
   vaasas, sandhya periods, date finders for a tithi, star or yoga, pancha pakshi, and a Surya Siddhanta tithi and
   star. Each can be ported by an adapter change alone; none needs an engine edit.
6. **Some things the apps show are in no layer** (group D): tithi spans and the limbs at sunrise, Bhadra with its
   residence, gandanta, vaar vela and kaal vela, the Gowri panchangam, and any event muhurta finder (marriage, griha
   pravesh, vehicle, property, naming, shop opening).
7. **The largest accuracy limit is not in the engine. It is the place.** The AdAstra API keeps one day table per
   time zone (five reference cities) and a person can only pick one of the five. Every window is cut from the local
   sunrise and sunset, so a person in Kolkata reading the India table (Pune) sees every band about 50 to 65 minutes
   late in December, and a person in Miami reading New York's table sees a day that is 76 minutes too short (§2.2).
   The calendar apps compute per city.
8. **The chat cannot read any of this.** `muhurta` and `daily_grade` are catalogued as moving types with no fetcher
   (`src/reading/chartData/catalog.ts:262-264`, `store.ts:323-325`), and the Lucky times rows are selected only for
   the `lucky` board. A question typed into chat ("is 3 pm today all right to sign?") has no path to the day table.
9. **Against one published day the engine's formulas agree on the bands people act on and differ on four windows**
   (§3.3). Agree: Abhijit, Rahu kalam, Yamaganda, Gulika, Brahma muhurta, Nishita, the first Dur muhurta, disha shool,
   the choghadiya order, and the adapter's tara bala and chandra bala rules. Differ: the panchaka rahita class of
   every window (the engine adds 1 to the tithi), Tuesday's night Dur muhurta (22 minutes short), Vijaya (the engine's
   is the Abhijit span) and Godhuli. The four are served today; none is read by the AdAstra API.
10. **Findings are filed in `docs/TODOS.md`** (§6): the four above, the stale engine docs, the one-table-per-zone
    limit, day tables not re-pulled on an engine version change, and `pushkara_yoga`.
11. **Recommendation (research, for the plan that follows):** read what is already served before porting anything
    new; pull day tables per city; then port in four packs (§5), the first of which is plain exposure of existing
    functions plus adapter-side spans.

## 1. What a panchang is, as a computation

Five quantities ("limbs") describe a moment, all from the Sun's and Moon's sidereal longitudes
(`tajika-prashna-muhurta/panchang-five-limbs.md` §4):

| Limb | Formula | Count | Depends on the ayanamsa |
|---|---|---|---|
| Tithi | (Moon − Sun) / 12° | 30 | No: a difference of two longitudes |
| Karana | (Moon − Sun) / 6° | 60 slots, 11 names | No |
| Nakshatra | Moon / 13°20′ | 27 | Yes |
| Yoga | (Sun + Moon) / 13°20′ | 27 | Yes, twice over |
| Vara | weekday, counted sunrise to sunrise | 7 | No |

Everything else a calendar app prints is one of three things:

- **a division of the day or night** measured from the local sunrise and sunset (choghadiya, hora, the kalams, the 30
  muhurtas, Abhijit, Brahma muhurta, Dur muhurta, Godhuli, Nishita);
- **a fraction of the running star's length** (Amrit Kalam, Varjyam);
- **a lookup on the limbs** (tithi and star classes, Bhadra, panchaka, Anandadi and the weekday-and-star yogas, disha
  shool, tara bala and chandra bala against a birth).

So the whole product stands on four inputs: the place, the time zone on that date, sunrise and sunset, and the two
longitudes with their crossing times. Each has a trap.

## 2. The intricacies

### 2.1 The day is sunrise to sunrise, and "sunrise" has more than one definition

- **The panchang day** runs from one sunrise to the next. A time at 02:00 on Wednesday's calendar date still belongs
  to Tuesday's panchang day: Tuesday's weekday lord, Tuesday's night choghadiya and horas. The engine has both
  weekdays: `drik.vaara` (`drik.py:963`, the civil date) and `drik.vedic_vaara` (`:975`, sunrise to sunrise). The
  adapter casts each `muhurta` row at local noon of a civil date, so a row's night windows run past midnight with
  hours over 24 (`day_offset: 1`). **A reader that wants "what is running at 02:00 on the 15th" must look in the row
  of the 14th.** The Lucky times "now" card reads only the row of the civil date
  (`src/reading/luckyTimes/service.ts:409`), which is safe for the bands it uses (the kalams are daytime bands;
  Varjyam and Amrit Kalam are listed on both dates). A reader of horas, choghadiya or the night muhurtas must look in
  the previous date's row for any time before sunrise.
- **Sunrise.** Three conventions are in use among almanacs and programs: the Sun's upper limb on the horizon with
  refraction (the astronomical one, what a weather app prints), the centre of the disc with refraction, and the centre
  of the disc without refraction (the traditional reckoning). They differ by about two to five minutes at Indian
  latitudes and more at high latitudes.
  - PyJHora engine, `drik.py:56-79` (engine edit E8, v1.1.0): the default is `tip_refraction`, the upper limb with a
    horizon refraction of 32.5′ and the Sun's semi-diameter for that day; `JHORA_SUNRISE_CONVENTION=hindu_centre`
    restores the old rule. Ruled by Sachin on 2026-11-27 (golden files).
  - Before E8 the engine's sunrise was 3 to 4 minutes later and sunset 4 to 6 minutes earlier than Drik Panchang's
    page at all five places (doc 47 §9a). **The comparison has not been repeated since E8.**
  - `moonrise` and `moonset` (`:459`, `:477`) still use the old flags (centre of the disc), so a ported moonrise would
    be on a different convention from the served sunrise.
- **Every window inherits the sunrise error.** A four-minute sunrise difference moves Rahu kalam by up to four
  minutes and Brahma muhurta by the same.
- **No sunrise.** Above the polar circles in midsummer or midwinter the functions return a wrong time, not an error
  (filed earlier: "Polar day / night returns garbage", PyJHora engine). Tromsø and Fairbanks are real diaspora places.

### 2.2 The place: latitude, longitude and the zone on that date

The length of the day sets the length of every part. Approximate values (NOAA solar approximation, upper limb,
standard time; computed for this note, not engine output):

| 21 Dec 2026 | Sunrise | Sunset | Day | One eighth (choghadiya, kalam) | Hora | Muhurta | Monday Rahu kalam |
|---|---|---|---|---|---|---|---|
| New York | 07:17 | 16:32 | 9 h 15 | 69 min | 46 min | 37 min | 08:26–09:35 |
| Miami | 07:03 | 17:35 | 10 h 31 | 79 min | 53 min | 42 min | 08:22–09:41 |
| Detroit | 07:58 | 17:03 | 9 h 04 | 68 min | 45 min | 36 min | 09:06–10:14 |
| Chicago | 07:15 | 16:22 | 9 h 07 | 68 min | 46 min | 37 min | 08:23–09:32 |
| Houston | 07:13 | 17:26 | 10 h 13 | 77 min | 51 min | 41 min | 08:29–09:46 |
| San Jose | 07:18 | 16:53 | 9 h 35 | 72 min | 48 min | 38 min | 08:30–09:42 |
| Seattle | 07:55 | 16:20 | 8 h 25 | 63 min | 42 min | 34 min | 08:58–10:01 |
| Pune | 07:02 | 18:03 | 11 h 00 | 83 min | 55 min | 44 min | 08:25–09:47 |
| Delhi | 07:10 | 17:29 | 10 h 19 | 77 min | 52 min | 41 min | 08:27–09:44 |
| Kolkata | 06:12 | 16:57 | 10 h 44 | 81 min | 54 min | 43 min | 07:33–08:53 |
| Chennai | 06:26 | 17:48 | 11 h 21 | 85 min | 57 min | 45 min | 07:52–09:17 |

On 21 June the same parts are 97 to 120 minutes by day (New York 113, Seattle 120, Chennai 97) and correspondingly
short by night.

What follows:

- **A "90-minute Rahu kalam from 07:30" is only true at the equator on an equinox.** Fixed clock tables printed on wall
  calendars assume a 06:00 sunrise and a 12-hour day; `kalam-bands-rahu-yamaganda-gulika.md` §6 already records this as
  the popular shortcut that is wrong away from the equator.
- **One table per time zone is not enough.** The AdAstra API stores day tables for five reference cities
  (`src/config/env.ts` `LUCKY_REFERENCE_PLACES`, default New York, Chicago, Denver, San Jose, Pune) and
  `setPlace` accepts only one of those keys (`src/reading/luckyTimes/service.ts:91-100`). From the table: Kolkata's
  Monday Rahu kalam is 07:33–08:53 and Pune's 08:25–09:47, an overlap of 28 minutes out of 80; Detroit's sunrise is 41
  minutes after New York's; Miami's day is 76 minutes longer. The star, tithi, yoga and karana change times do not
  depend on the place (only on the zone), so those remain right; everything cut from sunrise does not.
- **The zone on that date.** The adapter takes an IANA name (`params.tz_name`) and reads the offset at local noon of
  each date (`daily_export.py:173-183`), so a range crosses a daylight-saving change correctly. On the night of a
  change, windows after the change read an hour off the wall clock (documented in `docs/daily-types.md`). A fixed
  `tz` number alone is wrong for half the year outside India.
- **Resolving a place.** `export._resolve_place` (`export.py:611`) knows a short list of Indian cities and otherwise
  asks Nominatim; the bundled `data/world_cities_with_tz.csv` (with IANA zones) is not used by the API. Filed
  2026-11-05 and still open. The server passes latitude, longitude and `tz_name` itself, so this bites only a caller
  that sends a place name.

### 2.3 The ephemeris, the ayanamsa and the two families of almanac

- **Drik** ("observed") almanacs compute true positions from a modern ephemeris. The engine does: Swiss Ephemeris,
  ayanamsa `LAHIRI` by default (`const.py:192`), restored after each export (`daily_export._keep_ayanamsa`).
- **Vakya** and **Surya Siddhanta** almanacs (many temple and family panchangams, especially Tamil and Malayalam)
  use the old mean-motion formulas. Their tithi and star end times can differ from a Drik almanac's by anything from
  minutes to several hours, which moves a fast or a festival to the neighbouring day. This is the usual reason a
  person says "my family's panchangam says something else". The engine carries a Surya Siddhanta model
  (`panchanga/surya_sidhantha.py`, `tithi` at `:419`, `nakshatra` at `:434`); it is not served and has not been
  checked.
- **Tithi and karana do not move with the ayanamsa; star and yoga do.** Lahiri and other ayanamsas differ by minutes
  of arc (a few minutes of time for the Moon), which is enough to change the star at a boundary.
- **Known open point in the engine's positions:** the rise flags are added to the position flags, giving true
  geometric rather than apparent longitudes, up to 28″ off (`docs/TODOS.md`, "position flags", awaiting a ruling).
  For the Moon that is under a minute of time.

### 2.4 End times: where minutes are lost

A limb's end is the instant a longitude function crosses a boundary. Two ways to find it, and the layers differ:

| What | PyJHora engine | PyJHora server adapter | Effect |
|---|---|---|---|
| Tithi end | `drik.tithi` (`:581`) with `use_planet_speed_for_panchangam_end_timings = True`: from the Moon's and Sun's speeds **at the cast instant**, `end = now + degrees_left / (moon speed − sun speed)` (`:545-580`). A straight line | passed through unchanged by `panchanga_at` | Minutes off when the end is many hours from noon. `docs/TODOS.md` DAY-1 records up to 17 min |
| Tithi start | found by root search on the elongation (E14, `_segment_start_hours`, `:680`) | passed through | right |
| Karana start and end | root search at the 6° crossings (E15, `:936-962`) | `_karana_spans` (`daily_export.py:551`): bisection, every karana touching the date | right. **Every even-numbered karana ends where its tithi ends**, so the exact tithi ends are already in the payload |
| Star | `drik.nakshatra` (`:779`): end by speed, start patched by E14 | `_star_span` (`:270`): bisection of the Moon's longitude; the row's `nakshatra.start_hours` / `end_hours` are overwritten with it | right |
| Yoga | `drik.yogam` | `_yoga_spans` (`:521`): bisection of Sun + Moon | right |

The Phase 0 check in doc 47 §9a found the tithi, star and yoga ends within a minute of Drik Panchang on one day at
five places; one day is not a bound.

### 2.5 Which limb is "the day's"

- **The almanac convention** names the day by the limb running at sunrise. A tithi that begins after one sunrise and
  ends before the next names no day (a **kshaya** tithi); a tithi that spans two sunrises names both (**vriddhi**).
  This is why a tithi appears to be skipped or repeated on a wall calendar, and why a fast can fall on different days
  in two cities.
- **A muhurta judgement** uses the limb running at the moment of the act.
- **The adapter serves the limb at local noon** (`panchanga_at_noon`) plus all yoga and karana spans of the civil
  date. It does not serve the limbs at sunrise, the tithi spans, or the star spans as a list (the noon star's true
  span is on the row; a second star in the day appears only inside the `varjyam` and `amrita_gadiya` rows). Filed
  2026-11-05 ("`panchanga_at` returns noon values only") and still open.
- **Midnight to midnight against sunrise to sunrise.** The row covers a civil date. Drik Panchang's day page covers a
  panchang day. The Phase 0 check found Varjyam differing at three US places for exactly this reason.

### 2.6 Day and night are divided separately

The night runs from today's sunset to **tomorrow's** sunrise. Day parts and night parts therefore have different
lengths except at the equinox.

| Window | Rule | PyJHora engine (`drik.py`) |
|---|---|---|
| Choghadiya | day ÷ 8 and night ÷ 8; the first part by the weekday lord | `gauri_choghadiya` `:1218`; tables `const.py:1073`, `:1081` |
| Hora | day ÷ 12 and night ÷ 12 (unequal hours); the first hora by the weekday lord, then Sun, Venus, Mercury, Moon, Saturn, Jupiter, Mars | `shubha_hora` `:1247`; tables `const.py:1095`, `:1099` |
| Rahu kalam, Yamaganda, Gulika | one eighth of the day each, the slot by weekday | `trikalam` `:1275` |
| 30 muhurtas | day ÷ 15 and night ÷ 15, each named and marked good or bad | `muhurthas` `:3078`; names `const.py:1183` |
| Abhijit | the 8th day muhurta, centred on local noon | `abhijit_muhurta` `:1350` |
| Dur muhurta | one or two day muhurtas by weekday (Tuesday's second is at night) | `durmuhurtam` `:1308` |
| Brahma muhurta | the 14th night muhurta: two to one night muhurtas before sunrise | `brahma_muhurtha` `:3006` |
| Godhuli | a quarter day-muhurta before sunset to a quarter night-muhurta after | `godhuli_muhurtha` `:3012` |
| Vijaya | one ghati either side of noon; and of midnight | `vijaya_muhurtha` `:3032` |
| Nishita | one night ghati either side of midnight | `nishita_muhurtha` `:3057` |

Checked in the code for this note:

- **Rahu kalam, Yamaganda, Gulika slots** (`:1292-1294`) are the standard ones: Rahu kalam is the 8th, 2nd, 7th, 5th,
  6th, 4th, 3rd eighth from Sunday to Saturday; Yamaganda the 5th, 4th, 3rd, 2nd, 1st, 7th, 6th; Gulika the 7th down
  to the 1st. They agree with `kalam-bands-rahu-yamaganda-gulika.md` §4.
- **Hora** uses unequal hours (a twelfth of the day, a twelfth of the night). Some apps and Western planetary-hour
  tables do the same; a few apps use equal 60-minute hours from sunrise. The engine's is the Drik-style one.
- **Tuesday's night Dur muhurta** starts at sunset + night length × 4.8 / 12 but is given the length of a **day**
  muhurta (`:1343-1344`: `end = start + day_dur * 0.8 / 12`). In New York on Tuesday 22 December 2026 the formula gives
  22:26–23:03; Drik Panchang prints 22:26–23:25, the whole seventh night muhurta (§3.3). Filed.
- **Vijaya (day)** in the engine is noon ± one day ghati, which is exactly the Abhijit span (the 8th muhurta is
  7/15 to 8/15 of the day). Drik Panchang's Vijaya is the 11th day muhurta (13:27–14:04 that day). Filed.
- **Godhuli** in the engine is a quarter day-muhurta before sunset to a quarter night-muhurta after (16:23–16:47 by
  formula that day); Drik Panchang prints 16:29–16:59. Filed with Vijaya.
- **Brahma muhurta** is measured with tonight's night length, not last night's; the two differ by a minute or two.

### 2.7 Windows that are a fraction of the star

Amrit Kalam (the engine's `amrita_gadiya`) and Varjyam (tyajyam, visha ghati) start at a tabulated fraction of the
running star's length and last 1.6 / 24 of it, about 96 minutes for a 24-hour star (`const.py:1108`; the engine cites
Karanam Ramakumar's *Panchangam Calculations*). Moola has two Varjyam values.

- The PyJHora engine's own `drik.varjyam` and `drik.amrita_gadiya` (`:2926`, `:2934`) read a star start that is wrong
  when the star began on the previous date. The adapter recomputes both from the star's true span
  (`_star_windows`, `daily_export.py:496`) and lists every window touching the date.
- **A naming trap.** `drik.amrit_kaalam` (`:1245`) is not this window. It returns the **Amrit choghadiya** parts of
  the day. Doc 47 §3.3 lists "amrit kaal" from `drik.amrit_kaalam` as an addition; the star-based Amrit Kalam that
  Drik Panchang prints is `amrita_gadiya`, which is already served.

### 2.8 Month and year names

- **Amanta** months end at the new Moon (Gujarat, Maharashtra, the South); **purnimanta** months end at the full Moon
  (the Hindi belt). The waning fortnight therefore carries a different month name in the two systems; the tithi and
  the day are the same.
- An **adhika** (extra) month occurs when two new Moons fall in one solar month; the **nija** month follows it.
- PyJHora engine: `lunar_month` (`:988`) returns the amanta month with adhika and nija flags;
  `lunar_month_date(use_purnimanta_system)` (`:1033`) adds the purnimanta option, with the note "Purnimanta System
  Calculations have not been validated yet"; `samvatsara` (`:1191`) is computed on the solar year with an open note
  in its docstring ("Chithirai always shows previous year"); `lunar_year_index` (`:1061`), `elapsed_year` (`:1074`,
  Kali, Vikrama, Shaka), `ritu` (`:1211`), the Tamil solar month and date (`:2172`). Engine edit E13 (v1.2.0) fixed
  the lunar month names. None of these is served.

### 2.9 Regional schemes with the same name

| Name | Two different things | In the engine |
|---|---|---|
| Choghadiya | North Indian (7 names, weekday-lord order) and the Tamil Gowri panchangam (8 names, its own table) | North Indian only |
| Panchaka | Dhanishtha panchaka (the Moon from the middle of Dhanishtha to the end of Revati, about 4½ days a month) and the Kerala/Tamil panchaka rahita (tithi + star + weekday + lagna, mod 9, per rising sign) | both: `next_panchaka_days` `:3130` (not served) and `panchaka_rahitha` `:3115` (served as `panchaka`) |
| Amrit kaal | the star-based Amrit Kalam and the Amrit choghadiya | both (§2.7) |
| Chandrabalam | the Moon's house from the birth Moon (personal) and the list of rising signs with a strong Moon | personal rule in the adapter; `drik.chandrabalam` `:3104` is the rising-sign list |
| Yoga | the 27 nitya yogas, the weekday-and-star Anandadi yogas, and the Tamil siddha / amrita / marana yogas | all three: `yogam`, `anandhaadhi_yoga` `:2952`, `tamil_yogam` `:2986` |

### 2.10 The personal layer

Three facts make a generic day personal, and they are the only ones the free apps ask a birth star for: tara bala (the
day's star counted from the birth star), chandra bala (the Moon's sign from the birth Moon's sign; the 8th is
chandrashtama) and, for a chart-based product, the Moon's house from the lagna. The adapter states its rules in
`docs/daily-types.md` and serves them (`tara`, `chandra_bala`, `grade`; `daily_grade` adds each planet's natal house).
`drik.thaaraabalam` (`:3063`) is the generic form the apps print: the list of birth stars for which today is good.
The adapter's two rules reproduce Drik Panchang's generic lists for the reference day exactly: the fifteen birth stars
with good tara bala under Rohini, and the six Moon signs with good chandra bala under a Taurus Moon (§3.3).

## 3. What was verified, and against what

### 3.1 How the check was made

Two checks, neither of them an engine run:

- **Tables against the stated rule.** The engine's choghadiya, kalam, hora and disha shool tables were read and
  compared with the rules in `tajika-prashna-muhurta/choghadiya.md` §4 and `kalam-bands-rahu-yamaganda-gulika.md` §4.
- **Formulas against one published day.** Drik Panchang's day page and choghadiya page for New York on Tuesday 22
  December 2026 were read on 2026-12-26. The engine's formulas were worked by hand from that page's sunrise (07:17),
  sunset (16:32), day length (9 h 15 m 16 s) and night length (14 h 45 m 10 s), so any difference shown is in the
  rule, not in the sunrise. One day at one place is a counterexample where it differs and only an indication where
  it agrees.

### 3.2 `gauri_choghadiya` is the North Indian choghadiya

`const.py:1070-1087`, codes 0 Udveg, 1 Char, 2 Labh, 3 Amrit, 4 Kaal, 5 Shubh, 6 Rog:

| Weekday | Day (8 parts) | Night (8 parts) |
|---|---|---|
| Sunday | Udveg, Char, Labh, Amrit, Kaal, Shubh, Rog, Udveg | Shubh, Amrit, Char, Rog, Kaal, Labh, Udveg, Shubh |
| Monday | Amrit, Kaal, Shubh, Rog, Udveg, Char, Labh, Amrit | Char, Rog, Kaal, Labh, Udveg, Shubh, Amrit, Char |
| Tuesday | Rog, Udveg, Char, Labh, Amrit, Kaal, Shubh, Rog | Kaal, Labh, Udveg, Shubh, Amrit, Char, Rog, Kaal |
| Wednesday | Labh, Amrit, Kaal, Shubh, Rog, Udveg, Char, Labh | Udveg, Shubh, Amrit, Char, Rog, Kaal, Labh, Udveg |
| Thursday | Shubh, Rog, Udveg, Char, Labh, Amrit, Kaal, Shubh | Amrit, Char, Rog, Kaal, Labh, Udveg, Shubh, Amrit |
| Friday | Char, Labh, Amrit, Kaal, Shubh, Rog, Udveg, Char | Rog, Kaal, Labh, Udveg, Shubh, Amrit, Char, Rog |
| Saturday | Kaal, Shubh, Rog, Udveg, Char, Labh, Amrit, Kaal | Labh, Udveg, Shubh, Amrit, Char, Rog, Kaal, Labh |

The day rows start with the weekday lord's part and step Sun → Venus → Mercury → Moon → Saturn → Jupiter → Mars; the
night rows start with the lord fifth from the weekday lord and step Jupiter → Moon → Venus → Mars → Saturn → Mercury →
Sun. That is the rule in `choghadiya.md` §4. The seven names are the North Indian ones; the Tamil Gowri names
(Amirdha, Uthi, Labam, Sugam, Dhanam, Visham, Soram, Rogam) appear nowhere in the engine.

Drik Panchang's choghadiya page for the reference Tuesday prints, by day, Rog, Udveg, Char, Labh, Amrit, Kaal, Shubh,
Rog in parts of 69 minutes from 07:17, and by night Kaal, Labh, Udveg, Shubh, Amrit, Char, Rog, Kaal in parts of 111
minutes from 16:32: the engine's Tuesday rows, and an eighth of the day and of the night. The page also marks Vaar
Vela (on the second day part), Kaal Vela (the sixth) and Kaal Ratri (the second night part), which no layer here
produces, and labels Char "neutral" where the adapter marks it good. This settles the open TODO "Verify
`gauri_choghadiya`'s scheme".

The adapter marks Char, Labh, Amrit and Shubh as `good` (`daily_export.py:600-604`) and returns the start and end as
the engine's strings (a time past midnight reads like `01:30:00 (+1)`), not as the `CLOCK` object the muhurtas use.

### 3.3 The reference day: New York, Tuesday 22 December 2026

| Window | Drik Panchang's page | The engine's formula on the same sunrise and sunset | Result |
|---|---|---|---|
| Abhijit | 11:36–12:13 | sunrise + 7/15 to 8/15 of the day = 11:36–12:13 | agree |
| Rahu kalam | 14:13–15:23 | 7th eighth = 14:13–15:23 | agree |
| Yamaganda | 09:36–10:45 | 3rd eighth = 09:36–10:45 | agree |
| Gulika | 11:55–13:04 | 5th eighth = 11:55–13:04 | agree |
| Dur muhurta, first | 09:08–09:45 | sunrise + day × 2.4 / 12, one day muhurta = 09:08–09:45 | agree |
| Dur muhurta, second (night) | 22:26–23:25 | sunset + night × 4.8 / 12 = 22:26, then a **day** muhurta = 23:03 | **differs: ends 22 min early** |
| Brahma muhurta | 05:19–06:18 | two to one night muhurtas before sunrise = 05:19–06:18 | agree |
| Nishita | 23:25–00:24 | mid-night ± one night ghati = 23:25–00:24 | agree |
| Vijaya | 13:27–14:04 (11th day muhurta) | noon ± one day ghati = 11:36–12:13 | **differs: the engine's is the Abhijit span** |
| Godhuli | 16:29–16:59 | sunset − ¼ day muhurta to + ¼ night muhurta = 16:23–16:47 | **differs** |
| Disha shool | North | Tuesday → North | agree |
| Choghadiya | §3.2 | §3.2 | agree |
| Tara bala, generic | good until 21:26 for 15 birth stars (Ashwini, Krittika, Mrigashira, Ardra, Pushya, Magha, Uttara Phalguni, Chitra, Swati, Anuradha, Mula, Uttara Ashadha, Dhanishtha, Shatabhisha, Uttara Bhadrapada) | the adapter's count and good set (Sampat, Kshema, Sadhana, Mitra, Parama Mitra) under Rohini give the same 15 | agree |
| Chandra bala, generic | good for Taurus, Cancer, Leo, Scorpio, Sagittarius, Pisces; eighth Moon for Libra | the adapter's good houses 1, 3, 6, 7, 10, 11 from a Taurus Moon give the same six; the 8th is Libra | agree |
| Panchaka rahita | fifteen rows, below | below | **differs in every window** |

**Panchaka rahita.** The page lists, sunrise to sunrise, one row per rising sign, split again where the star or the
tithi changes:

| Rising sign | Span | Page | tithi + star + weekday + sign, mod 9 |
|---|---|---|---|
| Sagittarius (9) | 07:17–08:55 | Good | 14 + 4 + 3 + 9 = 30 → 3 |
| Capricorn (10) | 08:55–10:26 | Raja | 31 → 4 |
| Aquarius (11) | 10:26–11:39 | Good | 32 → 5 |
| Pisces (12) | 11:39–12:49 | Chora | 33 → 6 |
| Aries (1) | 12:49–14:11 | Raja | 22 → 4 |
| Taurus (2) | 14:11–15:59 | Good | 23 → 5 |
| Gemini (3) | 15:59–18:17 | Chora | 24 → 6 |
| Cancer (4) | 18:17–20:49 | Good | 25 → 7 |
| Leo (5) | 20:49–21:26 | Roga | 26 → 8 |
| Leo (5), star now Mrigashira (5) | 21:26–23:21 | Good | 14 + 5 + 3 + 5 = 27 → 0 |
| Virgo (6) | 23:21–00:17 | Mrityu | 28 → 1 |
| Virgo (6), tithi now Purnima (15) | 00:17–01:52 | Agni | 15 + 5 + 3 + 6 = 29 → 2 |
| Libra (7) | 01:52–04:25 | Good | 30 → 3 |
| Scorpio (8) | 04:25–06:51 | Raja | 31 → 4 |
| Sagittarius (9) | 06:51–07:17 | Good | 32 → 5 |

Tithi 14 (Shukla Chaturdashi), star 4 (Rohini), weekday 3 (Tuesday, with Sunday as 1) and the sign number, with
remainders 1 Mrityu, 2 Agni, 4 Raja, 6 Chora, 8 Roga, reproduce every row of the page. Against that, the engine's
`panchaka_rahitha` (`:3115-3129`):

- **adds 1 to the tithi** (`tithi(jd, place)[0] + 1` on a number that is already 1 to 30). At noon that day it sums
  15 + 4 + 3 + sign, so every window lands one remainder on: Sagittarius comes out Raja where the page says Good,
  Capricorn comes out as a clean 5 where the page says Raja.
- **reads the tithi, the star and the weekday once, at the cast instant**, so the two re-scored rows after 21:26 and
  00:17 cannot appear.
- **starts its twelve windows at the sign rising at the cast instant** (`udhaya_lagna_muhurtha`, `:3087-3103`), so
  a date's row runs from about noon to the next noon, not sunrise to sunrise.

The fix belongs in the adapter (score each window itself with the limbs at that window's time); it needs no engine
edit. An engine run for this date should confirm the three points before anything is changed.

## 4. Inventory: what each layer holds

Columns: where it lives in the PyJHora engine; whether the PyJHora server adapter serves it (the `muhurta` day field);
whether the AdAstra API reads it; what is known to be open; how it would be ported.

### Group A. Served, and read by the AdAstra API

| What | PyJHora engine | Adapter field | API reader | Open |
|---|---|---|---|---|
| Sunrise, sunset | `sunrise` `:369`, `sunset` `:438`, convention `:56-79` | `sunrise`, `sunset` | `luckyTimes/service.ts`, `windows.ts`, `scenarios.ts` | polar places; not re-checked against an almanac since E8 |
| Abhijit | `abhijit_muhurta` `:1350` | `abhijit` | `windows.ts`, `service.ts` | the Wednesday exception is not flagged (`abhijit-and-day-muhurtas.md` §8) |
| Rahu kalam, Yamaganda, Gulika | `trikalam` `:1275` | `rahu_kalam`, `yamagandam`, `gulikai` | `windows.ts` | none |
| Dur muhurta | `durmuhurtam` `:1308` | `durmuhurtam[]` | `windows.ts` | Tuesday night length (§2.6) |
| Brahma muhurta | `brahma_muhurtha` `:3006` | `brahma_muhurta` | `windows.ts`, `service.ts` | none |
| Amrit Kalam (star-based), Varjyam | tables `const.py:1108` | `amrita_gadiya[]`, `varjyam[]` (adapter's own spans) | `windows.ts` | day boundary against a sunrise day (§2.5) |
| 30 muhurtas | `muhurthas` `:3078` | `muhurtas[]` | `windows.ts` | none |
| 24 horas | `shubha_hora` `:1247` | `horas[]` | `windows.ts` | none |
| Yoga and karana spans | adapter bisection | `yogas[]`, `karanas[]` | `windows.ts`, `scenarios.ts` | none |
| Noon panchang with `tithi.group`, `nakshatra.group`, paksha, pada, lords | `prashna_export.panchanga_at` `:140` | `panchanga_at_noon` | `windows.ts` | noon only; tithi end by speed (§2.4) |
| Planet motion at noon (retrograde, stationary, combust) | `motion_export` | `planet_motion` | `windows.ts`, `scenarios.ts` | none |
| Tara bala, chandra bala, grade (with a birth) | adapter rule, `daily_export.py:198-217` | `tara`, `chandra_bala`, `grade` | `service.ts` (overlay), `windows.ts` | none |

### Group B. Served, never read by the AdAstra API

| What | PyJHora engine | Adapter field | Open |
|---|---|---|---|
| Choghadiya, 8 by day and 8 by night | `gauri_choghadiya` `:1218` | `choghadiya[{type, name, good, start, end}]` | `scenarios.ts:5` says the clauses "wait for the next pass"; strings, not `CLOCK` |
| Panchaka rahita, one row per rising sign | `panchaka_rahitha` `:3115` | `panchaka[{code, name, good, start, end}]` | the name suggests the Dhanishtha panchaka (filed P1, open); the class differs from the published table in every window of the reference day (§3.3) |
| Godhuli | `godhuli_muhurtha` `:3012` | `godhuli` | differs from the published window (§3.3) |
| Vijaya, day and night | `vijaya_muhurtha` `:3032` | `vijaya_day`, `vijaya_night` | the day window is the Abhijit span, not the 11th muhurta (§3.3) |
| Nishita | `nishita_muhurtha` `:3057` | `nishita` | none; agrees with the published window |

Because none of the five is read by the AdAstra API, no person has been shown the windows that differ.

### Group C. In the PyJHora engine, not served: candidates for an adapter port

| What | PyJHora engine | Port path (adapter only) | Check first |
|---|---|---|---|
| Moonrise, moonset | `moonrise` `:459`, `moonset` `:477` | two day fields | convention differs from sunrise (§2.1); a date with no moonrise must return null, not the next day's |
| Lunar month, adhika, nija; amanta and purnimanta | `lunar_month` `:988`, `lunar_month_date` `:1033` | `calendar{amanta{month, adhika, nija}, purnimanta{month}, lunar_day}` | the purnimanta branch is marked unvalidated; check one adhika month against an almanac |
| Samvatsara and era years | `samvatsara` `:1191`, `lunar_year_index` `:1061`, `elapsed_year` `:1074` | `calendar{samvatsara, shaka, vikrama}` | docstring's open note; check both sides of the lunar new year |
| Ritu | `ritu` `:1211` | `calendar.ritu` | none |
| Tamil solar month and date | `tamil_solar_month_and_date` `:2172` | `calendar.tamil{month, day}` | four methods exist; `const.tamil_month_method = 3` |
| Sunrise-to-sunrise weekday | `vedic_vaara` `:975` | a `panchang_day` marker on night windows | none |
| A second tithi or star in the day | `tithi` `:581` and `nakshatra` `:779` return the next one; the adapter drops it | new `tithis[]` (the karana bisection at 12°) and `nakshatras[]` (the `_star_span` loop already inside `_star_windows`), plus `panchanga_at_sunrise` | none: adapter arithmetic on functions already used |
| Dhanishtha panchaka window | `next_panchaka_days` `:3130` (Moon's entry into Aquarius to its entry into Aries) | `dhanishtha_panchaka{start, end}`; rename the served `panchaka` to say it is panchaka rahita | closes the open P1 |
| Chandrashtama, generic | `chandrashtama` `:3142` | `chandrashtama{for_moon_sign, until}` | the personal form is already `chandra_bala.house_from_moon = 8` |
| Tara bala, generic list | `thaaraabalam` `:3063` | `tara_bala_good_for[]` (birth stars) | only for a view with no birth data |
| Udaya lagna table | `udhaya_lagna_muhurtha` `:3087` | `lagnas[{sign, start, end}]`; it is already computed once per day inside `panchaka_rahitha` | E12 changed these windows in v1.2.0; needed for any event muhurta |
| Disha shool | `disha_shool` `:3289`, map `const.py:1177` (East on Monday and Saturday, North on Tuesday and Wednesday, South on Thursday, West on Friday and Sunday) | `disha_shool` | agrees with `muhurta-events.md` §4.2 |
| Weekday-and-star yogas: Amrita Siddhi, Sarvartha Siddhi, Mrityu, Dagdha, Yamaghata, Utpata; the Tamil siddha / amrita / marana yoga | `tamil_yogam` `:2986`; tables `const.py:1138-1162` | `special_yogas[]` | **replaces a Node lookup**: `src/reading/luckyTimes/scenarios.ts:125 isAmritaSiddhi` holds its own weekday-and-star table (open TODO; the engine-only rule) |
| Anandadi yoga | `anandhaadhi_yoga` `:2952` | `anandadi{name, until}` | none |
| Dwi and tri pushkara | `pushkara_yoga` `:3244` | `pushkara{kind, start, end}` | the tri branch picks its times with the dwi test (`:3269` uses `chkn11`); check before serving |
| Aadal, Vidaal yoga | `aadal_yoga` `:3271`, `vidaal_yoga` `:3280` | flags with spans | Tamil practice; low priority |
| Shiva, Agni, Yogini vaasa | `shiva_vaasa` `:3202`, `agni_vaasa` `:3232`, `yogini_vaasa` `:3291` | `vaasas{}` | ritual use (homa, abhisheka, direction of travel) |
| Triguna, sandhya periods, Tamil jaamam, ghati clock | `triguna` `:2956`, `sandhya_periods` `:3018`, `tamil_jaamam` `:3045`, `float_hours_to_vedic_time` `:3335` | extras | low priority |
| Date finders: the next days of a tithi, a star, a yoga; pradosham, sankranti, ekadashi, amavasya, purnima and the like | `vratha.search` `:366`, `tithi_dates` `:163`, `nakshathra_dates` `:208`, `yoga_dates` `:240`, `special_vratha_dates` `:127`, `sankranti_dates` `:457` | a new type (a range and a fixed key) | `special_vratha_dates` dispatches through `eval`: the adapter must accept keys from a fixed list only; measure the time for a year's scan |
| Pancha pakshi (the five birds, by birth star) | `pancha_paksha.construct_pancha_pakshi_information` `:80` | a personal type | Tamil practice; not checked |
| Surya Siddhanta tithi and star | `surya_sidhantha.tithi` `:419`, `nakshatra` `:434` | a comparison field | unchecked; only to explain a family almanac's difference |
| Graha yuddha | `planets_in_graha_yudh` `:315` | flag | none |
| IANA zone from a place | `data/world_cities_with_tz.csv` | lookup in `_resolve_place` | filed 2026-11-05, open |

Already served by other types, so not a gap: ingresses, stations, lunations and eclipses (`transit_range`), and the
panchang of any single moment (`prashna`).

### Group D. In no layer

| What the apps show | What a port needs | Rule source |
|---|---|---|
| Bhadra (Vishti karana) with its residence (earth, heaven, netherworld) and its mouth and tail | the Vishti rows are already in `karanas[]`; the residence needs the Moon's sign at that time and a table | `muhurta-doshas.md` §4.2, commentary level, verses unverified |
| Gandanta (star, tithi, lagna) | spans from the star, tithi and lagna crossings | `muhurta-doshas.md` §4.3; the widths differ by author |
| Limbs at sunrise; kshaya and vriddhi marks | group C row "a second tithi or star" | almanac convention |
| Vaar vela, kaal vela, kaal ratri | flags on choghadiya rows by weekday (Drik Panchang marked the 2nd and 6th day parts and the 2nd night part on the reference Tuesday) | doc 47 §3.3 (Prokerala's rule), regional |
| Gowri panchangam | a second eight-part table and names | regional; no table in the engine and none sourced in `choghadiya.md` |
| Guru Pushya, Ravi Pushya, Ravi yoga, the Abhijit Wednesday exception | flags from weekday and star spans | tables partly in `const.py` (Sarvartha and Amrita Siddhi) |
| Event muhurta finders (marriage, griha pravesh, vehicle, property, naming, shop opening) | a search type over a date range with per-event rule tables, the lagna table, combustion and one or two births | `muhurta-events.md`; every table there is marked "verify" (no verse read) |
| A daily "good for" label per activity | the scenario layer (Node rule table today, `luckyTimes/scenarios.ts`) | doc 47 §3.4a; an open TODO asks for these rules to move to the engine |

## 5. How a port goes through the server adapter

The pattern that every served addition has followed, and that keeps the no-engine-edit rule:

1. **Where the code goes.** `src/jhora/daily_export.py`: `_day_windows(jd, place)` builds the day row from `drik`
   calls; `_run_muhurta` adds the row-level blocks; `_PARAM_NAMES` and `resolve_daily_params` hold the request
   contract. Corrections to an engine function's behaviour are made here, beside the call, as `_star_span` does for
   `drik.nakshatra`. The engine files are guarded by a hash test
   (`src/jhora/tests/test_engine_files_guard.py`), so an accidental engine edit fails the suite.
2. **Version.** `CALC_VERSIONS["muhurta"]` in `src/jhora/export.py:229` (now `"4"`) is bumped when a row's content
   changes.
3. **Docs and tests.** `docs/daily-types.md` (stale today, §0 item 2) and `src/jhora/tests/test_doc34_daily.py`
   (`test_muhurta_full_day_yogas_karanas_choghadiya_panchaka_and_groups` is the model for a field-shape test). A value
   test needs a reference day from a published almanac.
4. **Release.** `develop` → `main` → annotated tag → the Lambda, recorded in `docs/RELEASES.md` (engine repo
   `AGENTS.md`). An adapter-only change needs no `ENGINE-CHANGES.md` row.
5. **Server side.** The AdAstra API stores the day row verbatim (`day_tables.payload`), so a new field arrives with
   no migration. Two things do not happen by themselves:
   - **Stored rows are not refreshed on a version change.** `prepullUniversalDayTables` and `pullDayTables`
     (`src/reading/luckyTimes/service.ts:155-231`) fetch only dates that are missing. After a release that changes
     `muhurta`, the rows already stored stay as they are until `scripts/pull-day-tables.ts` is run for the range. Filed.
   - **The reader has to be written.** A served field nobody reads is group B.
6. **Size and time.** The engine documents 92 days as about 800 KB, a figure that predates the yoga, karana,
   choghadiya and panchaka blocks. Doc 47 §9a measured 13 to 16 seconds per place per month, also before them. The
   Lambda's timeout was recorded as 60 seconds in November 2026 (not re-read for this note). `udhaya_lagna_muhurtha` (twelve ascendant searches per day) is the heavy call and is
   already in the path. **The time per month at `v1.4.5` should be measured before anything is added**; a
   `params.extras` switch (doc 47 §3.3) keeps the default row small.

### The order the evidence suggests

| Pack | Content | Why this order |
|---|---|---|
| 0. Read what is served (no engine release) | choghadiya, Godhuli, Vijaya, Nishita in the API; a day-table reader for chat; day tables per city | the largest gain for the least work; the place limit of §2.2 outweighs every missing field |
| 1. Expose and complete the day (adapter) | tithi and star spans, limbs at sunrise, moonrise and moonset, lunar month in both systems, samvatsara and era years, ritu, disha shool, the Dhanishtha panchaka window with the rename, the udaya lagna rows, the weekday-and-star yogas, Bhadra marked on the Vishti rows | all are existing functions or adapter arithmetic; they complete what the calendar apps call "today's panchang" and remove one Node lookup |
| 2. Correct in the adapter, then read | panchaka rahita (per-window limbs, no + 1, sunrise to sunrise), the Tuesday night Dur muhurta, Vijaya as the 11th muhurta, Godhuli; then pushkara, Anandadi, aadal and vidaal, the vaasas after a reference check | the first four differ from a published day (§3.3); the rest are unchecked |
| 3. A date-finder type | the next days of a tithi, star, yoga, or weekday-and-star pair in a range | answers "when is the next …" without a model; needs a fixed key list and a timing check |
| 4. Event muhurta search | marriage, griha pravesh, vehicle, property, naming, shop opening | needs verse-level rule tables that no doc in this repo has yet, and a product decision (`muhurta-events.md` §9) |

Not suggested: a Vakya or Surya Siddhanta mode, pancha pakshi, or the Gowri panchangam before a sourced table exists.

## 6. Findings filed in `docs/TODOS.md` by this pass

| # | Layer | Finding |
|---|---|---|
| 1 | PyJHora server adapter (docs) | `docs/daily-types.md` omits `yogas`, `karanas`, `choghadiya`, `panchaka`, `planet_motion` and the `group` tags; `docs/API.md` omits `muhurta` |
| 2 | AdAstra API | one day table per time zone; a person can choose only one of five reference cities; windows up to about an hour off elsewhere in the zone |
| 3 | AdAstra API | stored day tables are not re-pulled when the engine's `muhurta` version changes |
| 4 | PyJHora engine (function behaviour; fix belongs in the adapter) | `panchaka_rahitha`: tithi number + 1, noon limbs for every window, windows from noon; differs from Drik Panchang in every window of the reference day |
| 5 | PyJHora engine (same) | Tuesday's night Dur muhurta is given a day muhurta's length; 22 minutes short on the reference day |
| 6 | PyJHora engine (same) | `vijaya_muhurtha` (day) is the Abhijit span, and `godhuli_muhurtha` differs from the published window |
| 7 | PyJHora engine (same) | `pushkara_yoga` tri branch uses the dwi test to pick its times; not served yet |

Also filed: five served blocks that no API code reads, the chat's missing day-table reader, the moonrise convention,
and the sunrise comparison not repeated since E8. Corrected in passing: the open TODO "Served day functions not
exposed" (choghadiya is served; `amrit_kaalam` is the Amrit choghadiya) and "Verify `gauri_choghadiya`'s scheme"
(North Indian, by table and by one published Tuesday).

## 7. Open questions

1. Does the engine's sunrise now equal Drik Panchang's to the minute at the five places (one check after E8)? Drik
   Panchang's New York values for 22 December 2026 are 07:17 and 16:32; the engine was not run for that day.
2. How long does a month of `muhurta` take at `v1.4.5`, and how large is it?
3. Which almanac is the reference for a value test: Drik Panchang alone, or a second one for the Tamil and Malayalam
   schemes?
4. Should a person's region choose the scheme (choghadiya or Gowri; amanta or purnimanta month names), as
   `choghadiya.md` §9 asks?
5. Is an event muhurta finder in scope at all (family-level stakes)?

## Sources

Code, at the refs in the header:

- PyJHora engine: `src/jhora/panchanga/drik.py`, `vratha.py`, `pancha_paksha.py`, `surya_sidhantha.py`; `src/jhora/const.py`.
- PyJHora server adapter: `src/jhora/daily_export.py`, `prashna_export.py`, `export.py`, `api.py`;
  `docs/daily-types.md`, `docs/RELEASES.md`; `src/jhora/tests/test_doc34_daily.py`, `test_engine_files_guard.py`.
- AdAstra API: `src/reading/luckyTimes/{service,windows,scenarios,places}.ts`, `src/routes/luckyRoutes.ts`,
  `src/reading/chartData/{catalog,store}.ts`, `src/config/env.ts`, `scripts/pull-day-tables.ts`,
  `prisma/schema.prisma` (`DayTable`, `KundliDayOverlay`).

Repo research this file builds on: `docs/reading-engine/47-lucky-times-panchang-board.md` (§3.3 engine additions, §9a
the Phase 0 comparison with Drik Panchang), `docs/reading-engine/49-lucky-times-v1-build.md`,
`docs/techniques/lucky/*.md`, and `docs/deep-research/tajika-prashna-muhurta/` (`panchang-five-limbs`, `choghadiya`,
`hora`, `kalam-bands-rahu-yamaganda-gulika`, `abhijit-and-day-muhurtas`, `tarabala-chandrabala`, `muhurta-doshas`,
`muhurta-events`).

The reference day (§3): Drik Panchang, day panchang for New York City, 22 December 2026,
https://www.drikpanchang.com/panchang/day-panchang.html?date=22/12/2026&geoname-id=5128581 , and the choghadiya table
for the same day and place, https://www.drikpanchang.com/muhurat/choghadiya.html?date=22/12/2026&geoname-id=5128581
(both read 2026-12-26).

The table in §2.2 is a NOAA-formula approximation computed for this note (upper limb, refraction 0.833°, standard
time); it is for sizing the effect and is not engine output. Its New York row equals Drik Panchang's sunrise and
sunset for the neighbouring day to the minute. External sources on how the calendar apps compute and
where they disagree are listed in doc 01.
