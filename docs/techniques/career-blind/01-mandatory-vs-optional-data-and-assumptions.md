# 01 — Mandatory vs. Optional Data Contract, Hygiene Gates & Explicit Assumptions

> **Role in Suite:** Defines the exact **hard-gate prerequisites** ("until you provide all mandatory data, this technique refuses to run"), **optional graceful-degradation layers**, **withheld/forbidden data filters**, an honest **Pulled vs. Used vs. Pruned audit** from our live calibration runs, and every **astrological assumption** baked into the algorithm.

---

## 1. Mandatory Hard-Gate Parameters & Data Requirements (Fail-Closed)

Software executing any technique in `docs/techniques/career-blind/` MUST validate **Stage 0** before invoking any downstream analyst or LLM. If any mandatory item below is missing or `status !== 'ready'`, the pipeline MUST **fail closed** with a structured `MissingMandatoryDataError` naming the missing keys—never guess, interpolate, or fall back to Node-computed astrology.

### 1.1 Mandatory Request Parameters

| Parameter | Type | Validation Rule | Why Mandatory |
|---|---|---|---|
| `kundli_id` | UUID string | Exists in `kundlis` with `queue_status === 'completed'`, `facts_status === 'ready'`, `digest_status === 'ready'` | Primary key scoping all stored astronomical rows. |
| `birth_timestamp_and_tz` | ISO date + time + UTC offset (from `kundlis.biodata`) | Non-null exact birth date, time (to minute), and timezone offset | Required to compute chronological `age_years` for the **Age-36 D9 maturity gate** and align dasha boundaries. |
| `as_of_date` | `YYYY-MM-DD` | Valid calendar date | Anchors "current phase", active dasha slice, and past vs. future split. |
| `horizon` | `{ from: YYYY-MM-DD, to: YYYY-MM-DD }` | `from <= to`; for Tech 05 requires historical `birth + 20y .. as_of_date`; for Tech 06/07/08 requires forecast window | Bounds all `kundli_activation` and transit slice queries. |
| `mode` | `'blind' \| 'calibrated'` | Explicit enum (default `'blind'` for QA/benchmarking) | Enforces whether biographical tables (`person_facts`, `life_events`) are strictly blocked (`blind`) or permitted only after astrological audit (`calibrated`). |
| `technique_id` | Enum (`05` / `06` / `07` / `08`) | Valid technique contract ID | Selects the required technique-specific mandatory add-ons below. |

### 1.2 Mandatory Stored Database Tables & Keys (Common to All 4 Techniques)

| # | DB Table | Exact Required Rows / Fields | Fail-Closed Error Code |
|---|---|---|---|
| **M1** | `kundlis` | Chart columns: `d1`, `d9`, `d10`, `charakaraka` (Lagna sign/degree, 9 planet longitudes/signs/houses, AK/AmK..DK) | `ERR_MISSING_CORE_VARGAS` |
| **M2** | `kundli_digest` (`section='house'`) | `D1` houses `1..12` (`lord`, `coLord`, `occupants`, `aspectedGraha`, `aspectedRasi`, `argala`, `sav`, `class`, `cuspStar`) + `D10` houses `1..12` + `D9` houses `1..12` | `ERR_MISSING_HOUSE_CARDS` |
| **M3** | `kundli_digest` (`section='planet'`) | `D1`, `D9`, `D10` cards for all 9 grahas including `dignity`, `retro`, `combust`, `sunProximity`, `avasthas`, `avasthaMultipliers`, `dispositor`, `chain`, `starLord`, `starChain`, `owns`, `dashaCharter` | `ERR_MISSING_PLANET_CARDS` |
| **M4** | `kundli_digest` (`section='point'` & `'star'`) | `D1.AL`, `D1.A10`, `D1.A11`, `D1.A6`, `D1.A8`, `D1.UL`, `D1.AK`, `D1.AmK`, `D1.BB`, `D1.K64M`, `D1.K64L`, `D1.KD22`, `D1.badhaka`, `starProfile.pendingKarmaHouses`, Yogi/Sahayogi/Avayogi | `ERR_MISSING_POINTS_OR_STAR` |
| **M5** | `kundli_data` (`data_type='dasha.applicable'`) | Applicability evaluation array (`type`, `applies`, `checked`) for conditional dashas | `ERR_MISSING_CONDITIONAL_VERDICT` |
| **M6** | `kundli_activation` | At least **2 independent timing families** overlapping `horizon` at minimum `L1 + L2` (mandatory baseline: `vimsottari` + `narayana` + any conditional system where `applies === true`) | `ERR_INSUFFICIENT_TIMING_CLOCKS` |
| **M7** | `kundli_data` (`ashtakavarga`) | `BAV` per planet (`Su..Sa`) and `SAV` across `12` signs | `ERR_MISSING_ASHTAKAVARGA` |
| **M8** | `kundli_transit_overlays` OR `transit_snapshots` | Slow-planet (`Sa`, `Ju`, `Ra`, `Ke`) sign transits & natal contacts across `horizon` (plus `double_transit` windows) | `ERR_MISSING_SLOW_TRANSITS` |

### 1.3 Additional Mandatory Gates by Specific Technique

| Technique | Extra Mandatory Requirements Beyond `M1–M8` |
|---|---|
| **Tech 05 (Blind Past Events & Charter)** | `kundli_activation` (`vimsottari`, `narayana`, applicable conditional) covering `birth + 20y .. birth + 75y` (for both historical peak scanning and 10–18+ yr Remaining Mahadasha Charter); historical slow transits/contacts covering `birth + 20y .. as_of_date`. |
| **Tech 06 (Monthly 7-System Forecast)** | Stored `L1–L3` overlapping `horizon` for `vimsottari`, `narayana`, `yogini`, `kaala`, and applicable conditional dasha (`chathuraaseethi_sama` if `applies === true`); `TP` (`annual.tithi_pravesha` + `tithi_ashtottari`) for every year overlapping `horizon`. |
| **Tech 07 (Weekly 56-Week Tactical)** | All Tech 06 requirements **PLUS** daily (`step='day'`) 9-planet transit overlays (`kundli_transit_overlays` `kind='range'` or `transit_instants`) covering every calendar day of `horizon` (ingresses, stations, eclipses, `Me Rx`). |
| **Tech 08 (Method 5 Tajaka Varshaphala)** | `kundli_data`: `annual.varsha` (`D1` + `D10` minimum), `annual.sahams`, `annual.mudda` (`L1/L2`), and `annual.patyayini` (`L1/L2`) for **every Solar Return year overlapping `horizon`** (`VP(Y)` and `VP(Y+1)`), plus `annual.tajaka` for at least the primary active year. |

---

## 2. Optional Data & Graceful-Degradation Rules (Zero-Estimation Law)

When optional data is present, it sharpens timing resolution and confidence. When absent, the technique **MUST NOT fail** and **MUST NEVER compute or extrapolate the missing value in Node or LLM prose**. Instead, `CoverageInventory` records the exact gap and the report renders a mandatory disclosure row.

| Optional Layer | Where Used | Effect When Present | Mandatory Behavior When Missing |
|---|---|---|---|
| **Dasha `L4` (Sookshma) sub-periods** | Tech 07 (Weekly) | Sharpens 2–13 day micro-windows inside each week | Report `L4: N/A` for weeks past stored `deep_to` (e.g., `W53–W56` after `2027-11-30` in live run); rely on `L3` + daily transits + TP `L2`. Never estimate dates. |
| **`annual.tajaka[year+1]`** (`Muntha`, `Varshesha`, Tajaka Yogas for next Solar Return) | Tech 08 (Tajaka), Tech 06/07 | Provides full next-year `Ithasala`/`Kamboola`/`Radda` yoga ledger | Cite only stored flags on `annual.varsha[year+1]` (e.g., `year_lord_retrograde`, `year_lord_combust`, `motion_state`), `annual.sahams[year+1]`, and `Mudda`/`Patyayini`. Explicitly log `annual.tajaka[year+1]: NOT STORED`. |
| **Annual `Panchavargiya Bala` & `Pancha Adhikaris`** | Tech 08 (Tajaka) | Ranks the 5 office-bearers numerically to select Varshesha & planet strength | Cite stored Varsha `cheshta_bala` & `dignities` + natal `strength.harsha[]` labeled strictly as natal reference. Never compute Panchavargiya Bala in Node. |
| **TP `yearLord` & `muntha` digest fields** | Tech 06, 07 | Adds Vaaresha lordship weight to TP annual verdict | Disclose `yearLord: null / muntha: null` explicitly; evaluate TP via `D1/D9/D10` placements, combustions, and `tithi_ashtottari` `L1/L2`. |
| **Higher Divisional Vargas (`D2, D4, D7, D11, D12, D24, D30, D60`)** | Tech 05, 06, 07 | Adds wealth (`D2`), relocation (`D4`), specialized skills (`D24`), crisis (`D30`), root karma (`D60`) confirmation | Proceed on mandatory `D1 + D9 + D10` career triad; flag absent vargas in `CoverageInventory`. |
| **Fast-Planet Precomputed Contacts (`Su, Mo, Ma, Me, Ve`)** | Tech 07, 08 | Direct contact hit rows against natal/Saham degrees | Read daily `step='day'` longitudes for sign ingresses, retrogrades, eclipses, and stations without synthesizing unstored contact tables. |
| **`Kalachakra Dasha` (`L1` only)** | Tech 06, 07 | Provides 10-year macro backdrop sign (`L1` only) | Explicitly state `Kalachakra L1` only (`L2` absent & withheld); never infer `L2` sub-periods. |

---

## 3. Withholding, Blind-Isolation & Redaction Gate (`piece.guard.withhold_and_blind`)

Before ANY extracted JSON reaches an analytical agent or LLM, a deterministic sanitizer physically strips prohibited keys and blocks forbidden sources.

```mermaid
flowchart LR
    RAW["Raw DB Query Result"] --> F1["Filter 1: Strip Known-Buggy Keys — shadbala*, moola, sudasa, kalachakra L2"]
    F1 --> F2["Filter 2: Blind-Mode Table & Path Blocklist — Zero biographical DB tables & zero docs/logs/scratchpad"]
    F2 --> F3["Filter 3: Redact Internal Engine Strings — Zero internal engine or library identifiers"]
    F3 --> CLEAN["Sanitized AstroBundle — Safe for Parallel Analysts"]
```

### 3.1 Known-Buggy Stored Fields (Always Withheld Until Engine Fix Verified)
- **`Shadbala` totals, ratios, and ranks** (`shadbala`, `shadbalaRatio`, `shadbalaRank`, `shadbalaRupa`, `strength.shadbala`) — withheld due to known Kaala/Drik/Mercury Sthana calculation defects. *(Exception: Ishta/Kashta Phala verified equal to golden may be cited where stored, never Shadbala totals.)*
- **`Moola Dasha`** (`moola`, `dasha.moola`) — withheld (sign-based vs. planet-based defect).
- **`Sudasa Dasha`** (`sudasa`, `dasha.sudasa`) — withheld (starting-balance defect).
- **`Kalachakra L2+`** — withheld and absent in DB (`L1` macro sign only).
- **Saham Formula Parity Caveats (Disclosed, Not Hidden):** When stored Sahams exhibit shared classical formulas or degree parities (e.g., `Rajya === Pithri`, `Vyaapaara === Sathru`, `Karyasiddhi === Saturn + 30°` in Sumit's `2026/2027` rows), retain verbatim and attach an inline caveat flag rather than silently editing or dropping them.

### 3.2 Blind-Mode Exclusion Blocklist (`mode === 'blind'`)
- **Forbidden DB Tables (0 queries permitted):** `auth`, `person_facts`, `life_events`, `chats`, `messages`, `chat_logs`, `reading_runs`, `reading_agent_responses`, `reading_dossiers`, `reading_findings_cache`, `area_builds`, `technique_outputs`, `timeline_matches`, `timeline_calibration`, `user_generated_content`, `benchmark_charts`, `benchmark_events`.
- **Forbidden Repository Paths (0 reads/searches permitted):** `docs/`, `logs/`, `scratchpad/`, `evals/`, `tests/`, `.git/` history, and prior reading prose files.
- **Allowed DB Tables ONLY:** `kundlis` (chart columns only: `id, biodata, d1, d9, d10, charakaraka`), `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, `transit_snapshots`, `transit_instants`, `transit_range_skies`.

---

## 4. Honest Ingredient Audit: Pulled vs. Actually Used vs. Pruned (Live Sumit Runs)

One of the highest-value steps in hardening a technique is auditing **what we pulled upfront vs. what actually moved the needle vs. what turned out redundant or buggy**.

| Data Ingredient | Pulled in Live Runs? | Actually Used in Final Reading? | Pruned / Bypassed / Lesson Learned |
|---|---|---|---|
| `kundli_digest` (`house`, `planet`, `point`, `star` for `D1/D9/D10`) | Yes (All 4 runs) | **Yes — Core Backbone (100% utilized)** | Highest signal-to-byte ratio in the entire DB. Directly provided `SAV`, `argala`, `avasthaMultipliers`, `sunProximity`, `dashaCharter`, `9×9 fruition`, `pendingKarmaHouses`, `BB`/`K64M`/`KD22`. |
| `kundli_data` (`dasha.applicable`) | Yes (All 4 runs) | **Yes — Critical Rank-1 Gate** | Immediately identified `chathuraaseethi_sama` (`applies: true`) while filtering out 6 `applies: false` and 2 `checked: false` conditional systems. |
| `kundli_activation` (`L1–L3` across 7 families) | Yes (All 4 runs) | **Yes — Primary Timeline Spine** | Needed only the 5–7 selected systems; remaining ~35 stored dasha systems in `kundli_activation` were **pulled in initial discovery, then pruned** (kept only `Chara`/`Drig`/`Shoola`/`Tithi Ashtottari` as lightweight secondary footnotes). |
| `kundli_data` (`dasha.*.l3` containing `L4` deep trees) | Yes (Tech 06 & 07) | **Yes in Tech 07 (Weekly); Mostly Pruned in Tech 06 (Monthly)** | `L4` (`1–13d` periods) was essential for weekly precision (`W01–W52`), bloated the monthly dump (`31.4 MB` -> trimmed to `5.5 MB` sanitized weekly bundle), and stopped at `2027-11-30`. |
| `kundli_digest` (`annual` `VP2026.D1` `tajakaYogas` & `muntha`) | Yes (All 4 runs) | **BYPASSED due to Digest Bug!** | **Critical live discovery:** `kundli_digest` `VP2026.D1` erroneously wrote `present: false` for all 20 Tajaka yogas and `muntha.house = null`. Tech 08 bypassed `kundli_digest` and read raw `kundli_data` `annual.tajaka[year=2026]` directly! |
| `kundli_data` (`annual.varsha`, `annual.sahams`, `annual.mudda`, `annual.patyayini`, `annual.tajaka`) | Partial in 05/06/07; **Full in 08** | **Yes — Core Engine of Tech 08; Strong Confirmer in 05/06/07** | Pulling `annual.varsha` (`D1/D9/D10`), `36` Sahams, `Mudda` (`L1/L2`), and `Patyayini` (`L1/L2`) unlocked the `Radda`/`Manahoo` deal-cancellation radar that multi-dasha methods alone miss. |
| `kundli_transit_overlays` (`range` daily + `contacts`) & `transit_snapshots` | Yes (All 4 runs) | **Yes — Essential Timing Trigger** | `step='day'` had `double_transit = []` (empty!), so we had to join `step='month'` overlays + `transit_snapshots` to capture `Double Transit [4,6,10]` on `2027-11-26`. |
| `transit_instants` (`D1/D9/D30` daily 396 days) | Yes (Tech 07) | **Partially Used (D1 longitudes); D9/D30 daily mostly pruned** | Daily `D1` longitudes, stations, and eclipses drove weekly scoring; daily `D9/D30` transit instants were high-volume and low-marginal-signal once `step='day'` overlays were available — good candidate to make **optional** in production. |
| `kundli_facts` (Dossier JSON) | Yes (Tech 05 & 06) | **Pruned / Low Incremental Value** | Largely redundant once `kundli_digest` + `kundli_data` are pulled; needed only for Ishta/Kashta Phala cross-check and legacy `dignities` fallback. |
| `kundli_data` (`varga.d12..d144`, non-career 35+ dashas) | Metadata scanned, payloads **NOT pulled** | **Not Needed** | Pruning non-career vargas (`D16, D20, D27, D40, D45, D81, D108, D144`) and non-applicable dashas cut payload volume by `>80%` with zero loss in career accuracy. |

---

## 5. Explicit Astrological & Modeling Assumptions

Every consumer and engineer reviewing these readings must see the exact rules assumed by the algorithm:

1. **Ayanamsa & Coordinates:** Strictly whatever sidereal ayanamsa (`Lahiri`) and resolved birth coordinates/timezone are stored in `kundlis` — zero re-projection in Node.
2. **Age-36 Navamsha (`D9`) Maturity Gate (`D9_MATURITY_AGE_YEARS=36`):**
   - If `age_years >= 36` (Sumit = `51.2`), joint **`D1 + D9` mutual confirmation** is mandatory before grading any planet or yoga as strong (`confirmed_strong`, `d9_redeemed`, `d9_weakened`, `confirmed_weak`), alongside `D10` (Dasamsa) for all career/authority claims.
   - If `age_years < 36`, `D1 + D10` leads while `D9` is read as emerging trajectory rather than an active hard veto.
3. **Dual-Lordship Conservation (`Scorpio` & `Aquarius`):** Both the Parashari natural lord (`Ma` for Scorpio, `Sa` for Aquarius) and the Jaimini co-lord (`Ke` for Scorpio, `Ra` for Aquarius) are preserved in all house ownership and dasha charter evaluations (e.g., Sagittarius Lagna: `Sa` owns both `2H` and `3H`; `Ra` co-owns `3H`).
4. **Dignity Cancellation Mandatory Check (Step 3a Rule):** No planet may be scored as "debilitated" or "weak" in `D1`, `D9`, or `D10` until all 5 classical Neecha Bhanga conditions are verified from stored placements (e.g., Sumit's `D10` `6H Me ↔ 5H Ve` exchange cancels Venus's `D10` debilitation into a Neecha Bhanga Raja Yoga).
5. **5-System Planetary Avastha Effective Delivery Multiplier:**
   - `effective_multiplier = Baladi (0.10..1.00) × Jagradadi (0.25..1.00)` (e.g., `Yuva × Jagrat = 1.00×`; `Mrita × Sushupta = 0.025×`), modified by `sunProximity` (`cazimi`, `deep_combustion_sikhin`, `standard_combustion`, `free_of_sun`).
   - Low-multiplier (`Mrita`, `0.025×–0.10×`) planets do **not** mean "zero results" — they **externalize fruit through their Sign Dispositor and Nakshatra Lord**.
6. **Rule 0 Anti-Sycophancy & Multi-Entity Disambiguation:** Never assume a user has only one linear salaried career track; always audit `6H`, `7H`, `8H`, `10H`, `11H` across `D1/D9/D10` to separate internal hierarchy, external employer/switch, and advisory/contracting circuits.
7. **Non-Fatalistic 4-Tier Guna Calibration (`SOUL.md` §3):** Every structural bottleneck or heavy transit is framed across **Sattvic / Rajasic / Mediocre / Baseline Floor** tiers — never deterministic doom or guaranteed promises ("never write *guaranteed*, *certainly*, *no risk*").
8. **Zero Node Astrology & Zero Hallucinated Precision:** Every date, degree, house, yoga, and Saham in the output must trace 1-to-1 to a stored database row verified by Gate 1 & Gate 2.
