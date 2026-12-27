# Career reading data slices: what is read, from where, and how it is joined

Life aspect: **career**. Companion to [01-dag-and-sequence.md](01-dag-and-sequence.md). Table names are the Prisma
`@@map` names in `prisma/schema.prisma`; field names are the ones the sheet builders read (the scripts named in §3).
Nothing here is a value: this file lists the slices, never a person's chart.

## 1. The boundary

The calculation engine writes the rows; the pipeline reads them. Neither Node, nor a script, nor a model computes a house,
a lord, an aspect, a dignity, an arudha, a star lord or a date. Two lists make the boundary testable.

**Allowed (a join, a count or a lookup):**
- join rows by date (which stored period contains a day; which sky row is that date);
- read a stored house for a sign from the overlay row (`natal_house`, `house_from_moon`) or from a `house_counts` row
  (`house_from_house`, `house_from_planet`, `house_from_hora_lagna`, `house_from_arudha_lagna`, `house_from_sree_lagna`);
- compare two stored degrees in the same sign (a contact within about three degrees);
- read the half-day state (10:00 and 15:00) from stored change times: the karana from the day's stored `karanas` list, the
  star and lunar day from stored start and end hours and stored sequence numbers;
- count rows, check that dates join up, average and weight scores.

**Forbidden (a derivation):** counting a house from a sign index, deriving an aspect or an argala, judging a dignity or a
cancellation, placing an arudha, computing a dasha date, a star lord, a tara or a strength, casting any chart.

A value that is not stored is written "not stored" and lowers the confidence. It is never substituted.

## 2. Tables and rows read

### 2.1 `kundlis` (model `Kundli`)

Read: `id`, `tz`, `digest_status`, `facts_status`, `digest_version`, `preferred_dasha`. The birth columns and `lat`, `lon`
are not copied into any sheet or brief. The ten legacy JSON columns (`d1`, `d9`, `d10`, `vimsottari_dasa` and so on) are not
read; the `kundli_data` rows are the source.

### 2.2 `kundli_data` (model `KundliData`)

One row per `data_type` and `variant`, with `params`, `status`, `calc_version`, `engine_commit`, `fetched_at`, `payload`.
The row types stored for the reference kundli (1,238 rows, all `status: ready`, `calc_version` 1 to 9, fetched
2026-11-02 to 2026-12-19) and what each sheet reads from them:

| Group | Row types | Fields read | Sheets |
|---|---|---|---|
| Divisional charts | `varga.d1` .. `varga.d144` (23 charts: 1–12, 16, 20, 24, 27, 30, 40, 45, 60, 81, 108, 144) | per body: `body`, `rasi` (sign) | `q1_vargas`, `w1_natal` (points: Hora, Ghati, Sree, Indu, Varnada, Bhava lagnas) |
| Dignities | `dignities` (D1), `dignities.dN` for the same 23 | `lagna.sign`; `houses[]` (`house`, `sign`, `lord`, `natural_lord`, `lord_house`, `lord_dignity`, `occupants`); `planets[]` (`name`, `sign`, `dignity`, `is_combust`, `retrograde`, `star.lord`) | `q1_vargas`, `w1_natal` |
| House counts | `house_counts` (D1) and `house_counts.dN` for d5, d6, d8, d11, d16, d27, d40, d45, d81, d108, d144 | `house_from_house`, `house_from_planet`, `house_from_hora_lagna`, `house_from_arudha_lagna`, `house_from_sree_lagna` | `j1_days` (house from Arudha Lagna), `w1_natal`; D9 and D10 counts are not stored (TODO) |
| Arudhas | `arudhas` (D1), `arudhas.dN` for d2, d3, d4, d7, d9, d10, d12, d20, d24, d30, d60 | `bhava_arudhas[]` (`label`, `sign`, `house_from_lagna`) | `q1_vargas`, `w1_natal` |
| Argala | `argala.d1` .. `argala.d60` (12 charts) | `houses[]` (`house`, `net.grade`, `net.net_nature`, `argalas[]` with `argala` and `virodha` planets and natures) | `q1_argala_aspects`, `w1_natal` |
| Aspects | `aspects` (D1), `aspects.dN` (12 charts) | `graha_drishti[]`, `rasi_drishti[]` (`name`, `aspected_houses`) | `q1_argala_aspects`, `w1_natal` |
| Relations | `relations`, `relations.dN` (12 charts) | functional nature, friendships (read by the school sheet) | `s1_schools` |
| Yogas | `yogas` (D1), `yogas.dN` for d2, d3, d4, d5, d7, d9, d10, d12, d20, d24, d30, d60 | `yogas[]` (`name_en`, `present`, `withheld`, `planets`); `neecha_bhanga.planets[]` (`planet`, `cancelled`, `rules` with `met`) | `q1_vargas`, `w1_natal` |
| Avasthas | `avasthas` (D1), `.d9`, `.d10`, `.d16`, `.d24` | states per planet | `q1_states` |
| Strength | `strength.shadbala`, `strength.bhava`, `strength.vimsopaka`, `strength.harsha` | `planets[]` (`total_rupas`, `required_rupas`, `rank`), `houses[]`, `schemes` | `q1_states`, `w1_natal` |
| Ashtakavarga | `ashtakavarga` (D1), `ashtakavarga.d10`, `transit_ashtakavarga` | `sav_by_house`, bindus | `q1_states`, `w1_natal` |
| Points | `sahams` (36 natal sahams: `name`, `key`, `sign`, `house_from_lagna`), `sphutas`, `karaka.chara`, `karakamsa`, `benefic_malefic`, `bhava`, `doshas`, `maturity_ages`, `panchanga.birth`, `reading_tables`, `pressure_inventory` | as named | `s1_schools`, `w1_natal` |
| Dashas | `dasha.<system>` for 42 systems; four-level rows `dasha.vimsottari.l3`, `dasha.narayana.l3`, `dasha.narayana.d10`, `dasha.tithi_ashtottari.l3`, `dasha.yogini.l3`, `dasha.kaala.l3`, `dasha.karaka.l3`, `dasha.dwisatpathi.l3`; seeds `dasha.vimsottari.lagna`, `.utpanna`, `dasha.yoga_vimsottari`; `dasha.applicable` | `periods[]` (`lord`, `start`, `end`, `children` recursively); `dasha.applicable[]` (`type`, `applies`) | `h1_dashas`, `q1_dashas`, `m1_clocks`, `y1_clocks`, `w1_clocks`, `j1_days`, `j1_changes` |
| Yearly charts | `annual.tithi_pravesha` (`year=Y` and `year=Y;divisional_chart_factor=N` for 20 divisions; 563 rows 1976–2036), `annual.tithi_pravesha_yogas`, `annual.tithi_pravesha_dasha` (`year=Y;system=tithi_ashtottari`), `annual.varsha` (solar return, divisions), `annual.tajaka`, `annual.sahams`, `annual.mudda`, `annual.patyayini` (each `year=Y` 1999–2036 and `current`) | `lagna`, `houses[]`, `dignities[]` (`name`, `sign`, `house_from_lagna`, `dignity`, `star`, `combust`, `is_retrograde`), `aspects`, `argala`, `year_lord`, `hora_lord`, `lagna_lord`, `valid_from`, `valid_to`, `periods[]`, `muntha` (`sign`, `house`, `lord`), `yoga_list[]`, `month_lords[]`, `sahams[]` | `h1_year`, `q1_year`, `y1_annual27`, `w1_years` |

The engine names Rahu and Ketu `Raagu` and `Kethu` in some rows; the builders map them and print nothing else differently.

### 2.3 `kundli_facts` (model `KundliFacts`)

One row: `dossier` (keys `birth`, `bodies`, `houses`, `arudhas`, `special_lagnas`, `karakas`, `yogas`, `dasha`,
`nakshatra_profile`, `panchanga`, `relations`, `vargas`, `ashtakavarga`, `doshas`, `as_of`, `meta`, `v`), `facts_version`,
`engine_commit`, `built_at`. Read for the birth-points line of the day sheet (each body's sign, degree in sign and house)
and the rule-table yogas. The `birth` key is not copied anywhere.

### 2.4 `kundli_digest` (model `KundliDigest`)

Sections `house`, `planet`, `point`, `yoga`, `star` and `annual` (keys `TP<year>.D<n>`, `VP<year>.D<n>`), with
`digest_version` and `built_at`. Pulled for the readiness check and as a cross-check; the sheets read the `kundli_data`
rows because the digest holds summaries.

### 2.5 `kundli_activation` (model `KundliActivation`)

Rows per `system` (42), `family`, `level` (1 to 3), `lord`, `sign`, `from_date`, `to_date`, `houses`, `parent_lord`,
`digest_version`. Read for readiness (row counts per system and level) and to compare with the `dasha.*` payloads. The
sheets used the `dasha.*` rows because they carry four levels where stored.

### 2.6 `transit_range_skies` (model `TransitRangeSky`)

The shared sky, one set of rows per `tz` and `planets_key`. For the residence place both offsets are read (-8 PST and -7 PDT,
clocks changing 14 March 2027) and both planet sets (`Ju,Ke,Ra,Sa` slow; `Ju,Ke,Ma,Me,Mo,Ra,Sa,Su,Ve` all nine).
Payload: `rows[]` by `date` with `bodies{sign, longitude, nakshatra, is_retrograde, is_stationary}`, `ingresses[]`
(`body`, `sign`, `date`, `time`, `to`, `retro_on_entry`), `stations[]`, `lunations[]`, `eclipses[]`. `calc_version` 4.
Transit dates come from these rows for the place the person lives (`transit-sky-from-db-by-residence`); `transit_instants`
exists but was not needed.

### 2.7 `kundli_transit_overlays` (model `KundliTransitOverlay`)

Per kundli. Kind `range` (keys `2027-01-01|2027-12-31|<planets>||day` and `2025-01-01|2035-12-31||`): `rows[].bodies{sign,
natal_house, house_from_moon}`, `double_transit[]` by `month` with `graha_drishti{Ju_houses, Sa_houses, both_houses}` and
`rasi_drishti{both_houses}`, `dhaiya[]` (Saturn eighth from the Moon), `sade_sati`, `ingresses[]`. Kind `contacts`
(`2025-01-01|2029-12-31||`, `2026-01-01|2027-12-31||`, and a 2025–2035 pull): `contacts[]` (`transit_name`, `natal_name`,
`natal_sign`, `natal_house`, `from`, `to`, `exact`, `closest`). The overlay's own dates are India time; the residence
dates come from §2.6. The monthly double-transit row merges a month in which either planet changes sign (TODO filed), so
it is read with the sign-change dates.

### 2.8 `day_tables` (model `DayTable`)

Per `place_key` and `date`, with `place_name`, `utc_offset_hours`, `calc_version`, `fetched_at`. Payload: `sunrise`,
`sunset`, `weekday`, `panchanga_at_noon{nakshatra{name, number, group, start_hours, end_hours}, tithi{name, number, paksha,
group, start_hours, end_hours}, karana, yoga, hora, hora_lord}`, `karanas[]` (sub-day, each with `start_hours`,
`end_hours`), `horas[]`, `choghadiya[]` (`start`, `end`, `name`, `good`), `rahu_kalam`, `yamagandam`, `gulikai`,
`durmuhurtam[]`, `varjyam[]` (`start{time, hours, day_offset}`), `abhijit`, `amrita_gadiya`, `brahma_muhurta`, `godhuli`,
`nishita`, `panchaka`, `muhurtas`, `vijaya_day`, `vijaya_night`, `planet_motion{<body>{is_retrograde, is_combust}}`. The
quarter round read 90 days and the half-year sheet 181 days for the residence place. The shared sky's daily rows carry no
hour, so the star at noon is read from here.

### 2.9 `kundli_day_overlays` (model `KundliDayOverlay`)

Per kundli, `place_key` and `month`: `payload.days[]` (`date`, `tara{name, good}`, `chandra_bala{house_from_moon, good}`,
`grade`). Stored for some months only (for the reference kundli January 2027 and parts of 2026); the later months were
joined from the stored rule table (star → tara, Moon house → chandra bala, both → grade) and every joined grade is marked
`J` against a stored `S`. The missing months are a TODO.

### 2.10 Inputs that are not in the database

- K.N. Rao's Chara dasha for the reference kundli: copied from two desktop-program screens the user sent, recorded in
  `docs/data-audit/36-sumit-stored-vs-golden-v141.md` (last addendum). The stored `dasha.chara` is a different version
  and gets no weight.
- Technique rules: `docs/deep-research/` (`natal-techniques/`, `dasha-results/`, `dashas-nakshatra/`,
  `dashas-rasi-jaimini/`, `jaimini-apparatus/`, `sanjay-rath/`, `tajika-prashna-muhurta/`, `transits/`,
  `dashas-other-and-annual/`, `lunar-astro/`), the career technique `docs/reading-engine/43`, the day scenario rows
  `docs/reading-engine/47` §3.4a.
- Public facts (H items): web pages read as data, with URL and date; never a person's name, birth data or job title in a
  query.

## 3. The pulled files and the sheets

The pull scripts write JSON to a session scratch folder (`<scratch>/<kundli>/`); the builders write plain-text sheets beside
them. Scratch is session-specific and may be cleared, so a run that must be kept copies its sheets under `docs/` only after
the privacy check in [04](04-run-for-another-person.md) §9.

| File | From | Written by |
|---|---|---|
| `kundli_row.json`, `kundli_data_index.json`, `kd_natal_all.json`, `kd_dasha_all.json`, `kundli_facts_row.json`, `facts_row_meta.json`, `digest_<section>.json`, `activation_l12_golden_systems.json`, `activation_summary.json` | §2.1–2.5 | `scripts/audit/pull-stored-kundli.ts <kundli id> <out dir>` |
| `window_activation.json`, `window_digest_annual.json`, `window_kd_annual.json`, `window_overlays.json` (+ sky and day tables for the window) | §2.5–2.9 | `scripts/audit/pull-window-readonly.ts <kundli id> <from> <to> <tp year> <place_key prefix> <out dir>` |
| `annual.json` (`t`, `v`, `p`), `w1_annual.json`, `y1_annual27.json`, `w1_contacts.json`, `h1_sky.json`, `h1_overlay.json`, `q1_day_tables.json`, `y1_day_tables.json`, `q1_day_overlay.json`, `y1_day_overlay.json`, `facts.json` | §2.2, 2.6–2.9 | one-off read-only query scripts written for the round and deleted the same session (the change-log rows say so) |

| Sheet | Holds | Builder |
|---|---|---|
| `h1_timeline.txt`, `h1_dashas.txt`, `h1_year.txt` | ingresses, stations, moons, eclipses, slow contacts with house from lagna and Moon; every dasha in the window; the year charts with Mudda, Patyayini, sahams, yogas | half-year builder |
| `q1_vargas.txt` | 23 charts: key houses and lords (natural lord shown where it differs), each planet's sign, house, dignity, star and pada, sign lord, yogas, cancellation | quarter builder |
| `q1_argala_aspects.txt` | argala after obstruction, planet and sign aspects on houses 1, 2, 6, 7, 8, 10, 11, 12 charts | quarter builder |
| `q1_states.txt` | avasthas (5 charts), shadbala, house strength, ashtakavarga | quarter builder |
| `q1_dashas.txt` | every stored dasha in the quarter to three or four levels, the year dasha, Mudda, Patyayini | quarter builder |
| `q1_year.txt` | the Tithi Pravesha year in 20 divisions, solar return, Tajika yogas, muntha, sahams | quarter builder |
| `q1_daily.txt`, `s1_daily.txt` | one line a day: weekday, lunar day, star, tara, chandra bala, grade, Moon's houses, all planets' signs | quarter and school builders |
| `s1_schools.txt`, `s1_double_transit.txt` | planets with star lords, taras, functional nature, flags; seven- and eight-karaka schemes; sphutas; sign and star chains; gochara table; double transit by month | school builder |
| `m1_daily.txt`, `m1_clocks.txt` | January by day with the main clocks to four levels and day windows; every clock's chain start | month builder |
| `y1_timeline.txt`, `y1_clocks.txt`, `y1_days.txt`, `y1_annual27.txt` | the year's sky, every clock (main at three levels, the year's own clocks, the rest at two), one line a day, the next year's charts | `y1_build.py` |
| `w1_natal.txt`, `w1_clocks.txt`, `w1_years.txt`, `w1_slow.txt` | 20 charts for wealth with wealth points, arudhas, aspects on 2 and 11, argala, yogas, strengths; clocks to 2061 with eligibility; yearly charts 2027–2036; slow planets 2027–2035 | `w1_build.py` |
| `j1_days.txt`, `j1_changes.txt` | one block a day: morning and afternoon star, tara, lunar day, karana, Moon's sign and houses, stored grade; change times; every planet's sign, degree, houses, star, retrograde, combust; seven dashas at four levels; year clocks; avoid bands; hours and choghadiya; the day each clock's chain changes | `j1_build.py` with `d2_halves.py` |

Every sheet's first line says: stored values only; this sheet holds no ratings. A builder is read by the sheet-check
agent against the raw rows before any reader uses the sheet.

## 4. What each agent class reads

| Class | Sheets | Raw rows allowed | Outside sources |
|---|---|---|---|
| A schools | the day or month sheet, `q1_year`, `w1_natal` or `q1_vargas`, `s1_schools` | `kd_natal_all.json`, `kd_dasha_all.json` only when a sheet lacks a value | the school's own notes under `docs/deep-research/`; the teacher's own site or text |
| B charts | `q1_vargas`, the day sheet (period lords by day) | same | `natal-techniques/` |
| C conditions | `q1_argala_aspects`, `q1_states`, `s1_schools`, the day sheet | same | `natal-techniques/`, `jaimini-apparatus/` |
| D clocks | `j1_changes`, `q1_dashas`, `y1_clocks` | `kd_dasha_all.json` | `dasha-results/`, `dashas-*` |
| E yearly charts | `q1_year`, `y1_annual27`, `w1_years` | `annual.json` | `dashas-other-and-annual/`, `tajika-prashna-muhurta/` |
| F transits | `y1_timeline`, `h1_timeline`, the day sheet | `h1_sky.json`, `h1_overlay.json` | `transits/` |
| G checks | all sheets | all raw rows (G3 and H4 compare them) | the rule notes (G4) |
| H public facts | none | none | the web, with URLs and dates |

## 5. Provenance to check before a run

From `kundli_data_index.json`: every row `status: ready`; the `calc_version` per type (the reference kundli mixes versions
1 to 9); `engine_commit` (three commits across the rows; 126 rows carry none); `fetched_at`. From the kundli row:
`digest_status` and `facts_status` ready, `digest_version`. From the sky rows: `calc_version` and both `tz` values for the
residence. From the overlays: `fetched_at` and `params_key` covering the window. From the day tables: the `place_key`,
`utc_offset_hours` across the clock change, and the day count equal to the window. A gap is a readiness finding, not a
reason to compute.

## 6. Derivations registry

So that an answer can tag anything a script made rather than the engine (`docs/reading-preparations/01` §8 rule 2):

| Tag | What the script does | Astrological? |
|---|---|---|
| chain lookup | finds the stored period containing a date at each level | no (date comparison) |
| half-day state | picks the stored limb whose stored hours contain 10:00 or 15:00 | no |
| house from Arudha Lagna | reads `house_counts.house_from_arudha_lagna[natal_house]` | no (stored table) |
| joined day grade (`J`) | looks up (tara good, chandra good) in the stored January rows' rule | no, but weaker than a stored `S` row |
| contact | two stored degrees in one sign within about 3 degrees | a comparison, marked "about" |
| family tally | averages and weights the agents' scores | no |

Anything outside this table found in a sheet is a defect to file.

## 7. Settled "no weight" and "not stored" (reference kundli, carried in every brief)

KP sub-lords and Placidus cusps (not stored); the Kashinatha hora (not stored); the stored `dasha.chara` (not K.N. Rao's
version); Bhrigu Bindu contacts; charts finer than D30 (birth time looks rounded); Tajika Ithasala between neighbouring
signs; career sahams (formula doubt); withheld yogas (not judged); D9 and D10 house counts and Ghati Lagna points (not
stored); yearly divisional rows repeat the D1 star and combust flag; nothing yearly or transit-based after 2036; yearly D2
and D11 stop at 2035; day overlay months missing. Each has a `docs/TODOS.md` item or a settled line in the briefs. For
another person this list is rebuilt from that person's readiness reports.
