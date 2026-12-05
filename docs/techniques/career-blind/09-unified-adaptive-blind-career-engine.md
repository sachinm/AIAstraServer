# 09 — Unified Adaptive Blind Career Engine (`career.unified_adaptive_blind_engine`)

> **Technique ID:** `career.unified_adaptive_blind_engine` (v1.0 — 100% Self-Contained Blind-Execution Specification)  
> **Status:** Canonical Master Technique (`planned` in `src/techniques/catalog.ts`, superseding per-person branching by unifying the P0–P1 multi-system spine, Method 5 Tajaka Varshaphala, and Stage 4.5 Ensemble Arbiter under 7 deterministic Decision Branches `B1`–`B7`)  
> **Self-Containment Guarantee:** This document contains **every** mandatory request contract, database allowlist/blocklist, raw-table bypass rule, withholding/redaction rule, branch algorithm (`B1`–`B7`), Model A & Model B 100-point scoring rubric, Stage 4.5 Ensemble Arbiter formula, week-splitting algorithm, canonical output schema, and Gate 1 / Gate 2 QA checklist required to execute a 100% blind career reading without reading any external design document.

---

## 1. Core Philosophy: Generalized Spine, Chart-Driven Specialization

We do **not** maintain one technique per person. Instead, **`career.unified_adaptive_blind_engine`** executes **one universal 7-stage pipeline (Stages 0–6)** whose **7 deterministic Decision Branches (`B1`–`B7`)** inspect stored astronomical rows and dynamically route execution:

- **When a chart carries sharp specialized signatures** (for example: `10L` in `10H` activating `Chaturaseethi Sama`, a `1.00×` sovereign `10L`, `D10` Artha Trikona dominance, non-cusp settled birth time, Age `>= 36`), the decision tree locks into laser-focused high-precision branches (Rank 1 Conditional `25%`, Salaried Executive Promotion-vs-Switch lens, full `D1+D9+D10` mutual confirmation, plus the universal `5-Reference Axis`, `BTR Cusp Check`, `Vitality Gate`, and `Stage 4.5 Ensemble Arbiter`).
- **When a chart carries completely different signatures** (for example: multiple conditional dashas like `Dwisaptati Sama` + `Shatabdika`, `10L` placed in `7H` with a multi-planet `7H` stellium, `Mrita` `<= 0.15×` Lagna/`10L` externalizing through dispositors, `D10` Kama/Hybrid orientation, `0` conditional dashas, an empty `10H`, or a birth time near a `D9`/`D10` cusp), the **exact same engine** branches cleanly into Founder/Partnered/Hybrid mode, Multi-Conditional or Vimshottari+Narayana weighting, 5-Reference empty-`10H` solving, and Cusp-Confidence guarding — with **zero hardcoded planet stereotypes**, **zero Node astrology**, **zero estimation**, and **zero biographical contamination**.

---

## 2. Master Adaptive Decision-Tree Flowchart (Stages 0–6)

```mermaid
flowchart TD
    REQ["Request: kundli_id, birth_timestamp_and_tz, as_of_date, horizon, granularity, mode"] --> S0

    subgraph S0["Stage 0: Fail-Closed Mandatory Preflight (M1..M8) + BTR Cusp Guard (B1)"]
        G0["Validate Request Params & Mandatory M1..M8 — Halt with MissingMandatoryDataError if absent"]
        B1{"B1: Cusp Guard — D1<1.25 deg OR D9<2.0 deg OR D10<2.5 deg OR (Rounded & D9<11.25/D10<12.5)?"}
        G0 --> B1
        B1 -->|"HIGH"| D10_LOCK["d10_confidence = HIGH — Full D10 & D10-Devata Weight"]
        B1 -->|"CUSP_CAUTION"| D10_WARN["d10_confidence = CUSP_CAUTION — Halve D10-only weights & emit 3-Event BTR Quiz"]
    end

    D10_LOCK & D10_WARN --> S1

    subgraph S1["Stage 1: Blind Data Extractor & Hygiene Sanitizer (Code)"]
        EXT["career.blind_extractor — Query ONLY 9 allowed tables + GAP-1 raw annual.tajaka + GAP-6 month DT join"]
        SAN["piece.guard.withhold_and_blind — Strip shadbala*, moola, sudasa, kalachakra L2+, PII & banned tokens"]
        COV["Emit Sanitized AstroBundle + CoverageInventory + withheld_audit (Zero Estimation)"]
        EXT --> SAN --> COV
    end

    COV --> S2

    subgraph S2["Stage 2: Adaptive Router — Branches B2, B3, B4, B5 (Deterministic Code)"]
        B2{"B2: Conditional Dasha Count — checked===true && applies===true && L1+L2 overlap"}
        B2 -->|"0 Apply"| W_ZERO["0-Cond Model A: Vim 35% + Nar 20% + Transits 18% + TP 15% + Conf 12%"]
        B2 -->|"1 Applies"| W_ONE["1-Cond Model A: Rank1 Cond 25% + Vim 20% + Nar 15% + TP 15% + Transits 15% + Conf 10%"]
        B2 -->|"2+ Apply"| W_MULTI["2+-Cond Model A: Cond1 18% + Cond2 10% + Vim 18% + Nar 14% + TP 15% + Transits 15% + Conf 10%"]

        B3{"B3: Age Tier Router (D9_MATURITY_AGE_YEARS = 36)"}
        B3 -->|"18-25"| AGE1["Launch: D1 + D24 + Soft D9 (0.20x)"]
        B3 -->|"26-35"| AGE2["Ascent: D1 + D10 + Ramped D9 (0.30 + 0.50*(age-26)/9)"]
        B3 -->|"36-55"| AGE3["Maturity: Full D1 + D9 + D10 Mutual Confirmation"]
        B3 -->|"56+"| AGE4["Legacy: D1+D9+D10 + 2H/11H Preservation + Strict Vitality Gate"]

        B4["B4: 12-Lagna Dynamic Map + Step 3a + 5 Avasthas + 5-Ref Axis (Normal 40/60 vs Empty-10H/Mrita 25/25/20/15/15)"]
        B5{"B5: Blind Career Archetype Auto-Router"}
        B5 -->|"Artha 2-6-10"| ARCH1["1. Salaried Executive — (a) Promo % / (b) Switch % / (c) Outreach vs Offer"]
        B5 -->|"Kama 3-7-11 / 7H"| ARCH2["2. Founder / Partnered — (a) Revenue/Deal % / (b) Pivot % / (c) Pitch vs Sign"]
        B5 -->|"1H/5H/8H/12H"| ARCH3["3. Independent / Creator — (a) Retainer % / (b) Platform Switch % / (c) Lead vs Lock"]
        B5 -->|"Su/Ju + D24"| ARCH4["4. Public / Institutional — (a) Tenure/Grant % / (b) Posting % / (c) Apply vs Award"]
        B5 -->|">=2 Circuits"| ARCH5["5. Hybrid Multi-Track — Score Primary Track 1 & Secondary Track 2 Separately"]
    end

    W_ZERO & W_ONE & W_MULTI & AGE1 & AGE2 & AGE3 & AGE4 & B4 & ARCH1 & ARCH2 & ARCH3 & ARCH4 & ARCH5 --> S3

    subgraph S3["Stage 3: 5x Parallel Analytical Fan-Out (Cached Per Window)"]
        A1["3A: career.natal_architect — 4-School + 5-Ref + Step 3a + 5 Avasthas + Rule 0 Tracks"]
        A2["3B: career.dasha_charter — selectCharterMahadasha + 9x9 Matrix + Active L1-L4"]
        A3["3C: career.annual_return — runningTithiPravesha + Dual-VP Raw Tajaka + 36 Sahams + Mudda x Patyayini"]
        A4["3D: career.transit_calendar — Daily 9-Planet + Monthly DT Join + Eclipses/Stations + Saham +-3 deg"]
        A5["3E: B7 Vitality, Runway & Hurricane Gate — 6/8 + Shoola + K64M/K64L/KD22/BB + 2L"]
    end

    A1 & A2 & A3 & A4 & A5 --> S4

    subgraph S4["Stage 4 & 4.5: Dual-Model Scoring + Ensemble Arbiter (B6)"]
        M_A["4A: Model A Scorer (100-pt + Rank 3 0.25..1.25x + 3-Method Gate + Rank3>Rank5 Override)"]
        M_B["4B: Model B Scorer (25/25/20/20/10 + Clean Kamboola +20..+30% / Radda -25..-35% / Manahoo -20..-30%)"]
        ARB["4.5: career.ensemble_arbiter — Per-Bucket 0.55/0.45 (VP stored) vs 0.65/0.35 (VP tajaka NOT STORED) -> 6 Verdicts"]
        M_A & M_B --> ARB
    end

    ARB --> S5

    subgraph S5["Stage 5: Granular Playbook & Output Assembly"]
        OUT1["Mon-Sun Week Splitter (W01..W57 / W01..W53) + L4: N/A Cutoff + Day-Level Inflections"]
        OUT2["Mode-Separated Action Calendar (outreach_interview / offer_sign_join / hold_caution / prep_audit)"]
        OUT3["4-Tier Guna Playbook + Hurricane Shelter-in-Place + UnifiedAdaptiveCareerOutput"]
        OUT1 --> OUT2 --> OUT3
    end

    OUT3 --> S6

    subgraph S6["Stage 6: 2x Parallel Blind QA Firewall"]
        Q1["Gate 1 (career.blind_gate_verifier): G1-1..G1-7 Continuity, Bounds, Purity, Blindness, Withholding"]
        Q2["Gate 2 (Adversarial Challenger): E1..E4 Spot-Check >=15 Claims vs Raw AstroBundle"]
    end

    Q1 & Q2 --> FINAL["Verified Unified Adaptive Blind Career Reading"]
```

---

## 3. Stage 0: Fail-Closed Mandatory Preflight (`M1`–`M8`) & Request Contract

Stage 0 MUST validate all request parameters and database prerequisites **before** running any analytical worker or LLM synthesis. If any mandatory requirement is missing or not ready, fail closed with `MissingMandatoryDataError` naming the exact error code and missing keys — never guess, interpolate, or fall back to Node-computed astrology.

### 3.1 Mandatory Request Parameters

| Parameter | Type | Validation Rule | Why Mandatory |
|---|---|---|---|
| `kundli_id` | UUID string | Exists in `kundlis` with `queue_status === 'completed'`, `facts_status === 'ready'`, `digest_status === 'ready'` | Primary key scoping all stored astronomical rows. |
| `birth_timestamp_and_tz` | ISO date + time + UTC offset (from `kundlis.biodata`) | Non-null exact birth date, time (to minute), and timezone offset | Computes exact chronological `age_years` at `as_of_date` for Branch `B3` (`D9_MATURITY_AGE_YEARS = 36`) and Branch `B1` rounding check. |
| `as_of_date` | `YYYY-MM-DD` | Valid calendar date | Anchors active dasha slice, `runningTithiPravesha`, and current Solar Return year `VP(Y)`. |
| `horizon` | `{ from: YYYY-MM-DD, to: YYYY-MM-DD }` | `from <= to`; for forecast modes spans requested start through end (inclusive) | Bounds `kundli_activation`, `annual.*`, and transit queries; defines canonical week count (`W01..W57` for `396`d, `W01..W53` for `366`d). |
| `granularity` | `'weekly' \| 'daily_inflections' \| 'monthly'` | Explicit enum (canonical unified default: `'weekly'` + day-level inflections) | Determines whether `step='day'` daily transit overlays are mandatory. |
| `mode` | `'blind' \| 'calibrated'` | Explicit enum (default `'blind'` for QA/benchmarking) | Enforces strict exclusion of biographical DB tables and non-`09` repo paths when `'blind'`. |

### 3.2 Mandatory Stored Database Gates (`M1`–`M8`, Common to Every Run)

| Gate | DB Table | Exact Required Rows / Fields | Fail-Closed Error Code |
|---|---|---|---|
| **M1** | `kundlis` | Chart columns ONLY (`select`: `id`, `biodata`, `d1`, `d9`, `d10`, `charakaraka`): Lagna sign/degree, 9 planet longitudes/signs/houses, `AK`/`AmK`..`DK` | `ERR_MISSING_CORE_VARGAS` |
| **M2** | `kundli_digest` (`section='house'`) | `D1` houses `1..12` (`lord`, `coLord`, `occupants`, `aspectedGraha`, `aspectedRasi`, `argala`, `sav`, `class`, `cuspStar`) + `D9` houses `1..12` + `D10` houses `1..12` | `ERR_MISSING_HOUSE_CARDS` |
| **M3** | `kundli_digest` (`section='planet'`) | `D1`, `D9`, `D10` cards for all 9 grahas (`dignity`, `retro`, `combust`, `sunProximity`, `avasthas`, `avasthaMultipliers`, `dispositor`, `chain`, `starLord`, `starChain`, `owns`, `dashaCharter`) | `ERR_MISSING_PLANET_CARDS` |
| **M4** | `kundli_digest` (`section='point'` & `'star'`) | `D1.AL`, `D1.A10`, `D1.A11`, `D1.A6`, `D1.A8`, `D1.UL`, `D1.AK`, `D1.AmK`, `D1.BB`, `D1.K64M`, `D1.K64L`, `D1.KD22`, `D1.badhaka`, `starProfile.pendingKarmaHouses`, `Yogi`/`Sahayogi`/`Avayogi` | `ERR_MISSING_POINTS_OR_STAR` |
| **M5** | `kundli_data` (`data_type='dasha.applicable'`) | Conditional dasha applicability array (`type`, `checked`, `applies`) | `ERR_MISSING_CONDITIONAL_VERDICT` |
| **M6** | `kundli_activation` | At least **2 independent timing families** overlapping `horizon` at minimum `L1 + L2` (baseline: `vimsottari` + `narayana` + any conditional system where `checked === true && applies === true`) | `ERR_INSUFFICIENT_TIMING_CLOCKS` |
| **M7** | `kundli_data` (`ashtakavarga`) | `BAV` per planet (`Su..Sa`) and `SAV` across `12` signs | `ERR_MISSING_ASHTAKAVARGA` |
| **M8** | `kundli_transit_overlays` OR `transit_snapshots` | Slow-planet (`Sa`, `Ju`, `Ra`, `Ke`) sign transits & natal contacts across `horizon` + `double_transit` windows (`step='month'` + `transit_snapshots`) | `ERR_MISSING_SLOW_TRANSITS` |

### 3.3 Mandatory Add-On Gates (Daily Granularity & Model B Tajaka)

- **Daily / Weekly Micro-Resolution (`granularity = 'weekly' | 'daily_inflections'`):** Requires `step='day'` 9-planet `kundli_transit_overlays` (`kind='range'`) or `transit_instants` covering every calendar day of `horizon`.
- **Model B Tajaka Varshaphala:** Requires `kundli_data` rows for `annual.varsha` (`D1` + `D10` minimum), `annual.sahams`, `annual.mudda` (`L1/L2`), and `annual.patyayini` (`L1/L2`) for **every Solar Return year overlapping `horizon`** (`VP(Y)` and `VP(Y+1)`), plus raw `annual.tajaka` for at least the primary active Solar Return year (`VP(Y)`).
- **TP Annual Context:** Requires `annual.tithi_pravesha` + `tithi_ashtottari` (or stored TP year dasha) for every Tithi Pravesha year overlapping `horizon` (`TP(Y)` and `TP(Y+1)`).

### 3.4 Optional Layers & Strict Zero-Estimation Law

When absent, the pipeline MUST NOT fail and MUST NOT compute, estimate, or extrapolate missing values in Node or LLM prose. Log `NOT STORED` in `CoverageInventory` and carry explicit disclosures into the report:
- `L4` (Sookshma) sub-periods past `deep_to` -> render `L4: N/A` for every week after the last stored `L4` interval; rely on `L3` + `TP L2` + daily transits.
- `annual.tajaka[year+1]` -> log `NOT STORED` for next-year `Muntha`, `Varshesha`, and Tajaka Yogas; use only stored `annual.varsha[year+1]` flags (`year_lord_retrograde`, `year_lord_combust`, `year_lord_motion_state`), `annual.sahams[year+1]`, `Mudda`, and `Patyayini`.
- Annual `Panchavargiya Bala` & `Pancha Adhikaris` -> log `NOT STORED`; cite stored Varsha `cheshta_bala` & `dignities` + natal `strength.harsha[]` (strictly labeled natal reference).
- `TP yearLord` & `TP muntha` when `null` -> disclose `yearLord: null / muntha: null`; evaluate TP via `D1/D9/D10` placements, combustions, and `tithi_ashtottari` `L1/L2`.
- `Gochara Vedha`, `Kakshya`, `Murti`, `D10 Devatas`, fast-planet precomputed contacts -> log `NOT STORED` when absent; never derive in Node.
- `Kalachakra Dasha` -> `L1` macro backdrop only (`L2+` absent & withheld).
- Higher optional vargas (`D2`, `D4`, `D7`, `D11`, `D12`, `D24`, `D30`, `D60`) -> enrich when stored in `kundli_digest` / `kundli_data`, else log `NOT STORED`.

---

## 4. Stage 1: Blind Data Extractor, Raw Bypass & Hygiene Sanitizer

### 4.1 Allowed vs. Forbidden Sources (`mode === 'blind'`)

- **Allowed DB Tables ONLY (9 tables, read-only Prisma `findUnique` / `findMany` / `findFirst` / `count`):**
  1. `kundlis` (**chart columns ONLY** via explicit Prisma `select`: `{ id: true, biodata: true, d1: true, d9: true, d10: true, charakaraka: true }` — NEVER select PII, account, email, phone, or user columns)
  2. `kundli_data`
  3. `kundli_facts`
  4. `kundli_digest`
  5. `kundli_activation`
  6. `kundli_transit_overlays`
  7. `transit_snapshots`
  8. `transit_instants`
  9. `transit_range_skies`
- **Forbidden DB Tables (17 tables — 0 queries permitted):**
  `auth`, `person_facts`, `life_events`, `chats`, `messages`, `chat_logs`, `reading_runs`, `reading_agent_responses`, `reading_dossiers`, `reading_findings_cache`, `area_builds`, `technique_outputs`, `timeline_matches`, `timeline_calibration`, `user_generated_content`, `benchmark_charts`, `benchmark_events`.
- **Forbidden Repository Paths (`mode === 'blind'` — 0 reads/searches permitted):**
  `.agents/skills/multi-school-jyotish-reading/SKILL.md`, all other `docs/` (`00`–`08`, `reading-engine/`, etc.), `logs/`, `scratchpad/`, `evals/`, `tests/`, `.git/` history, and any prior reading files. Only this `09` spec and `src/lib/prisma.ts` may be read.
- **Zero DB Writes & Zero Paid LLM API Calls:** Extractors and verifiers MUST NOT execute `create`/`update`/`delete`/`upsert`/`$executeRaw` or call Gemini, OpenAI, Anthropic, or AWS Bedrock APIs.

### 4.2 Mandatory Raw Query Bypasses & Data Integrity Rules

1. **Mandatory Raw `annual.tajaka` Bypass (`GAP-1`):**
   - `kundli_digest` (`section='annual'`, `key='VP<year>.D1'`) has a known defect that zeroes `tajakaYogas` (`present: false`, stripping planet pairs) and sets `muntha.house = null`.
   - **Rule:** NEVER trust `kundli_digest` `VP<year>.D1` `tajakaYogas` or `muntha.house`. ALWAYS query `kundli_data` directly where `data_type` matches `annual.tajaka` (`year` / `current`), `annual.varsha`, `annual.sahams`, `annual.mudda`, and `annual.patyayini`. Parse raw yoga arrays (`name`, `planet1`, `planet2`, `present`, `class`/`polarity`), `muntha` (`sign`, `house`, `lord`, `dignity`), and `varshesha` directly from `kundli_data`.
2. **Mandatory `step='month'` Double Transit Join (`GAP-6`):**
   - `kundli_transit_overlays` rows with `step='day'` leave `double_transit: []` empty.
   - **Rule:** ALWAYS join `kundli_transit_overlays` (`step='month'`) + `transit_snapshots` + `transit_range_skies` across `horizon` to capture all `double_transit` house windows (e.g., `[4, 6, 10]` or `[1, 7, 10]`).
3. **Mandatory Saham Parity Caveat Rule (`GAP-7`):**
   - When stored `annual.sahams` rows share identical degrees-in-sign or classical formulas (e.g., `Rajya === Pithri`, `Vyaapaara === Sathru`, `Karyasiddhi === Saturn + 30°`), **retain them verbatim** and attach an explicit inline caveat flag (`parity_caveat`) in both the Saham ledger and `CoverageInventory` rather than silently editing or dropping them.

### 4.3 Physical Withholding & Redaction Gate (`piece.guard.withhold_and_blind`)

Before any extracted JSON reaches Stage 2–5 reasoning, the extractor MUST recursively strip the following prohibited keys and systems:
- **Stripped Keys / Systems:** `shadbala`, `shadbalaRatio`, `shadbalaRank`, `shadbalaRupa`, `strength.shadbala`, `moola`, `dasha.moola`, `sudasa`, `dasha.sudasa`, and `kalachakra L2+` (`kalachakra` may retain `L1` macro sign only, with `L2+` explicitly stripped). *(Note: `Ishta`/`Kashta Phala` may be cited if stored separately, never `Shadbala` totals/ratios/ranks.)*
- **Withholding Disclosure Rule:** Stripped fields MUST NEVER be used in scoring or analytical claims; they may be named **only** inside the dedicated `CoverageInventory` / Withholding Ledger block.
- **Redaction & Non-Fatalism Purity Regexes:**
  ```ts
  // Internal engine identifier redaction check (must return 0 matches in user-facing prose)
  const BANNED_TOKENS = ['ra' + 'dha', 'pyj' + 'hora', 'j' + 'hora', 'aiastra_ra' + 'dha'];
  export const BANNED_RE = new RegExp(`\\b(${BANNED_TOKENS.join('|')})\\b`, 'i');

  // Non-fatalistic register check (SOUL.md §3: must return 0 matches in prose)
  export const FATALISM_RE = /\b(guaranteed|certainly|no risk)\b/i;
  ```

### 4.4 Typed `CoverageInventory` & `withheld_audit` Schema

```typescript
export interface CoverageInventoryItem {
  system: string;
  source_table:
    | 'kundlis'
    | 'kundli_data'
    | 'kundli_facts'
    | 'kundli_digest'
    | 'kundli_activation'
    | 'kundli_transit_overlays'
    | 'transit_snapshots'
    | 'transit_instants'
    | 'transit_range_skies';
  status: 'stored_complete' | 'stored_partial' | 'not_stored' | 'bypassed_digest_bug';
  stored_levels: string[];
  deep_to?: string | null; // e.g. '2027-11-30'
  missing_or_partial: string[];
  estimated: false; // MUST always be literal false
  notes: string;
}

export interface WithheldAudit {
  stripped_keys_count: number;
  withheld_systems: Array<'shadbala_totals' | 'moola' | 'sudasa' | 'kalachakra_l2_plus'>;
  prohibited_tables_queried: 0;
  allowed_tables_queried: string[];
  gap_bypasses_applied: Array<'GAP-1_raw_annual_tajaka' | 'GAP-6_month_double_transit_join' | 'GAP-7_saham_parity_caveat'>;
}
```

---

## 5. Exact Specification of the 7 Adaptive Decision Branches (`B1`–`B7`)

Every branch below is deterministic, inspectable, and zero-guesswork.

### Branch `B1` — Birth-Time Cusp Sensitivity & 3-Event Blind BTR Quiz *(P0)*

- **Astrophysical Rates (Reference Only — Read Stored Degrees, Never Recompute Charts):**
  - `D1` Lagna moves ~`1°` every `4.0 min` (`0.25°/min`).
  - `D9` Lagna moves `30°` across a `3°20'` span (~`13.3 min` per sign -> `2.25°/min`).
  - `D10` Lagna moves `30°` across a `3°00'` span (~`12.0 min` per sign -> `2.50°/min`).
- **Unified Cusp Predicate (Reconciled Across Mermaid & Prose):**
  Compute `dist(deg) = Math.min(deg, 30 - deg)` on stored `D1`, `D9`, and `D10` Lagna degrees-in-sign (`[0, 30)`), and check `is_rounded = (birth_minute % 15 === 0)` (`:00`, `:15`, `:30`, `:45`).
  Set `d10_confidence = 'CUSP_CAUTION'` if **ANY** of the following holds:
  1. `dist(D1_lagna_deg) < 1.25°` (`< 5 min` of `D1` sign boundary), **OR**
  2. `dist(D9_lagna_deg) < 2.0°` strict (`< 0.9 min` of `D9` cusp), **OR**
  3. `dist(D10_lagna_deg) < 2.5°` strict (`< 1.0 min` of `D10` cusp), **OR**
  4. `is_rounded === true` **AND** (`dist(D9_lagna_deg) < 11.25°` [`< 5 min`] **OR** `dist(D10_lagna_deg) < 12.5°` [`< 5 min`]).
  Otherwise, set `d10_confidence = 'HIGH'` and grant full `D10` & `D10`-Devata weights.
- **Action When `d10_confidence === 'CUSP_CAUTION'`:**
  1. **Halve `D10`-only weights** (`0.5×`) wherever `D10` stands alone without `D1`/`D9` confirmation, and explicitly flag any `D10`-cusp-sensitive claim.
  2. **Emit a 3-Event Blind BTR Calibration Check (`btr_3event_quiz`):**
     - Identify the **Adjacent Candidate `D10` Lagna** directly from the stored `D10` 12-house ring (zero Node sign arithmetic):
       - If `D10_lagna_deg < 15.0°`, candidate is `prev_sign = D10.h12.sign` (adjacent earlier sign).
       - If `D10_lagna_deg >= 15.0°`, candidate is `next_sign = D10.h2.sign` (adjacent later sign).
     - Compare `Base D10` against `Adjacent D10` by shifting house focus along the stored `D10` placements (`10H / 10L / 7H / 6H / 1H / 11H`): select **3 discriminating historical chart/dasha signature probes** (anchored to major stored `Vimshottari`/`Narayana` MD or AD periods after Age 22) where `10H`, `10L`, `7H`, or `6H` structural roles flip cleanly between `Base D10` and `Adjacent D10`.
     - Emit a mandatory **3-row forced-choice calibration table**:
       `| Event / Period Probe | Base D10 Signature | Adjacent D10 Signature |`

### Branch `B2` — Dynamic Conditional Dasha Router *(P0)*

- **Source:** Query `kundli_data` `dasha.applicable` AND verify stored `kundli_activation` rows overlapping `horizon`.
- **Normalized Priority Ordering & DB Spelling Aliases (All 9 Classical Systems):**

| Priority | Canonical System | Recognized DB Spelling Aliases | Classical Trigger |
|---|---|---|---|
| **1** | **Chaturaseethi Sama** (84 yr) | `chathuraaseethi_sama`, `chaturaseethi_sama` | `10L` occupies `10H` |
| **2** | **Dwisaptati Sama** (72 yr) | `dwisatpathi`, `dwisaptati_sama` | `1L` in `7H` OR `7L` in `1H` |
| **3** | **Shatabdika** (100 yr) | `sataatbika`, `shatabdika` | Vargottama Lagna |
| **4** | **Ashtottari** (108 yr) | `ashtottari` | Rahu in Kendra/Trikona from `1L` (or Paksha/day-night rule) |
| **5** | **Shodashottari** (116 yr) | `shodashottari` | Krishna Paksha Lagna in Moon Hora / Shukla Paksha in Sun Hora |
| **6** | **Dwadashottari** (112 yr) | `dwadasottari`, `dwadashottari` | Lagna in Navamsha of Venus |
| **7** | **Panchottari** (105 yr) | `panchottari` | Cancer Lagna in both `D1` and `D12` |
| **8** | **Shattrimshat Sama** (36 yr) | `shattrimsatsama`, `shattrimshat_sama` | Daytime Sun Hora / Nighttime Moon Hora |
| **9** | **Shastihayani** (60 yr) | `shastihayani` | Sun in Lagna |

- **Hard Promotion & Missing-`L2` Fallback Gate:**
  - A conditional system is eligible for Rank 1 ONLY when **BOTH** `(checked === true && applies === true)` **AND** non-empty `kundli_activation` rows (`L1 + L2` minimum) overlap `horizon`.
  - Unchecked (`applies === null`) or `applies === false` systems MUST NEVER be promoted.
  - **Missing-`L2` Fallback Rule:** If an applying conditional system lacks `L2` (or `L1`) periods inside `horizon`, do **NOT** promote it to Rank 1 — log the gap in `CoverageInventory` and fall through in priority order `1..9` to the next applying conditional system with valid `L1 + L2` overlap; if none remain, fall back to the **`0`-applying** weight profile.
- **Model A Base Weight Allocation by Qualifying Conditional Count (`N`):**
  - **`N = 0` applying:** `Vimshottari 35%` + `Narayana/D10-Nar 20%` + `Transits + SAV/BAV 18%` + `Annual TP/VP 15%` + `Confirmers (Yogini 7% + Kaala 5%) 12%` = **`100%`**.
  - **`N = 1` applying:** `Rank 1 Conditional 25%` + `Vimshottari 20%` + `Narayana 15%` + `Annual TP/VP 15%` + `Transits + SAV/BAV 15%` + `Confirmers (Yogini 6% + Kaala 4%) 10%` = **`100%`**.
  - **`N >= 2` applying:** `Conditional #1 18%` + `Conditional #2 10%` + `Vimshottari 18%` + `Narayana 14%` + `Annual TP/VP 15%` + `Transits + SAV/BAV 15%` + `Confirmers (Yogini 6% + Kaala 4%) 10%` = **`100%`**.

### Branch `B3` — Age-Tiered Varga & Horizon Router *(P0)*

- **Constant:** `D9_MATURITY_AGE_YEARS = 36` (age computed strictly from `kundlis.biodata` birth timestamp and `as_of_date`).
- **4 Age Tiers:**
  - **`18–25` (Launch):** `D1 + D24` primary; `D9` soft (`d9_weight = 0.20×`); retrospective scan `3–6 yrs`; focus on credentials, first break, skill positioning.
  - **`26–35` (Ascent):** `D1 + D10` primary; exact linear ramp **`d9_weight = 0.30 + 0.50 * (age_years - 26) / 9`** (`0.30×` at 26 up to `0.80×` at 35); retrospective scan `8–14 yrs`.
  - **`36–55` (Maturity):** Full **`D1 + D9 + D10` mutual confirmation** (`d9_weight = 1.00×`); retrospective scan `15–28 yrs`.
  - **`56+` (Legacy / Advisory):** Full `D1 + D9 + D10` (`d9_weight = 1.00×`) + elevate `2H/11H` preservation and `9H/12H` advisory/board roles, plus mandatory **Vitality Gate (`B7`)** on every switch recommendation.
- **4 Mandatory `D1 + D9` Mutual-Confirmation Verdicts (Active `>= 36`, Scaled `< 36`):**
  1. `confirmed_strong`: Strong in `D1` (own/exalted/moolatrikona/Vargottama/clean Kendra-Trikona) AND strong/Vargottama in `D9`.
  2. `d9_redeemed`: Weak/debilitated/combust/afflicted in `D1` BUT exalted, own-sign, Vargottama, or NBRY-strong in `D9` (matures strongly past Age 36).
  3. `d9_weakened`: Superficially strong in `D1` BUT debilitated/enemy-sign/afflicted in `D9` (gains erode under scrutiny or sustained pressure).
  4. `confirmed_weak`: Weak/afflicted in BOTH `D1` and `D9` (must rely on dispositor/nakshatra externalization or remedial discipline).
- **Optional Varga Enrichment:** Include `D2` (cashflow), `D4` (relocation/assets), `D7` (creative output/teams), `D11` (income scale), `D12` (lineage/roots), `D24` (domain/credentials), `D30` (crisis/stress), `D60` (root karma) **only when stored**; log `NOT STORED` in `CoverageInventory` if absent.

### Branch `B4` — 12-Lagna Functional Engine, Step 3a, 5 Avasthas & 5-Reference Axis *(P0)*

1. **Dynamic 12-Lagna Map & Dual-Lordship Conservation:** Never hardcode planet roles (`Saturn`, `Jupiter`, `Mars`, etc.). Dynamically read `HouseCard.lord` + `HouseCard.coLord` (`Scorpio = ['Ma', 'Ke']`, `Aquarius = ['Sa', 'Ra']`), `Yogakaraka` (owns both Kendra + Trikona from Lagna), `Badhaka` (`11H` movable, `9H` fixed, `7H` dual), `Maraka` (`2H/7H`), and stored `Yogi / Sahayogi / Avayogi`.
2. **Mandatory Step 3a 5-Condition Neecha Bhanga Check:** Before grading **any** planet as debilitated or weak in `D1`, `D9`, or `D10`, verify all 5 classical Neecha Bhanga conditions from stored placements:
   - (i) Dispositor of the debilitated planet occupies a Kendra from Lagna or Moon;
   - (ii) Exaltation lord of that sign occupies a Kendra from Lagna or Moon;
   - (iii) Planet that gets exalted in that debilitation sign aspects or conjoins the debilitated planet;
   - (iv) Debilitated planet is aspected by its own sign lord;
   - (v) Mutual Parivartana (sign exchange) with another planet (e.g., `D10` `Me ↔ Ve` exchange) or Vargottama status.
   If `>= 1` condition holds (especially Parivartana or Kendra dispositor), upgrade from raw debilitation to **Neecha Bhanga / NBRY** (breakthrough through friction/contrast rather than failure).
3. **5-System Planetary Avastha Effective Delivery Multiplier:**
   - Formula from stored `avasthaMultipliers` / `avasthas`:
     `effective_multiplier = Baladi (0.10..1.00) × Jagradadi (0.25..1.00)` (e.g., `Yuva × Jagrat = 1.00×`; `Mrita × Sushupta = 0.025×`), annotated with `sunProximity` (`cazimi`, `deep_combustion_sikhin`, `standard_combustion`, `free_of_sun`).
   - **Externalization Rule:** Whenever a career planet (`10L`, `1L`, `AmK`, or active dasha lord) has `effective_multiplier <= 0.15×` (`Mrita` / `Sushupta`), do **not** grade it as "zero results" — trace its delivery through its **Sign Dispositor** and **Nakshatra Lord** (`dispositor`, `chain`, `starLord`, `starChain` from `kundli_digest`).
4. **5-Reference Career Axis & Exact Specialization Weights:**
   Always compute all 5 career pivots from stored `kundli_digest` cards:
   1. `10th` from `D1` Lagna (core karma/vocation)
   2. `10th` from `Moon` (Chandra Dashama — mental/public rhythm)
   3. `10th` from `Sun` (Surya Dashama — authority/vitality)
   4. `10th` from `AL` (Arudha Dashama — visible worldly status/employer)
   5. `10th` from `Karakamsa` (`D9` AK sign — soul-level vocation)
   - **Weight Split Rule:**
     - **Normal Strong `10L` in `10H`** (`10L` occupies `D1 10H` in own/exalted sign with `effective_multiplier >= 0.50×`):
       `Lagna-10th = 40%`, `Moon-10th = 15%`, `Sun-10th = 15%`, `AL-10th = 15%`, `Karakamsa-10th = 15%`.
     - **Empty `10H` OR `Mrita 10L` (`effective_multiplier <= 0.15×`):**
       `AL-10th = 25%`, `Moon-10th = 25%`, `Karakamsa-10th = 20%`, `Sun-10th = 15%`, `10L Sign Dispositor + Nakshatra Lord = 15%`.

### Branch `B5` — Blind Career Archetype Auto-Router *(P0 — Rule 0 Anti-Sycophancy)*

Before scoring sub-questions, classify the chart's professional engine blindly across `D1`, `D9`, `D10` (`Artha 2-6-10` vs. `Kama 3-7-11` `SAV`/occupants), `D1` `6H/7H/8H/10H/11H` clusters, `AL/A6/A7/A10/A11`, `Dwisaptati`/`Chaturaseethi` applicability, and `D24`:

- **Track Detection & Hybrid Multi-Track Rule:** Count structural anchors across each circuit below (`>= 2` strong anchors = active circuit: e.g., `D10` Trikona `SAV`/occupant concentration, `D1` stellium/`10L` placement, `Arudha` linkage `AL/A6/A7/A10/A11`, or conditional dasha signature). Whenever **`>= 2` distinct circuits each hold `>= 2` strong structural anchors**, MUST trigger **`5. Hybrid Multi-Track`** and score **`Track 1 (Primary)`** and **`Track 2 (Secondary)`** in separate parallel columns — **never** blend or force a multi-track chart into a single label!

| Detected Archetype | Structural Anchor Signature | Dynamic Sub-Questions Scored `(a) / (b) / (c)` |
|---|---|---|
| **1. Salaried / Corporate Executive** | `D10` Artha Trikona (`2-6-10`) dominant; `6H` high `SAV`; `D10 7H` empty/weak; strong `10L` or `AL+A6` | **(a) Promotion / Title Elevation %** · **(b) External Job Change %** · **(c) `outreach_interview` vs. `offer_sign_join` vs. `hold_caution`** |
| **2. Founder / Partnered Business** | `D10` Kama Trikona (`3-7-11`) or `D1 7H` heavy stellium; strong `7L/11L/A7/A10`; `Dwisaptati` or `7H-10H` link | **(a) Revenue / Deal-Flow / Mandate Growth %** · **(b) Venture Pivot / Partnership Restructuring %** · **(c) Pitching/BD (`outreach_interview`) vs. Signing/Funding (`offer_sign_join`)** |
| **3. Independent Specialist / Creator** | `1H/5H/8H/12H` + `6H/8H` client pools (`7L` in `8H` or `A8` on `10H`), strong `Me/Ve/Ju/Ke` | **(a) Client/Retainer & Rate Expansion %** · **(b) Contract/Platform Switch %** · **(c) Lead-Gen (`outreach_interview`) vs. Retainer-Lock (`offer_sign_join`)** |
| **4. Public / Academic / Institutional** | `Su/Ju` strong on `1H/9H/10H`, `D24` prominent, `9L-10L` exchange | **(a) Appointment / Tenure / Grant %** · **(b) Posting / Institution Transfer %** · **(c) Submission (`outreach_interview`) vs. Award (`offer_sign_join`)** |
| **5. Hybrid Multi-Track** | **`>= 2` distinct circuits** each holding `>= 2` strong structural anchors | **Score `Track 1` `(a)/(b)` AND `Track 2` `(a)/(b)` in separate parallel columns**, unified under `(c)` Action Mode |

### Branch `B6` — Dual-Engine Parallel Convergence & Stage 4.5 Ensemble Arbiter *(P1)*

Fully specified in **Section 7 (Stage 4 & Stage 4.5)** below.

### Branch `B7` — Vitality, Liquidity & Hurricane Evacuation Gate *(P1)*

Evaluate deterministically on every high-change (`>= 60%`), `56+` age tier, or trap window:
1. **`VITALITY_CAUTION` Trigger (True if ANY holds):**
   - Active `6/8 Shadashtaka` between running MD and AD lords, **OR**
   - `Shoola` dasha activating `1H`, `6H`, or `8H`, **OR**
   - Slow-planet transit (`Sa, Ju, Ra, Ke`) within `<= 1.5°` of natal `K64M`, `K64L`, `KD22`, or `BB` (`Bhrigu Bindu`), **OR**
   - `1L`, `6L`, or `8L` severely afflicted/combust/debilitated (without Step 3a cancellation) in `D1` or `D30` (when `D30` is stored).
2. **`LIQUIDITY_BUFFER_REQUIRED` Trigger (True if ANY holds):**
   - `2L` placed in `6H`, `8H`, or `12H`, OR `2L` in `Mrita` avastha (`effective_multiplier <= 0.15×`), **OR**
   - Active `8H` or `12H` AD dominance during transition, **OR**
   - `Artha` or `Laabha` Saham afflicted (in `6H/8H/12H` or aspected/conjunct functional malefics) while `job_change` / switch score `>= 60%`.
3. **Shelter-in-Place / Hurricane Evacuation Protocol Trigger:**
   - Fires whenever **`isShadAshtaka68 === true && (isDashaSandhi || activates12H_8H_KD22_K64M)`** OR **`ensemble_verdict === 'TIER_S_HOLD'`**.
   - Mandatory Actions: (1) Zero unhedged resignations or verbal-only exits; (2) Establish 6–12 months liquid runway 12–18 months ahead of macro Hurricane windows; (3) Lock written severance/milestone protections before signing; (4) Defer non-essential escalations until eclipse/station/`Radda` clears.

---

## 6. Stage 3 (`3A`–`3E`): Sub-Engine Analytical Contracts

1. **Stage `3A` (`career.natal_architect`):** Executes the Four-School Synthesis (`Parashara`, `Jaimini`, `Sanjay Rath`, `Lunar Astro`), `B1` cusp audit, `B3` Age-36 D9 confirmation, `B4` 5-Reference Career Axis + Step 3a + 5 Avasthas + Rasi/Nakshatra dispositor chains + `PendingKarmaHouses` + `BB/K64M/K64L/KD22`, and `B5` Archetype + Rule 0 tracks. Time-invariant (`natal` cache).
2. **Stage `3B` (`career.dasha_charter`):**
   - **`selectCharterMahadasha` Rule:** If the running `Vimshottari` MD has `>= 10` years remaining at `as_of_date`, chart it directly across all **5 Vectors** (`Occupied House/Arudhas`, `Sign Dispositor`, `Nakshatra Lord`, `Lordships/Co-Lordships/Drishti`, `Yogi/Avayogi`). If `< 10` years remain, map all remaining sub-periods as the **`Chronological Bridge`** and chart the next `>= 10`-year MD starting within `20` years across the 5 Vectors.
   - **`9×9` Antardasha Fruition Geometry (From MD):** Classify every active MD-AD pair by its stored `dashaCharter.antardasha_fruition_matrix` house distance from MD:
     - `1/5/9` (`Trikona`) = smooth fruition/support;
     - `4/7/10` (`Kendra`) = visible action/structural build;
     - `6/8 Shadashtaka` = structural friction/health/reorg shock (`is_6_8 = true`);
     - `2/12 Dwirdwadasha` = transition/spending/seat-change (`is_2_12 = true`);
     - `Dasha Sandhi` = MD closing/opening ±6 months boundary turbulence.
   - Pull stored `L1–L4` across all `B2`-selected clocks (`Conditional` if eligible, `Vimshottari`, `Narayana`, `Yogini`, `Kaala`, plus `Chara`/`Drig`/`Shoola` confirmers and `Kalachakra L1` macro backdrop only).
3. **Stage `3C` (`career.annual_return`):**
   - **`runningTithiPravesha` Rule:** Select the `TP` chart whose stored return window satisfies `tp_start <= date < tp_end` (when evaluating a horizon crossing a birthday/Tithi return, cleanly switch from `TP(Y)` to `TP(Y+1)` at the exact `tp_end` boundary!). Disclose `TP yearLord: null / muntha: null` when absent; evaluate `TP` via `D1/D9/D10` placements, combustions, and `tithi_ashtottari` `L1/L2`.
   - **Dual Solar-Return Split (`VP(Y)` -> `VP(Y+1)`):** Split `horizon` at the exact stored Solar Return timestamp (`VP(Y+1)` launch). Read `VP(Y)` from **raw `kundli_data` `annual.tajaka` (`GAP-1` bypass)**; if `annual.tajaka[Y+1]` is absent, log `NOT STORED` (`GAP-2`) and cite only `annual.varsha[Y+1]` flags, `D1/D9/D10`, `36` Sahams, `Mudda L1/L2`, and `Patyayini L1/L2`.
   - **36 Sahams Career Routing Table:**

| Saham Group | Saham Names | House / Natal Trigger Rule |
|---|---|---|
| **Rank & Authority** | `Rajya`, `Gaurava`, `Yashas`, `Punya`, `Karya Siddhi` | Strong in `1H / 9H / 10H / 11H` -> accelerates promotion, title elevation, executive sponsorship. In `8H` -> internal boardroom bottleneck. |
| **External Switch & Commerce** | `Paradesa`, `Vyaapaara`, `Asha`, `Karma`, `Laabha`, `Artha` | `Paradesa` in `10H/2H` = out-of-org/global move; `Asha` in `7H` = new employer/partner pull; `Karma`/`Laabha` in `11H/5H/8H` = comp/equity upside. |
| **Restriction / Golden Handcuffs** | `Bandhana` | `Bandhana` within **`<= 3°` of `10L` or in `10H`** -> caps passive internal promotion (`<= 50%`); signals comfort/retention trap until next `VP` shifts it. |
| **Transit Ignition Rule** | All Career Sahams | Transiting `Su, Me, Ve, Ma, Ju` passing within **`±3°`** of an active Saham during supportive `Mudda × Patyayini` upgrades that week to Peak Outreach or Peak Closing. |
| **Parity Caveat (`GAP-7`)** | Any identical-degree pair | Retain verbatim; attach inline `parity_caveat` note when two Sahams share identical degree-in-sign (e.g., `Rajya === Pithri`, `Vyaapaara === Sathru`, `Karyasiddhi === Sa + 30°`). |

4. **Stage `3D` (`career.transit_calendar`):** Daily 9-planet `step='day'` longitudes, sign ingresses, `Me Rx` spans, slow stations (`Sa`/`Ju` `±5d`), Solar/Lunar eclipses (`±7d`), `Double Transit` windows (joined from `step='month'` + `transit_snapshots` + `transit_range_skies` per `GAP-6`), `SAV/BAV` bindu thresholds (`SAV >= 28` strong, `<= 22` lean; `BAV >= 5` supportive, `<= 2` weak), `BB/K64M/KD22` slow hits (`<= 1.5°`), and optional `D10 Devatas` / `Gochara Vedha` / `Kakshya` / `Murti` (`NOT STORED` if absent).
5. **Stage `3E` (`B7` Vitality & Runway):** Evaluates `VITALITY_CAUTION`, `LIQUIDITY_BUFFER_REQUIRED`, and Hurricane Evacuation triggers across all horizon buckets.

---

## 7. Stage 4 & Stage 4.5 (`B6`): Scoring Rubrics, Ensemble Arbiter & Mode Classifier

### 7.1 Model A — 100-Point Multi-System Career Rubric

1. **Base Stack Weights:** Determined by `B2` (`0` / `1` / `2+` applying conditional dashas with valid `L1 + L2` overlap).
2. **Rank 3 Multiplicative Delivery Gate (`0.25×` to `1.25×`):** Filter active Rank 1/2 dasha votes by the lord's `D1/D9/D10` ownership, `B3` Age-36 D9 confirmation, Step 3a cancellations, `B4` 5-Avastha multiplier, `9×9` fruition (`1/5/9` or `4/7/10` boost vs `6/8` or `2/12` dampener), and combustion. (e.g., strong `1.00×` own-sign/Bhadra `10L` in `10H` -> `1.15×..1.25×`; combust `0.05×` planet without dispositor rescue -> `0.25×..0.45×`).
3. **3-Method Confirmation Gate (Hard Cap):**
   - **`High / Peak (>= 65%)`:** Requires **`>= 3` independent families** aligned (e.g., Conditional/Vimshottari + Narayana/Annual + Slow Transit/Double Transit).
   - **`2` families aligned:** Capped at **`45–60%` (`Moderate`)**.
   - **`1` family aligned:** Capped at **`<= 40%` (`Low–Moderate`)**.
4. **Rank 3 > Rank 5 Override Law:** When a Rank 1/2 active dasha lord owns `10H` and is strong (`confirmed_strong` / `>= 0.75×` across `D1+D9+D10`), a simultaneous difficult slow transit (`Sade Sati` / `Ashtama Shani`) applies a **`-10%` to `-15%` comfort/friction drag** — it **never** zeroes out advancement.
5. **Weekly Tactical Veto Modifiers (Applied to Model A):**
   - **Solar / Lunar Eclipse on career / `8H` / `2H` / `AL` axis (`±7 days`):** **`-20%` to `-30%`** on *closing/signing* (`offer_sign_join` -> `hold_caution`), even if exit/change friction rises.
   - **Mercury Retrograde (`Me Rx`):** **`-15%` to `-25%`** on *closing/signing* (paperwork/comp revision risk), while allowing warm re-engagement with prior contacts.
   - **Slow Planet Exact Station (`Sa`/`Ju` `±5 days`) or exact `BB`/`K64M` hit (`<= 1.5°`):** **`-15%`** pause on irreversible ultimatums.
6. **Differential Vector Scoring (`(a)` vs `(b)`):**
   - **(a) Internal / Primary Promotion-Rank-Revenue Vector:** Weighted toward `10H`, `9H`, `11H`, `1H`, `AL`, `A10`, `A11`, `1/5/9` & `4/7/10` AD geometry, `D10` Artha (`2-6-10`).
   - **(b) External / Switch-Pivot Vector:** Weighted toward `3H`, `6H`, `7H`, `8H`, `12H`, `A6`, `A8`, `A10` in `7H`, `6/8` or `2/12` AD push/exit geometry, `D10` `6H/7H/12H`.
   *(For `Hybrid Multi-Track`, score Track 1 and Track 2 separately using their respective anchor houses.)*

### 7.2 Model B — 100-Point Method 5 Tajaka Varshaphala Rubric

| Tajaka Layer | Weight | Scoring Signal |
|---|---|---|
| **1. Varsha Lagna + Muntha + Varshesha** *(+ `VP.D10` & `cheshta_bala`)* | **25%** | Annual career ceiling & mode (or `annual.varsha` flags + `VP.D10` when `annual.tajaka` is `NOT STORED`). |
| **2. Tajaka Yogas** *(Raw `annual.tajaka` via `GAP-1`)* | **25%** | Clean `Ithasala`/`Kamboola` deal-makers vs. `Radda`/`Manahoo`/`Easarapha` blockers. |
| **3. Career Sahams** (`36` Sahams + `GAP-7` parity flags) | **20%** | `Rajya`/`Gaurava`/`Karya Siddhi` in `1/9/10/11` vs. `Paradesa`/`Vyaapaara`/`Asha` vs. `Bandhana` near `10L`. |
| **4. Annual Dashas (`Mudda L1/L2` × `Patyayini L1/L2`)** | **20%** | 1–3 week execution spikes when **both** Mudda and Patyayini activate the same planet or career circuit. |
| **5. Daily Transits Over Varsha/Saham Degrees (`±3°`) + DT** | **10%** | Exact weekly ignition when `Su/Me/Ve/Ma/Ju` cross active Saham degrees or `Double Transit` lands. |

**Exact Model B Tajaka Modifiers & Vetoes:**
- **Clean `Ithasala + Kamboola`** (zero `Radda`/`Manahoo`/`Easarapha` taint, led by `Mudda` or `Patyayini`): **`+20%` to `+30%`**.
- **`Ithasala` tainted by `Radda`** (simultaneous active `Mudda × Patyayini` pair): **`-25%` to `-35%` Hard Veto** (blocked/rescinded first-pass deal).
- **`Poorna Ithasala` tainted by `Manahoo`**: **`-20%` to `-30%`** on internal closure (reorg/boardroom snag).
- **Triple Trap (`Radda + Manahoo + Duhphali Kutta`)**: **`-35%` to `-40%` Hard Veto** (strict `hold_caution`).
- **`Easarapha` (Separating Pair)**: **`-10%`** on stale/legacy internal threads.
- **`Bandhana Saham <= 3°` of `10L`**: Caps passive internal promotion **(a) `<= 50%`** (golden handcuffs warning).

### 7.3 Stage 4.5 `career.ensemble_arbiter` — Per-Bucket Fusion, 6 Verdicts & Mode Classifier

1. **Per-Bucket / Per-Solar-Return-Year Fusion Formula:**
   Evaluate **each time bucket independently** based on whether its active Solar Return year has stored `annual.tajaka`:
   - **Inside a Solar Return year WITH stored `annual.tajaka` (`VP(Y)`):**
     `fused_mid = 0.55 * Model_A_mid + 0.45 * Model_B_mid`
   - **Inside a Solar Return year where `annual.tajaka` is `NOT STORED` (`VP(Y+1)`):**
     `fused_mid = 0.65 * Model_A_mid + 0.35 * Model_B_mid` *(reduces Model B weight because `Muntha`/`Varshesha`/Tajaka Yogas are absent — never extrapolated)*

2. **6 Exhaustive Ensemble Verdict States (Mutually Exclusive, Ordered Evaluation):**

| Priority | Verdict State | Exact Trigger Predicate | Operational Meaning |
|---|---|---|---|
| **1** | **`TIER_S_HOLD`** | Model A has active Eclipse (`±7d`) / `Me Rx` peak / `Sa` station (`±5d`) / `6-8` shock **AND** Model B has active `Radda` / `Manahoo` / Triple-Trap veto (or `Triple Trap -35..-40%` alone) | **Unanimous Hard Hold / Shelter-in-Place:** Mandatory do-not-sign, do-not-resign, zero ultimatums. |
| **2** | **`TIER_S_PEAK`** | **`Model A >= 65%`** *(with `>= 3` aligned families)* **AND** **`Model B >= 60%`** **AND** **zero** `Radda` / `Manahoo` / Eclipse veto | **Unanimous Consensus Peak:** Highest-confidence closing, signing, promotion push, or launch window. |
| **3** | **`DIVERGENT_DEAL_FRICTION`** | **`Model A >= 65%`** **AND** Model B carries active `Radda` / `Manahoo` / `Bandhana` veto | **Structural Demand with First-Pass Deal Friction:** Demand is real, but first-pass offers hit budget/terms friction — build a 2-week negotiation buffer; never quit on verbal promises. |
| **4** | **`DIVERGENT_TACTICAL_BREAKOUT`** | **`Model B >= 60%`** *(clean, zero `Radda`/`Manahoo`)* **AND** **`Model A < 55%`** | **Tactical Breakout Inside Macro Grind:** Narrow clean closing window inside a heavy macro period; execute decisively with written protections. |
| **5** | **`ALIGNED_MODERATE`** | Not `1..4`, AND (`fused_mid >= 40%` OR (`Model A >= 40%` && `Model B >= 40%`)) | **Constructive / Tactical Build:** Pipeline building, interviews, quiet positioning, or steady delivery. |
| **6** | **`ALIGNED_LOW`** | All remaining buckets (`Model A < 40%` and `Model B < 55%`, or `fused_mid < 40%`) | **Consolidation / Quiet Prep:** Audit, skill depth, documentation; avoid forced transitions. |

3. **TP/VP Reset Timing-Offset Tie-Breaker:**
   When `TP(Y+1)` or `Narayana` shifts cleanly earlier than `VP(Y+1)` while `VP(Y+1)` opens with a short post-return `Mudda` malefic/ketu reset (e.g., a 14–21 day `Mudda Ketu` reset), classify the overlap as **`TP/VP Timing-Offset Split`**: permit **`outreach_interview`** immediately under Model A momentum while deferring **`offer_sign_join`** until the short `Mudda` reset hands off to a benefic `Mudda × Patyayini` span.

4. **Strict Mode Classifier (`action_mode`):**
   - **`hold_caution`:** `ensemble_verdict === 'TIER_S_HOLD'`, OR active Eclipse (`±5d`), OR `Me Rx` peak on closing, OR `Sa`/`Ju` station on `BB/K64M`, OR active `Radda` Triple Trap.
   - **`offer_sign_join`:** `ensemble_verdict === 'TIER_S_PEAK'` OR `DIVERGENT_TACTICAL_BREAKOUT`, **AND** zero active `Me Rx`, zero active Eclipse (`±5d`), and zero unmitigated `Radda` Triple Trap.
   - **`outreach_interview`:** `3H/6H/7H` clocks or `Me`/`Ma` direct transit active (`Model A >= 45%` or `Saham ±3°` outreach hit), including `DIVERGENT_DEAL_FRICTION` pipeline building and `TP/VP Timing-Offset` pre-closing outreach (or warm re-engage only during mild `Me Rx`).
   - **`prep_audit`:** All `ALIGNED_LOW` or low-moderate consolidation weeks (`fused_mid < 45%`) without acute hold triggers.

---

## 8. Stage 5: Granularity, Canonical Week Splitter, 4-Tier Playbook & Output Schema

### 8.1 Canonical Mon–Sun Week Splitter (`W01..W57` / `W01..W53`)

Guarantees 100% deterministic calendar continuity with zero day gaps and zero overlapping days for any `{ from, to }` horizon:
- **`W01`:** `horizon.from` through the first Sunday `>= horizon.from` (`1..7` days; e.g., `2026-12-01` Tue -> `2026-12-06` Sun = `6` days).
- **`W02 .. W(n-1)`:** Exact contiguous `Monday–Sunday` 7-day blocks while `monday + 6 days <= horizon.to` (or stop before final tail when remaining days `<= 7`).
- **`Wn`:** Closing tail from the day after `W(n-1).to` through `horizon.to` (`1..7` days; annotated with an internal day-level split if a major station, eclipse, or dasha turn falls inside `Wn`).
- **Canonical Reference Counts Verified:**
  - `2026-12-01` .. `2027-12-31` (`396` days inclusive) = `W01` (`6`d) + `W02..W56` (`55 × 7`d = `385`d) + `W57` (`Dec 27–31`, `5`d) -> **`W01..W57` (`396` days, zero gaps)**.
  - `2026-12-01` .. `2027-12-01` (`366` days inclusive) = `W01` (`6`d) + `W02..W52` (`51 × 7`d = `357`d) + `W53` (`Nov 29–Dec 1`, `3`d) -> **`W01..W53` (`366` days, zero gaps)**.
- **`L4` Horizon Boundary Law:** Inspect `deep_to` across stored dasha trees. For every week whose span extends past the last stored `L4` end date, the week's `L4` slot MUST display **`L4: N/A`** and rely strictly on `L3` + `TP L2` + `Mudda/Patyayini` + daily transits. Zero extrapolation.
- **Day-Level Inflection Micro-Drilldowns:** For every `TIER_S_PEAK`, `TIER_S_HOLD`, `DIVERGENT_*`, and major sign/dasha transition, emit exact 1–3 day timing windows citing stored `L4` (where stored), daily longitudes, stations, eclipses, and `Mudda × Patyayini` / Saham `±3°` hits.

### 8.2 Non-Fatalistic 4-Tier Guna Behavioral Playbook

Every structural bottleneck, `Radda` trap, `6/8` period, or Hurricane window MUST be framed across 4 actionable behavioral tiers — never deterministic doom (`FATALISM_RE` = 0 matches):
1. **Sattvic Tier (Highest Alignment):** Truthful documentation, calm leverage, mentor/sponsor alignment, disciplined timing around eclipses/stations, proactive 12-month liquidity buffering.
2. **Rajasic Tier (High-Drive / Calculated Push):** Structured outreach during `outreach_interview` windows, written term-sheets, parallel optionality during `DIVERGENT_DEAL_FRICTION`, decisive execution inside `TIER_S_PEAK`.
3. **Mediocre Tier (Reactive Drift):** Chasing unconfirmed verbal promises during `Radda`/`Me Rx`, over-indexing on office friction during `8H`/`6-8` periods, delaying pipeline prep until `TIER_S_HOLD`.
4. **Baseline Floor (Guardrail Minimum):** Zero unhedged resignations during `TIER_S_HOLD` / eclipses, mandatory written confirmation of comp/scope, maintaining `VITALITY_CAUTION` rest and `LIQUIDITY_BUFFER_REQUIRED` reserves.

### 8.3 Canonical Output Schema (`UnifiedAdaptiveCareerOutput`)

```typescript
export interface UnifiedAdaptiveCareerOutput {
  meta: {
    schema_version: 'career_blind_unified.v1';
    technique_id: 'career.unified_adaptive_blind_engine';
    kundli_id: string;
    as_of_date: string;
    horizon: { from: string; to: string; total_days: number; week_count: number };
    granularity: 'weekly' | 'daily_inflections' | 'monthly';
    mode: 'blind' | 'calibrated';
    age_years: number;
    d9_maturity_active: boolean;
  };
  adaptive_branch_trace: {
    b1_cusp_confidence: 'HIGH' | 'CUSP_CAUTION';
    b1_cusp_distances_deg: { d1: number; d9: number; d10: number; birth_minute_rounded: boolean };
    b2_conditional_dashas: { qualifying: string[]; rejected_or_missing_l2: string[]; weight_profile: '0_cond' | '1_cond' | '2plus_cond' };
    b3_age_tier: { tier: '18-25' | '26-35' | '36-55' | '56+'; d9_weight: number; d1_d9_d10_verdicts: Record<string, 'confirmed_strong' | 'd9_redeemed' | 'd9_weakened' | 'confirmed_weak'> };
    b4_axis_mode: 'strong_10l_in_10h_40_60' | 'empty_10h_or_mrita_10l_5ref';
    b5_archetype: { primary: string; secondary?: string; is_hybrid_multi_track: boolean; tracks: Array<{ id: string; label: string; evidence_keys: string[] }> };
    b6_ensemble_active: true;
    b7_vitality_flags: Array<'VITALITY_CAUTION' | 'LIQUIDITY_BUFFER_REQUIRED' | 'HURRICANE_EVACUATION_PROTOCOL'>;
  };
  btr_3event_quiz: Array<{
    probe_id: string;
    period_window: string;
    base_d10_signature: string;
    adjacent_d10_signature: string;
  }> | null; // Required when b1_cusp_confidence === 'CUSP_CAUTION', else null
  coverage_and_withholding: {
    coverage_inventory: CoverageInventoryItem[];
    withheld_audit: WithheldAudit;
  };
  natal_architecture_ref: {
    headline_archetype: string;
    five_ref_weights: Record<string, number>;
    avastha_highlights: Array<{ planet: string; baladi: string; jagradadi: string; effective_multiplier: number; sun_proximity: string; externalizes_via?: string }>;
    step3a_cancellations: Array<{ varga: string; planet: string; conditions_met: string[]; upgraded_status: string }>;
  };
  headline_verdicts: {
    track1: { promotion_or_growth_band: [number, number]; switch_or_pivot_band: [number, number]; summary: string };
    track2?: { promotion_or_growth_band: [number, number]; switch_or_pivot_band: [number, number]; summary: string };
    action_calendar: {
      offer_sign_join_windows: Array<{ from: string; to: string; verdict: string }>;
      outreach_interview_windows: Array<{ from: string; to: string; verdict: string }>;
      hold_do_not_sign_windows: Array<{ from: string; to: string; verdict: string }>;
    };
  };
  weekly_buckets: Array<{
    week_id: string; // e.g. 'W01'..'W57' or 'W01'..'W53'
    from: string;
    to: string;
    days: number;
    active_solar_return_year: number;
    tajaka_stored_for_year: boolean;
    l4_status: 'stored' | 'L4: N/A';
    active_model_a_clocks: Record<string, string>;
    active_model_b_clocks: { mudda: string; patyayini: string; saham_ignitions: string[]; tajaka_flags: string[] };
    key_sky_events: string[];
    model_a_score: { a_band: [number, number]; b_band: [number, number]; mid: number; confirming_families: number };
    model_b_score: { a_band: [number, number]; b_band: [number, number]; mid: number; veto_delta: number };
    ensemble_fused_mid: number;
    ensemble_verdict:
      | 'TIER_S_PEAK'
      | 'TIER_S_HOLD'
      | 'DIVERGENT_TACTICAL_BREAKOUT'
      | 'DIVERGENT_DEAL_FRICTION'
      | 'ALIGNED_MODERATE'
      | 'ALIGNED_LOW';
    vitality_flags: string[];
    action_mode: 'outreach_interview' | 'offer_sign_join' | 'hold_caution' | 'prep_audit';
    evidence_keys: string[];
    rationale: string;
  }>;
  day_level_inflections: Array<{
    cluster_id: string;
    from: string;
    to: string;
    ensemble_verdict: string;
    day_windows: Array<{ from: string; to: string; trigger: string; action_mode: string }>;
    narrative: string;
    evidence_keys: string[];
  }>;
  behavioral_playbook: {
    sattvic: string[];
    rajasic: string[];
    mediocre: string[];
    baseline_floor: string[];
    hurricane_protocol: string[];
  };
  qa_attestation: {
    gate1_checks: Array<{ id: 'G1-1' | 'G1-2' | 'G1-3' | 'G1-4' | 'G1-5' | 'G1-6' | 'G1-7'; pass: boolean; detail: string }>;
    gate2_checks: Array<{ id: 'E1' | 'E2' | 'E3' | 'E4'; pass: boolean; spot_checks: number; discrepancies: number; detail: string }>;
    overall_verdict: 'PASS' | 'FAIL_REQUIRES_PATCH';
  };
}
```

---

## 9. Stage 6: Gate 1 & Gate 2 Blind QA Firewalls

No blind reading may be finalized until **both Gate 1 (Deterministic Automated Script) and Gate 2 (Independent Blind Adversarial Empirical Challenger)** return `PASS` with `0` discrepancies.

### 9.1 Gate 1 Deterministic Check Table (`G1-1`..`G1-7`)

| Check ID | Assertion | Failure Trigger |
|---|---|---|
| **`G1-1`** | **Bundle & Schema Integrity** | Missing required JSON/Markdown sections, mismatched `kundli_id`, missing `adaptive_branch_trace` (`b1..b7`), missing `btr_3event_quiz` when `B1 = CUSP_CAUTION`, or `prohibited_tables_queried > 0`. |
| **`G1-2`** | **Calendar & Week Continuity** | Missing or overlapping calendar days (`W01..W57` = `396`d for Dec 1 `2026`–Dec 31 `2027`; `W01..W53` = `366`d for Dec 1 `2026`–Dec 1 `2027`), or missing `(a)` / `(b)` / `(c)` fields on any row. |
| **`G1-3`** | **Probability Band & Fusion Sanity** | Any band outside `[0, 100]`, inverted range (`low > high`), Model A `>= 65%` without `>= 3` confirming families, or `ensemble_fused_mid` deviating from `0.55*A + 0.45*B` (VP stored) / `0.65*A + 0.35*B` (VP `NOT STORED`). |
| **`G1-4`** | **Coverage & Zero-Estimation Disclosure** | Any missing layer (`L4` past `deep_to` without `L4: N/A`, missing `annual.tajaka[year+1]` not marked `NOT STORED`, `TP yearLord/muntha: null` omitted, or `GAP-1` bypassed improperly). |
| **`G1-5`** | **Withholding Compliance** | Any active use of withheld `Shadbala` totals/ratios/ranks, `Moola`, `Sudasa`, or `Kalachakra L2+` in scoring or analytical prose (allowed *only* inside the explicit Withholding Ledger). |
| **`G1-6`** | **Redaction & Non-Fatalistic Purity** | `BANNED_RE` matches anywhere in output prose or `FATALISM_RE` (`guaranteed`, `certainly`, `no risk`) matches in output prose. |
| **`G1-7`** | **Read-Only & Blind Isolation** | Static audit of extraction script confirms ONLY the 9 allowed astronomical tables (with `kundlis` restricted to chart columns), zero forbidden tables, zero write delegates, zero forbidden repo reads, and zero paid LLM SDK calls. |

### 9.2 Gate 2 Adversarial Empirical Challenger (`E1`–`E4`)

Executed inside the **same blind sandbox** (reading ONLY this `09` spec, `src/lib/prisma.ts`, the 9 allowed DB tables, and the subject's sanitized `AstroBundle` — never reading `00`–`08`, `SKILL.md`, prior readings, or another subject, and making zero paid LLM API calls):

| Check ID | Empirical Audit Requirement | Pass Criterion |
|---|---|---|
| **`E1`** | **Raw `AstroBundle` Spot-Checks (`>= 15` items)** | Independently verify `>= 15` distinct claims (Lagna/planet degrees, `D1/D9/D10` signs/houses, `BAV/SAV`, `Avastha` multipliers, `L1–L4` dasha dates, `Mudda/Patyayini` dates, `Tajaka` yogas from raw `annual.tajaka`, Saham degrees, `Double Transit` & eclipse/station dates) directly against stored DB rows. | **`0` discrepancies** |
| **`E2`** | **Step 3a & `B1`–`B7` Verification** | Verify every cited Neecha Bhanga / debilitation / cancellation and every `B1`–`B7` branch trigger matches the stored placements and formulas in §5. | **`0` discrepancies** |
| **`E3`** | **3-Method Gate & Arbiter Audit** | Confirm zero `>= 65%` Model A weeks with `< 3` aligned families, and verify `TIER_S_PEAK` / `TIER_S_HOLD` / `DIVERGENT_*` labels match §7.3 predicates. | **`0` discrepancies** |
| **`E4`** | **Zero Unstored Extrapolation** | Confirm `L4: N/A` past `deep_to`, `annual.tajaka[year+1]: NOT STORED` where absent, and zero invented `Kalachakra L2` or `TP yearLord` values. | **`0` discrepancies** |
