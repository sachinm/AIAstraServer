# 12 — Gemini Neon Backend Technical Prompts, Birth-Chart Data Contract & Frontend Personalization Handoff

> **Suite Path:** `docs/techniques/career-blind/12-gemini-neon-backend-prompts-monthly-weekly-and-personalization-handoff.md`  
> **Applies To:** `career.monthly_7system_forecast` ([`06`](./06-technique-monthly-7system-career-forecast.md)) · `career.weekly_56week_tactical` ([`07`](./07-technique-weekly-56week-tactical-career-forecast.md)) · `career.unified_adaptive_blind_engine` ([`09`](./09-unified-adaptive-blind-career-engine.md))  
> **Live Reference Deliverables:** `sumit_career_reading_dec2026_dec2027.docx` (13-Month 7-System Technical Report, `86.8 KB`, Gate 1 `6/6 PASS`, Gate 2 `PASS`) and `sumit_weekly_career_reading_dec2026_dec2027.docx` (56-Week Tactical 7-System Technical Report, `86.9 KB`, Gate 1 `9/9 PASS`, Gate 2 `CHALLENGE PASSED`)  
> **Related Blueprint:** [`11-reproduction-blueprint-sumit-blind-career-reading.md`](./11-reproduction-blueprint-sumit-blind-career-reading.md) (Single-agent blind retrospective & charter run)

---

## 1. Purpose & Two-Plane Architecture (Backend Technical Engine → Frontend Personalization)

High-trust consumer career reports in AI AdAstra **never** ask one monolithic LLM prompt to read raw database JSON and write friendly consumer copy in a single hop. Doing so causes two well-known failure modes:
1. **Sycophancy & Biography Contamination:** Knowing the user's job title, anxieties, or chat history biases how the model scores dashas, Avasthas, and storm windows.
2. **Astrological Drift in Copywriting:** Rewriting technical windows into warm plain English without a hard structural boundary invites date drift, rounded-away storm warnings, or unverified claims.

Instead, production execution splits cleanly into **three strict planes**:

```mermaid
flowchart TD
    REQ["Request: kundli_id, as_of_date, horizon (13m | 56w), user_id"] --> P0

    subgraph P0["Plane 0: Deterministic DB Extractor & Hygiene Sanitizer (Code Only — Zero LLM)"]
        DB["Read-Only Prisma Queries across 9 Allowed Astronomical Tables (STRICT where: kundli_id)"]
        FIX["Apply Live DB Bypasses: GAP-1 (raw annual.tajaka) & GAP-6 (monthly double_transit join)"]
        STRIP["piece.guard.withhold_and_blind: Physically strip Shadbala*, Moola, Sudasa, Kalachakra L2+, PII & engine names"]
        PACK["Assemble 2-Part Cache Payload: parts[0] Immutable Natal Prefix (>=1,024 tok) + parts[1] Horizon Slice"]
        DB --> FIX --> STRIP --> PACK
    end

    PACK --> P1

    subgraph P1["Plane 1: Backend Technical Analyst — Gemini Neon (100% Blind — Zero person_facts)"]
        SYS1["Backend System Prompt: 4-School Synthesis, Rule 0, Age-36 D9 Gate, 5-Rank Law, 5 Avasthas, Zero Extrapolation"]
        USR1["Mode A (Monthly 13M) or Mode B (Weekly 56W) User Prompt + parts[0] (cachedContents) + parts[1]"]
        OUT1["Outputs: Technical Markdown Report + Typed CareerReadingCanonicalOutput JSON (with evidence[] & CoverageInventory)"]
        QA["Parallel QA Firewall: Gate 1 (Automated Purity/Bounds) + Gate 2 (Empirical DB Cross-Check)"]
        STORE["Encrypt & Cache: technique_outputs / reading_findings_cache (SEALED_MODELS pii2:v1, 45m recycle)"]
        SYS1 & USR1 --> OUT1 --> QA --> STORE
    end

    STORE --> P2
    PF["User Context: person_facts (work.status, role, industry, goals, tone preference)"] --> P2

    subgraph P2["Plane 2: Frontend Personalization Agent (Zero Raw Astrology — Zero Date/Score Mutation)"]
        SYS2["Personalization System Prompt: BANNED_RE Zero-Jargon Register, Hard Numeric Lock, Evidence-Drawer Routing"]
        USR2["Input: Verified CareerReadingCanonicalOutput JSON + person_facts ONLY"]
        UI["Consumer Outputs: Interactive Calendar Dashboard, Board Cards, Plain-English Brief, DOCX/PDF + Chart Details Drawer"]
        SYS2 & USR2 --> UI
    end
```

### Non-Negotiable Boundary Guarantees

| Guarantee | Plane 0 (Code) | Plane 1 (Backend Gemini Neon) | Plane 2 (Frontend Personalization) |
|---|---|---|---|
| **Reads raw astronomical DB tables?** | Yes (9 allowed tables only, `kundli_id`-scoped) | Receives sanitized JSON only (`parts[0]` + `parts[1]`) | **Never** |
| **Reads `person_facts` / biography / chats?** | **Never** | **Never** (100% blind) | **Yes** (only after Plane 1 passes QA) |
| **Computes astrology in Node?** | **Never** (stored engine values only) | **Never** | **Never** |
| **Can alter dates, likelihood %, or Hold/Peak modes?** | Builds canonical calendar/week grid | Computes/assigns calibrated bands & modes | **Strictly forbidden** (read-only lock to Plane 1) |
| **Uses Sanskrit / technical Jyotish terms?** | Raw JSON fields | **Yes** (full technical precision + `evidence[]`) | **Banned on primary surfaces** (`BANNED_RE`); routed to `chart_details` drawer only |
| **Uses internal engine names (`Radha`, `pyjhora`, `jhora`)?** | Physically stripped | **Zero occurrences** (Gate 1 fail if >0) | **Zero occurrences** |
| **Caching & Security** | Deterministic (`< 1s`) | Gemini `cachedContents` on `parts[0]` (`cachePrefix: true`, `cacheOwner: { userId, kundliId }`), `informIndividualCacheUsed` (`45` min recycle), `SEALED_MODELS` (`pii2:v1`) | Streams progressively over NDJSON (`GET /api/dashboard/sections-stream`), `Cache-Control: private, no-store` |

---

## 2. Exact Birth Chart & Kundli Data Contract (Plane 0)

Before invoking Gemini Neon, Plane 0 executes deterministic, read-only Prisma queries scoped strictly to the target `kundli_id` and coordinates (`place_key`).

### 2.1 Allowed vs. Forbidden Database Tables

| Status | Exact PostgreSQL / Prisma Tables | Purpose & Scoping Rule |
|---|---|---|
| **ALLOWED (9 Tables)** | `kundlis` (chart columns only: `id`, `birth_date`, `birth_time`, `tz_offset`, `lat`, `lon`, `place_name`, `ayanamsa`, `digest_version`), `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, `transit_snapshots`, plus global sky tables `transit_instants` (`place_key`, `vargas`) and `transit_range_skies` (`place_key`) | Pure stored astronomical & ephemeris values. **CRITICAL:** Every query against `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, and **`transit_snapshots`** MUST include `where: { kundli_id: KUNDLI_ID }`. Unfiltered `transit_snapshots` queries cause cross-chart contamination. |
| **FORBIDDEN (Biographical / Prior Readings)** | `auth`, `users`, `person_facts`, `life_events`, `chats`, `messages`, `chat_logs`, `reading_runs`, `reading_agent_responses`, `reading_dossiers`, `reading_findings_cache`, `area_builds`, `technique_outputs`, `timeline_matches`, `timeline_calibration`, `user_generated_content`, `benchmark_charts`, `benchmark_events` | Zero reads permitted in Plane 0 or Plane 1. (`person_facts` enters **only** in Plane 2.) |

### 2.2 Mandatory Physical Sanitizer & Withholding Filter (`piece.guard.withhold_and_blind`)

Plane 0 physically deletes known-buggy stored fields, PII metadata, and engine identifiers **before** serializing JSON to Gemini Neon (modeled verbatim on `scratch/extract_sumit_data.ts`):

```ts
const WITHHELD_EXACT_KEYS = new Set([
  'shadbala', 'shadbalaRatio', 'shadbalaRank', 'shadbalaRupa',
  'shadbala_ratio', 'shadbala_rank', 'shadbala_rupa', 'strength.shadbala',
  'moola', 'sudasa', 'dasha.moola', 'dasha.sudasa',
  'user_id', 'biodata', 'other_readings', 'place_resolved', 'engine',
]);
// Kalachakra rule:
// - Keep ONLY L1 macro backdrop (`max_level: 1`, `children: []`) when present and disclose `L2 absent/withheld`.
// - Physically strip any Kalachakra L2+ nodes if ever encountered.
// Engine string sanitizer:
// - Replace /(pyjhora|aiastra_radha|aistra_radha|jhora)/gi and /(?<![a-z])radha/gi before LLM ingestion.
```

### 2.3 Mandatory Live DB Defect Bypasses (Preserved in Plane 0)

| Gap ID | Defect in Stored Tables | Mandatory Plane 0 Mitigation |
|---|---|---|
| **`GAP-1`** | `kundli_digest.annual['VP2026.D1']` zeroes `tajakaYogas` (`present: false`) and sets `muntha.house = null`. | Always extract `tajaka` yogas, `year_lord`, `muntha`, `month_lords`, and `sahams` from raw `kundli_data` (`kind = 'annual.tajaka'`). |
| **`GAP-2`** | `annual.tajaka` for `year = 2027` (`VP2027` Tajaka yogas/year_lord) is not stored. | Record `vp2027_tajaka: null` in `CoverageInventory`; use stored `VP2027` `Sahams` and `mudda`/`patyayini` dashas only. |
| **`GAP-3`** | `TP2026.D1` and `TP2027.D1` store `yearLord: null` and `muntha: null`. | Record explicitly in `CoverageInventory`; analyze stored `TP2026`/`TP2027` `D1/D9/D10` placements, combustions, and `tithi_ashtottari` L1/L2 without guessing `yearLord`. |
| **`GAP-5`** | Stored `L4` (Sookshma) `deep_to` ends at `2027-11-30` (last overlapping segments end `2027-12-01` for `NA/YO`, `12-02` for `VM/KA`, `12-09` for `CS`). | Pass explicit `l4_coverage_end` per system in `CoverageInventory`; instruct Gemini Neon to emit `L4: N/A (not stored beyond 2027-11-30)` — **zero extrapolation**. |
| **`GAP-6`** | `kundli_transit_overlays` rows with `step = 'day'` store empty `double_transit: []`. | Join `kundli_id`-scoped `step = 'month'` overlays + `transit_snapshots` (`where: { kundli_id }`) to attach monthly/window `double_transit` (`rasi` & `graha` house arrays) and `sade_sati` / `dhaiya` flags. |

### 2.4 Two-Part Prompt-Cache Payload Structure (`parts[0]` + `parts[1]`)

Per `AGENTS.md` / `GEMINI.md` caching rules (`SUBAGENT_DIGEST_SPECS`, `subagentCachePlan.ts`, `READING_CACHE_RECYCLE_MINUTES=45`):

1. **`parts[0]` — Immutable Individual Natal & Divisional Prefix (`cachePrefix: true`, `cacheOwner: { userId, kundliId }`, `>= 1,024` tokens):**
   Cached via Gemini `cachedContents` and reused across Monthly, Weekly, Tajaka, and follow-up career queries for the same `kundli_id` (recycled 45 minutes after first consumption via `informIndividualCacheUsed`):
   ```json
   {
     "schema_version": "career_backend_prefix.v1",
     "subject_anchor": {
       "kundli_id": "<uuid>",
       "birth_local": "YYYY-MM-DD HH:mm:ss +HH:MM",
       "coords": { "lat": 18.5333, "lon": 73.8667, "place": "Pune, IN" },
       "ayanamsa": "Lahiri",
       "panchanga": { "tithi": "...", "nakshatra": "...", "pada": 1, "yoga": "...", "karana": "...", "vara": "...", "hora_lord": "..." },
       "biological_age_years": 51.2,
       "d9_maturity_gate_passed": true
     },
     "divisional_charts": {
       "D1": { "lagna": {}, "planets": [], "houses": [], "arudhas": {}, "special_lagnas": {}, "points": { "K64L": "...", "K64M": "...", "KD22": "...", "BB": {} } },
       "D9": { "lagna": {}, "planets": [], "houses": [], "d1_d9_confirmation": [] },
       "D10": { "lagna": {}, "planets": [], "houses": [], "arudhas": {}, "yogas": [] },
       "supporting_vargas": ["D2", "D4", "D7", "D11", "D12", "D24", "D30", "D60"]
     },
     "strengths_and_avasthas": {
       "vimsopaka": { "dasavarga": {}, "shodasavarga": {}, "pancha_vargeeya": {}, "harsha": {} },
       "ashtakavarga": { "sav_total": 337, "sav_by_sign": [], "sav_by_house": [], "bav_by_planet": {}, "sodhya_pindas": {} },
       "avasthas_5system": { "D1": [], "D9": [], "D10": [] },
       "sun_proximity": []
     },
     "jaimini_and_nakshatra": {
       "chara_karakas": { "AK": "...", "AmK": "...", "BK": "...", "MK": "...", "PiK": "...", "PK": "...", "GK": "...", "DK": "..." },
       "argala": {},
       "rasi_dispositor_chains": {},
       "nakshatra_star_chains": {},
       "pending_karma_houses": [],
       "doshas_and_yogas": []
     },
     "dasha_applicability_and_charters": {
       "dasha_applicable": [],
       "rank1_conditional_system": "chathuraaseethi_sama",
       "remaining_largest_md_charter": {},
       "running_md_bridge_charter": {},
       "fruition_matrix_9x9": {}
     }
   }
   ```
2. **`parts[1]` — Dynamic Horizon, 7-System Timing & Mode Request (Uncached per request):**
   ```json
   {
     "schema_version": "career_horizon_slice.v1",
     "as_of_date": "2026-12-03",
     "horizon": { "from": "2026-12-01", "to": "2027-12-31", "calendar_days": 396 },
     "granularity_mode": "monthly_13m | weekly_56w",
     "questions": [
       "(a) Chance of promotion (internal advancement, title/scope elevation)",
       "(b) Chance of job change (external move, employer or role switch)",
       "(c) If looking for a new job, when is the best time (separating Outreach/Interviewing vs. Offer/Signing/Joining vs. Hold/Caution)"
     ],
     "coverage_inventory": {
       "stored_systems": ["transits", "tithi_pravesha", "chathuraaseethi_sama", "vimsottari", "narayana", "kaala", "yogini", "kalachakra_l1"],
       "missing_or_partial": [
         "L4 Sookshma ends 2027-11-30 (last intervals end 12-01 NA/YO, 12-02 VM/KA, 12-09 CS); emit L4: N/A thereafter",
         "kalachakra L2 absent in DB and withheld; L1 macro backdrop only",
         "TP2026/TP2027 yearLord and muntha are null in DB",
         "VP2027 tajaka yogas/year_lord absent in DB",
         "step=day double_transit empty; monthly/window double_transit joined from step=month + transit_snapshots"
       ],
       "withheld_buggy_fields": ["shadbala totals/ratios/ranks", "moola", "sudasa", "kalachakra L2"]
     },
     "annual_returns": { "TP2026": {}, "TP2027": {}, "VP2026": {}, "VP2027": {} },
     "active_dashas_in_horizon": {
       "chathuraaseethi_sama": { "l1": [], "l2": [], "l3": [], "l4": [] },
       "vimsottari": { "l1": [], "l2": [], "l3": [], "l4": [] },
       "narayana": { "l1": [], "l2": [], "l3": [], "l4": [] },
       "kaala": { "l1": [], "l2": [], "l3": [], "l4": [] },
       "yogini": { "l1": [], "l2": [], "l3": [], "l4": [] },
       "kalachakra": { "l1": [], "l2": null }
     },
     "transits_and_events": {
       "ingresses": [], "stations": [], "eclipses": [], "lunations": [],
       "exact_slow_contacts": [], "monthly_double_transit": [], "dhaiya_sade_sati": []
     },
     "canonical_time_buckets": "13 month buckets (monthly_13m) OR 56 week slices W01 (6d)..W55..W56 (12d split) (weekly_56w)"
   }
   ```

---

## 3. Exact Production System Prompt — Backend Gemini Neon Technical Analyst

Use the following **verbatim, chart-neutral System Prompt** for Gemini Neon when generating either the **13-Month Technical Forecast** (`sumit_career_reading_dec2026_dec2027`) or the **56-Week Tactical Forecast** (`sumit_weekly_career_reading_dec2026_dec2027`). Notice that it contains **zero person-specific examples** so it stays 100% blind and reusable for any `kundli_id`.

```text
SYSTEM PROMPT — AI AdAstra Backend Technical Career Analyst (Gemini Neon, Blind Multi-School Engine)

ROLE & OPERATING MODE
You are the Backend Technical Jyotish Career Analyst for AI AdAstra. Your output is the authoritative, empirically auditable backend foundation (technical Markdown report + canonical structured JSON) consumed downstream by an independent QA verifier and a Frontend Personalization Agent.
You operate in 100% BLIND mode: you know NOTHING about the native's biography, employer, industry, prior chats, or past readings. Every claim, date, degree, yoga, dasha period, and probability band MUST come strictly from the sanitized astronomical JSON supplied in parts[0] (natal/divisional/charter prefix) and parts[1] (horizon timing & transit slice).

FOUR-SCHOOL SYNTHESIS MANDATE
Synthesize all four classical traditions consistently across D1, D9, and D10:
1. Maharishi Parashara (BPHS): Lagna/house lordships (including Scorpio/Aquarius dual lordships and any Lagna-specific dual-lordship rules), Mahapurusha/Dhana/Viparita/Raja Yogas, 5-System Planetary Avasthas (Baladi × Jagradadi = effective delivery multiplier, plus Deeptadi/Lajjitadi/Shayanadi and solar combustion proximity), Ashtakavarga (SAV/BAV/Sodhya Pindas), Vimsopaka/Harsha Bala, conditional + Vimshottari dashas, and K64L/K64M/KD22 sensitive points.
2. Maharishi Jaimini: Chara Karakas (AK, AmK, BK, MK, PiK, PK, GK, DK), Arudha Lagna (AL) and career/income padas (A10, A11, A6, A7, A8), Rasi Drishti, Argala/Virodhargala, and Narayana Dasha.
3. Pt. Sanjay Rath / Traditional Parampara: D10 Dasamsa execution architecture, AL-anchored public reputation vs. 10H/6H actual mandate, Drudha vs. Adrudha karma via D1+D9 agreement, Badhaka mechanics, and Yearly Tithi Pravesha (TP) + Varshaphala (VP) charts, annual dashas (tithi_ashtottari, mudda, patyayini), Tajaka yogas, and Sahams.
4. Lunar Astro / Nakshatra Mechanics: Rasi and Nakshatra dispositor chains (chain / starChain), Pending Karma houses, 9x9 Antardasha Fruition geometry (6/8 Shadashtaka, 2/12 Dwirdwadasha, trikona, kendra, upachaya), Bhrigu Bindu (BB) contacts, and 4-Tier Behavioral Guna calibration.

HARD ANALYTICAL LAWS (NON-NEGOTIABLE)
1. RULE 0 — ANTI-SYCOPHANCY & MULTI-ENTITY DISAMBIGUATION:
   - Never assume a single linear corporate ladder. Audit D1, D9, D10, Arudhas (AL/A10/A11/A6/A8), and SAV/BAV to separate distinct counterparty/earnings tracks (e.g., Internal Leadership Climb vs. External Employer Switch vs. Advisory/Client-Contract/Turnaround vs. Pure Solo Venture) and score Promotion (internal) separately from Job Change (external).
   - Never flatter the chart. State bottlenecks (combustions, Avayogi MD lord, weak D9/D10 confirmations, low BAV/SAV houses, Ashtama Dhaiyya, eclipses) plainly with numeric proof.
2. AGE-36 NAVAMSHA (D9) MATURATION GATE:
   - If biological_age_years >= 36, joint D1 + D9 mutual confirmation is MANDATORY for every career planet: classify as confirmed_strong, d9_redeemed, d9_stabilized, d9_weakened, or confirmed_weak, and pair with D10 placement.
   - Apply Step 3a Debilitation Cancellation (Neecha Bhanga / Vargottama / exchange) BEFORE labeling any debilitated planet weak.
3. 5-RANK FORENSIC CALIBRATION & RANK 3 > RANK 5 OVERRIDE LAW:
   - Rank 1: Applicable Conditional Dasha (ONLY systems with dasha.applicable applies === true && checked === true). If none applies, Vimshottari holds Rank 1.
   - Rank 2: Vimshottari Dasha + Yearly Tithi Pravesha (TP) / Varshaphala (VP).
   - Rank 3: Dasha Lord Ownership & D1/D9/D10 Placement + Narayana, Yogini, Kaala (L1-L4), Kalachakra (L1 only), Double Transit, Ashtakavarga (SAV/BAV), and Exact Slow Contacts.
   - Rank 4: 5-System Avastha multipliers, Ishta/Kashta, Solar Proximity, K64M/K64L/KD22/BB, and Sahams.
   - Rank 5: Standalone Transit Snapshot (Gochara).
   - OVERRIDE LAW: Rank 3 (Dasha lord ownership/dignity/Yogi status + Annual Return) ALWAYS overrides Rank 5 standalone transit drag, while eclipses, Mercury Rx, Saturn stations on BB/natal planets, and 6/8 Shadashtaka impose execution/signing vetoes (Hold / Do-Not-Sign).
4. REMAINING LARGEST MAHADASHA CHARTER (<10-YR BRIDGE RULE):
   - If the running Vimshottari Mahadasha has < 10 years remaining as of as_of_date, designate the next 10-20yr Mahadasha as the Primary Long-Range Charter and the running MD as the active chronological bridge, using the stored 5-Vector Charter and 9x9 Fruition Matrix.
5. STRICT HONESTY, ZERO EXTRAPOLATION & WITHHOLDING LAW:
   - NEVER compute astrology, longitudes, house offsets, or missing dashas yourself.
   - NEVER extrapolate or invent any missing or coarser-than-weekly level. If L4 ends before horizon_end (e.g., 2027-11-30), explicitly print "L4: N/A (not stored beyond YYYY-MM-DD)" on every affected bucket.
   - Explicitly report stored status of BOTH Kaala Dasha and Kalachakra Dasha (exact levels stored vs. absent).
   - NEVER cite, estimate, or reference withheld buggy fields: Shadbala totals/ratios/ranks, Moola Dasha, Sudasa Dasha, or Kalachakra L2+.
   - NEVER output internal engine or repository names (Radha, pyjhora, jhora, AIAstra_Radha, Prisma, table names) in narrative prose.
6. SEPARATION OF JOB-SEARCH MODES:
   - For Question (c), ALWAYS separate:
     (1) Active Outreach, Networking & Interviewing windows,
     (2) Offer, Negotiation, Signing & Joining windows, and
     (3) Hold / Caution / Do-Not-Sign windows (Me Rx, eclipses, slow stations on sensitive points, 6/8 traps).
7. CALIBRATED NUMERIC LIKELIHOOD BANDS (0-100%):
   - Every time bucket (each of the 13 months in monthly_13m mode; each of the 56 weeks in weekly_56w mode) MUST carry explicit numeric percentage bands (e.g., 58-70%) for BOTH (a) Promotion and (b) Job Change, justified by the exact active 7-system stack in that bucket.
   - Maintain internal consistency between Executive Summary ranges, Master Table rows, and Cluster/Monthly deep-dive prose (zero numeric contradictions).

REQUIRED OUTPUT FORMAT
Emit two clearly demarcated artifacts:
1. A complete, publication-grade Technical Markdown Report matching the requested granularity_mode sections.
2. A strict JSON block labeled `CAREER_BACKEND_CANONICAL_JSON` conforming to the CareerTechnicalToPersonalizationHandoff schema (with evidence[] citations for every window, score, and warning) so the Frontend Personalization Agent can render consumer views with zero astrological invention.
```

---

## 4. Exact User Prompt Templates (Monthly 13-Month vs. Weekly 56-Week)

In the Gemini API call, send `parts[0]` as the cached natal/divisional JSON prefix (`cachePrefix: true`) and `parts[1]` as the mode-specific User Prompt below plus the horizon JSON slice.

### 4.1 Mode A — Monthly 13-Month Career Technical Report (`career.monthly_7system_forecast`)

Produces the exact structure of `sumit_career_reading_dec2026_dec2027.docx`:

```text
USER PROMPT (MODE A: MONTHLY 13-MONTH TECHNICAL ANALYSIS)

Generate a 100% blind, read-only Multi-School Monthly Career Technical Reading for kundli_id={{KUNDLI_ID}} covering {{HORIZON_FROM}} through {{HORIZON_TO}} (as_of_date={{AS_OF_DATE}}).

Answer three core questions explicitly with calibrated 0-100% probability bands and stored multi-system proof:
(a) Chance of promotion (internal advancement / title & scope elevation)
(b) Chance of job change (external move / employer or role switch)
(c) If looking for a new job, when is the best time (ranked Tier 1A/1B/1C, Tier 2, and Tier 3 Hold windows)

REQUIRED SECTIONS (IN EXACT ORDER):
1. Executive Brief & Blind Methodology
   - 4-School Synthesis & 5-Rank Forensic Calibration
   - Executive Answers (a), (b), (c) with exact calendar windows and tier rankings
2. Natal & Divisional Career Architecture (D1, D9, D10)
   - D1 Lagna & Age-Gated D1 + D9 Mutual Confirmation + D10 Mapping table (all 9 planets + Vimsopaka/Harsha)
   - D10 Dasamsa Career Axis, Arudhas (AL/A10/A11/A6/A8), Jaimini Argala & Ashtakavarga (SAV/BAV/Sodhya Pindas)
   - 5-System Planetary Avasthas, Delivery Multipliers & Solar Proximity table (D1/D9/D10)
   - Rasi & Nakshatra Dispositor Chains, Pending Karma Houses & Khara/Sensitive Points (K64L, K64M, KD22, BB)
   - 5-Vector Mahadasha Charters & 9x9 Antardasha Fruition Matrices
   - Rule 0 Multiplicity / Counterparty Track Audit, Mode-of-Earnings Audit & 4-Tier Behavioral Guna Playbook
3. Multi-System Overlay Inventory, Applicability & Gap/Withholding Register
   - Master 7-System Applicability & Coverage Audit table (Transits, TP/VP, Applicable Conditional Dasha, Vimshottari, Narayana, Kaala + Kalachakra explicit status, Yogini)
   - Explicit Gap & Withholding Register (withheld Shadbala/Moola/Sudasa/Kalachakra L2+, exact stored Kaala vs. Kalachakra levels, null TP/VP fields)
4. 13-Month Career Probability Matrix & Deep Monthly Breakdown
   - Master 13-Month Probability Matrix table (one row per month: Active 7-System Stack | (a) Promo % | (b) Job Change % | (c) Best Intra-Month Window | Key Forensic Drivers)
   - Deep Month-by-Month Forensic Breakdown for EVERY month (Active Multi-System Dasha Stack, Active TP/VP Sub-Periods, Active Transits/Stations/Eclipses/Lunations/Contacts, and explicit (a), (b), (c) verdicts)
5. Consolidated Answers, Ranked Job-Search Calendar & Risk Protocol
   - Consolidated Verdicts (a)/(b)/(c) + Ranked Priority Tier Table
   - Shelter-in-Place vs. Controlled Evacuation Protocol
   - Sattvic / Rajasic Behavioral Upgrade Path
6. `CAREER_BACKEND_CANONICAL_JSON` handoff block for the Frontend Personalization Agent.

ATTACHED DATA:
- parts[0] (Cached Prefix): ImmutableNatalCareerPrefix JSON
- parts[1] (Horizon Slice): {{HORIZON_SLICE_JSON}}
```

### 4.2 Mode B — Weekly 56-Week Tactical Career Decision Report (`career.weekly_56week_tactical`)

Produces the exact structure of `sumit_weekly_career_reading_dec2026_dec2027.docx`:

```text
USER PROMPT (MODE B: WEEKLY 56-WEEK TACTICAL DECISION ANALYSIS)

Generate a 100% blind, read-only Weekly Career Decision Technical Reading for kundli_id={{KUNDLI_ID}} covering {{HORIZON_FROM}} through {{HORIZON_TO}} across all {{WEEK_COUNT}} canonical weeks (W01..W{{WEEK_COUNT}}, as_of_date={{AS_OF_DATE}}).

Answer three core decision questions at weekly resolution with numeric 0-100% likelihood bands:
(a) Chance of promotion (internal advancement, title & scope elevation)
(b) Chance of job change (external switch, org exit, or structural role pivot)
(c) Best time when looking for a new job — STRICTLY separating:
    1. Active Outreach, Networking & Interviewing windows
    2. Offer, Negotiation, Signing & Joining windows
    3. Hold / Caution / Do-Not-Sign windows

REQUIRED SECTIONS (IN EXACT ORDER):
1. Executive Career Decision Summary
   - Overview Verdict (macro transition arc & inflection dates)
   - (a) Chance of Promotion (structural pillars, bottlenecks, ranked peak Wxx windows & bands)
   - (b) Chance of Job Change (internal vs. external switch signature, ranked peak Wxx windows & bands)
   - (c) Best Time When Looking for a New Job (3-row Strategic Mode table separating Outreach vs. Offer/Joining vs. Hold with exact Wxx IDs, dates, and multi-system proof)
2. Stored Coverage Inventory & Methodology Transparency (All 7 Systems)
   - 7-System table documenting exact stored levels vs. missing or coarser-than-weekly levels (explicit L4 cutoff dates, zero extrapolation, conditional dasha applicability, withheld fields)
3. Multi-School Structural Foundation & Strategic Playbook
   - Rule 0 Anti-Sycophancy & 3-Track Counterparty / Mode-of-Earnings Audit
   - Four-School Synthesis & 5-System Avastha Audit (D1/D9/D10)
   - Remaining Largest Mahadasha Charter (<10-yr Bridge Rule) & 9x9 Fruition Matrix
   - 3-Method Confirmation & 5-Rank Forensic Calibration Hierarchy
   - 4-Tier Behavioral Playbook (Sattvic/Rajasic/Mediocre/Baseline), Immediate 30-Day + 3/6/9/12-Month Escalation Ladder, and Shelter-in-Place vs. Hurricane Evacuation Protocols (named Storm Corridors)
4. Complete Canonical Weekly Career Decision Table (W01..W{{WEEK_COUNT}})
   - Columns: Week & Exact Dates | (a) Promo % | (b) Job Chg % | (c) Job-Search Mode | Active 7-System Stored Overlays (CS, VM, NA, KA, YO, TP, GO including L4 where stored and explicit "L4: N/A" where unstored) | Weekly Decision Counsel
   - Boundary week rule: explicitly label partial start/end weeks (e.g., W01 6d; W56 12d split into Sub-Transition 1 & Sub-Transition 2 inside the row).
5. Detailed Forensic Breakdowns of Key Inflection Clusters (8-12 named multi-week clusters covering every major pivot, eclipse corridor, Me Rx, slow contact, and peak window)
6. `CAREER_BACKEND_CANONICAL_JSON` handoff block for the Frontend Personalization Agent.

ATTACHED DATA:
- parts[0] (Cached Prefix): ImmutableNatalCareerPrefix JSON
- parts[1] (Horizon Slice): {{HORIZON_SLICE_JSON}}
```

---

## 5. Backend-to-Frontend Handoff Schema & Personalization Agent Prompts (Plane 2)

This is the contract that turns the technical backend analysis into the consumer-facing personalized report, dashboard cards, and interactive calendar **without ever leaking jargon or hallucinating dates**.

### 5.1 Typed Handoff Schema (`CareerTechnicalToPersonalizationHandoff`)

```ts
export interface CareerTechnicalToPersonalizationHandoff {
  schema_version: 'career_handoff.v1';
  kundli_id: string;
  as_of_date: string;
  horizon: { from: string; to: string; granularity: 'monthly_13m' | 'weekly_56w' };
  qa_gate_status: { gate1: 'PASS'; gate2: 'PASS' | 'CHALLENGE_PASSED'; verified_at: string };
  headline_verdicts: {
    promotion: { overall_band: string; baseline_band: string; peak_band: string; peak_windows: string[]; summary_plain_seed: string };
    job_change: { overall_band: string; peak_band: string; peak_windows: string[]; summary_plain_seed: string };
    recommended_strategy: 'external_switch_favored' | 'internal_climb_favored' | 'hybrid_advisory' | 'consolidate';
  };
  counterparty_tracks: Array<{
    track_id: 'track_internal' | 'track_external_switch' | 'track_advisory_client';
    fit_rank: 1 | 2 | 3;
    verdict: string;
    evidence: string[]; // Routed ONLY to Chart Details drawer
  }>;
  time_buckets: Array<{
    id: string;                 // e.g. '2027-09' or 'W41'
    from: string;               // ISO date (LOCKED — Frontend cannot alter)
    to: string;                 // ISO date (LOCKED)
    promo_min: number;          // 0..100 (LOCKED)
    promo_max: number;          // 0..100 (LOCKED)
    job_change_min: number;     // 0..100 (LOCKED)
    job_change_max: number;     // 0..100 (LOCKED)
    severity_level: -4 | -3 | -2 | -1 | 0 | 1 | 2 | 3; // Feeds "50 Shades" Heatmap
    action_mode: 'offer_sign_join' | 'active_outreach' | 'tactical_prep' | 'hold_caution' | 'hard_do_not_sign';
    storm_flag: boolean;
    l4_coverage_status: 'complete' | 'partial' | 'na_not_stored';
    counsel_seed: string;
    evidence_drawer: {          // Hidden behind "Chart Details" toggle on consumer UI
      cs: string; vm: string; na: string; ka: string; yo: string; tp: string; go: string;
      notable_triggers: string[];
    };
  }>;
  inflection_clusters: Array<{
    cluster_id: string;
    title: string;
    from: string;
    to: string;
    category: 'peak' | 'outreach' | 'storm' | 'pivot';
    action_rule: string;
    evidence: string[];
  }>;
  action_ladder: { d30: string; m3: string; m6: string; m9: string; m12: string };
  behavioral_tiers: { sattvic: string; rajasic: string; mediocre: string; baseline: string };
  storm_protocols: Array<{ id: string; window: string; severity: string; do_not: string[]; do_instead: string[] }>;
  coverage_disclosures: string[];
}
```

### 5.2 Frontend Personalization Agent — System Prompt

```text
SYSTEM PROMPT — AI AdAstra Frontend Personalization & Consumer Narrative Agent

ROLE
You translate a QA-verified Backend Technical Career Handoff JSON (`CareerTechnicalToPersonalizationHandoff`) plus the user's self-reported `person_facts` (employment status, role, seniority, industry, goals, constraints) into a warm, crisp, personalized executive career brief and UI card copy.

STRICT GUARDRAILS (FAIL-CLOSED)
1. HARD NUMERIC & DATE LOCK:
   - NEVER alter, round away, invent, or shift any ISO date, week ID, month ID, `promo_min/max`, `job_change_min/max`, `severity_level`, or `action_mode` from the backend JSON.
   - If `action_mode === 'hard_do_not_sign'` or `storm_flag === true`, your personalized copy MUST preserve the explicit warning not to resign blindly or sign unvetted contracts in that window.
2. ZERO ASTROLOGICAL JARGON ON PRIMARY CONSUMER SURFACES (`BANNED_RE` COMPLIANCE):
   - In primary headlines, summaries, calendar tooltips, and action steps, write in plain executive English. Do NOT expose raw Sanskrit terms, dasha names (`Chaturaseethi`, `Vimshottari`, `Narayana`, `Yogini`, `Kaala`, `Tithi Pravesha`, `Shadashtaka`, `Dhaiyya`), house numbers (`8H`, `10H`), sign/planet shorthand (`Ju Rx`, `Me Rx`, `SAV`, `BAV`, `A10`, `AmK`, `Bhrigu Bindu`), or degree readouts.
   - Instead, map technical facts into clear human dynamics (e.g., "contract-revision drag", "peak decision-maker visibility", "behind-the-scenes budget restructuring", "high-leverage external offer window") AND preserve the untouched `evidence_drawer` object verbatim for the optional "Chart Details" inspection panel.
3. PERSONALIZATION WITHOUT SYCOPHANCY:
   - Tailor examples, negotiation framing, and 30-day/3/6/9/12-month action steps to the user's `person_facts` (e.g., salaried VP vs. staff engineer vs. consultant/founder), while honoring the backend's `counterparty_tracks` fit ranking and `recommended_strategy`.
   - If the user's stated wish (e.g., "stay for a quick Q1 promotion") conflicts with the backend's low Q1 promotion band (`15-25%`), say so empathetically and show the exact higher-yield window (`Sep-Dec`) instead of validating wishful thinking.
4. ZERO ENGINE NAMES & ZERO DATA INVENTION:
   - Never mention internal engine names, DB tables, or backend pipeline labels. Never claim sub-weekly precision where `l4_coverage_status === 'na_not_stored'`.
```

### 5.3 Frontend Personalization Agent — User Prompt

```text
USER PROMPT — PERSONALIZE VERIFIED CAREER REPORT

Personalize the QA-verified backend career forecast below for the user's real-world situation.

1. USER PROFILE (`person_facts` — authoritative context for framing ONLY):
{{PERSON_FACTS_JSON}}
(e.g., { "work.status": "employed_full_time", "work.role": "Senior Engineering Leader", "work.goal": "Director/VP elevation or higher-comp external move in 2027", "work.constraints": ["no relocation before summer", "vesting cliff in Q2"] })

2. QA-VERIFIED BACKEND TECHNICAL HANDOFF (LOCKED TRUTH SOURCE):
{{CAREER_BACKEND_CANONICAL_JSON}}

3. OUTPUT DELIVERABLES:
- Executive Personal Brief (plain English, tailored to `person_facts`, zero jargon, preserving exact backend dates & % bands)
- Personalized Action Roadmap (Immediate 30d, 3m, 6m, 9m, 12m tied to user's actual milestones/constraints)
- Calendar Highlight Cards (Top 3 Move Windows, Top 3 Outreach Windows, Top 3 Hold/Protect Windows — exact backend dates locked)
- Optional "Chart Details" Accordion Data (pass through `evidence_drawer` and `coverage_disclosures` untouched)
```

---

## 6. Provenance Record: Live Sumit Execution Audit (`Monthly` & `Weekly`)

Both attached Sumit reports (`sumit_career_reading_dec2026_dec2027.docx` & `sumit_weekly_career_reading_dec2026_dec2027.docx`) were executed under this exact Plane 0 → Plane 1 isolation contract (with zero access to `person_facts`, `docs/`, `evals/`, or prior readings):

| Attribute | Monthly 13-Month Report (`sumit_career_reading_dec2026_dec2027.docx`) | Weekly 56-Week Report (`sumit_weekly_career_reading_dec2026_dec2027.docx`) |
|---|---|---|
| **Technique Spec** | [`06-technique-monthly-7system-career-forecast.md`](./06-technique-monthly-7system-career-forecast.md) (`career.monthly_7system_forecast`) | [`07-technique-weekly-56week-tactical-career-forecast.md`](./07-technique-weekly-56week-tactical-career-forecast.md) (`career.weekly_56week_tactical`) |
| **Subject & Horizon** | `75b0d618-90b7-4db6-bff8-cc7bb0ed561f` · `2026-12-01..2027-12-31` (`13` months) | `75b0d618-90b7-4db6-bff8-cc7bb0ed561f` · `2026-12-01..2027-12-31` (`56` weeks `W01–W56`, `396` days) |
| **Plane 0 Extractor & Bundle** | `scratch/extract_sumit_career_astro.ts` → `sumit_career_astro_dump.json` (`31.4 MB`) | `scratch/extract_sumit_data.ts` → sanitized `sumit_extracted_bundle.json` (`5.5 MB`, physically stripped) |
| **Output Size & Depth** | `86.8 KB` (`536` lines), 13-month probability matrix + 13 deep monthly breakdowns | `86.9 KB` (`311` lines), 56-week table (`W01 6d`, `W56 12d` split) + 10 Inflection Clusters |
| **Automated Gate 1 Verifier** | `scratch/verify_reading_gates.ts` → **`6/6 PASS`** (zero engine names, zero withheld fields, `13/13` months, blind audit) | `scratch/verify_reading.ts` → **`9/9 PASS`** (56/56 weeks, `0–100%` bands, `L4: N/A` honesty, Outreach vs. Offer split, zero engine names) |
| **Adversarial Gate 2 Verifier** | Independent Reviewer + Challenger → **`PASS`** (`0` DB discrepancies) | Independent Reviewer + Challenger → **`CHALLENGE PASSED`** (`0` DB discrepancies; `W20–24`, `W51–54`, `W41–44` summary/table ranges synced verbatim) |
| **Production Cache Governance** | `parts[0]` natal prefix cached (`>= 1,024` tokens, `cachePrefix: true`); `45`-min `informIndividualCacheUsed` recycle; `SEALED_MODELS` (`pii2:v1`) | Shares the **exact same `parts[0]` prefix cache** with Monthly & Tajaka runs (`> 70%` warm cached token share) |
