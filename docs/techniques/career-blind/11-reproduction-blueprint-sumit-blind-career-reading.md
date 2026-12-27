# 11 — Surgical Reproduction Blueprint: `sumit_blind_career_reading.md` (Exact Prompts, Context, Data Funnel & Reusable Runbook)

> **Purpose:** Forensic dissection and copy-paste reproduction runbook for the **100% Blind Multi-School Vedic Astrology Career Reading** (`sumit_blind_career_reading.md`, `281` lines, `51,120` bytes, generated `2026-12-03`).  
> **Source Run Audited:** Isolated `self` subagent `ce1f1e3e-2b11-4e5e-88a8-90c34320f315` (`Role: "Blind Career Jyotish Analyst"`, Model: **Gemini 4 Neon High**, Wall Time: **`12m 09s`**, Prompt Cache Read Share: **`92.1%`**).  
> **How to Reuse on Any Person:** Jump straight to **[§7 — One-Line Invoke & Copy-Paste Parameterized Prompt](#7-reusable-reproduction-protocol-run-this-on-any-person)** and pass any `{{KUNDLI_ID}}` + `{{AS_OF_DATE}}`.

---

## 1. Executive Anatomy & Telemetry of the Original Run

Why did `sumit_blind_career_reading.md` come out unusually cohesive, deeply grounded, and actionable? Because it combined **four specific architectural choices**:

1. **Fresh Empty Context Window (`invoke_subagent`, `TypeName: "self"`):** The parent session had already seen `docs/sumit-career/00-brief-shared.md`, so instead of writing the reading in the contaminated parent thread, we spawned a **brand-new `self` subagent** with an empty conversation history and strict path/table blocklists.
2. **High-Effort Single-Model Reasoning (`Gemini 4 Neon High`):** One continuous reasoning pass wrote the entire 7-section reading (`STEP 57`: `39,031` output tokens including internal synthesis reasoning) — eliminating the "telephone game" loss that happens when one agent extracts, another summarizes, and a third writes prose.
3. **5-Stage Progressive Compression Funnel (`146.8 MB` Raw DB → `~130 KB` Signal-Only Ledgers):** Rather than dumping huge raw JSON blobs into LLM context, the subagent wrote **5 tiny read-only TypeScript scripts** in 4 minutes that distilled 7 database tables (`146.8 MB`) down into 4 dense, verified text ledgers (`~130 KB` of active reading context) and read every verified line before writing a single word of prose.
4. **Rule 0 Grounding + Mandatory 7-Section Structure + Post-Write Hygiene Regex Check:** Every planet, Avastha multiplier, `D1/D9/D10` dignity, dasha date, TP/VP return, and transit contact was verified against the distilled ledgers first, followed by an automated `Select-String` check confirming `0` leaked engine names and `0` Shadbala totals.

### Exact Runtime & Token Telemetry (From Subagent Transcript)

| Metric | Exact Recorded Value |
|---|---|
| **Subagent Launch Type** | `invoke_subagent(TypeName="self", Role="Blind Career Jyotish Analyst", Model="inherit")` |
| **Active Model** | `Gemini 4 Neon (High)` (`gemini-4-neon-high`) |
| **Total Wall-Clock Time** | **`12 min 09 sec`** (`2026-12-03T11:50:03Z` → `12:02:12Z`) |
| **Phase 1 — Extraction & 5-Stage Ledger Compression** | `5 min 54 sec` (`STEP 1` → `STEP 55`) |
| **Phase 2 — Single-Pass Full Report Synthesis** | `5 min 41 sec` (`STEP 57`: `259,005` cached input tokens → `39,031` output tokens → `51.1 KB` Markdown) |
| **Phase 3 — Post-Write Regex Verification & Handoff** | `34 sec` (`STEP 60` → `STEP 65`) |
| **Uncached Input Tokens (Cumulative)** | `315,572` |
| **Cached Input Read Tokens (Cumulative)** | **`3,699,470`** (**`92.1%` cache-read ratio**) |
| **Total Output Tokens (Scripts + Reasoning + Report)** | `64,431` |
| **Repo Files Read** | **3 files ONLY:** `.agents/skills/multi-school-jyotish-reading/SKILL.md`, `src/lib/prisma.ts`, `prisma/schema.prisma` (`L1–800`) |
| **Forbidden Docs / Bio DB Tables Touched** | **`0`** |

---

## 2. Layer 1 — Exact System Prompt & Automatically Inherited Context

Because the subagent was launched with `TypeName: "self"`, it did **not** receive a custom stripped-down system prompt. It inherited the **exact Antigravity `self` runtime system prompt + workspace rule stack**, plus the 1 skill file it explicitly read at `STEP 1`:

### 2.1 System & Rule Stack Inherited Automatically

| Layer | Source | Key Constraints It Enforced Automatically |
|---|---|---|
| **1. Base Agent Identity & Tool Runtime** | Antigravity `self` agent harness | Native `read_file`, `write_file`, `run_command` (Windows PowerShell 5.1 — no `&&`), artifact writing (`ArtifactMetadata`), concise evidence-backed reporting. |
| **2. Global User Rules** | `C:\Users\Owner\.gemini\config\rules\resolve-dont-ask.md` | Gather all facts before asking; resolve technical decisions autonomously; never leave background servers running. |
| **3. Repo Rules** | `AGENTS.md` & `GEMINI.md` | **Zero astrology computed in Node** (stored ephemeris rows only); never name internal engine identifiers in user prose; Age-36 Navamsha (`D9`) mutual confirmation gate (`D9_MATURITY_AGE_YEARS=36`); divisional routing (`D10`, `D7`, `D24`, `D30`); active timing anchor over static traits. |
| **4. Explicit Skill Loaded at `STEP 1`** | `.agents/skills/multi-school-jyotish-reading/SKILL.md` (`176` lines) | Supplied the **Four-School Synthesis** (Parashara, Jaimini, Sanjay Rath, Lunar Astro), **Rule 0 Anti-Sycophancy & Multi-Entity Disambiguation**, **3-Method & 5-Rank Forensic Calibration** (`Rank 3 Dasha Ownership > Rank 5 Transits`), **5-System Planetary Avastha Multipliers** (`Baladi × Jagradadi` + `sunProximity`), **Remaining Largest Mahadasha (`>= 10 yr`) Charter & 9×9 Fruition Matrix**, **4-Tier Behavioral Playbook** (`Sattvic / Rajasic / Mediocre / Baseline`), **Immediate 1/3/6/9/12-Month Ladder**, **Shelter-in-Place Hurricane Protocol**, and **Scorpio/Aquarius Dual-Lordship + Conditional Dasha Normalization**. |

> [!WARNING]
> **CRITICAL BLIND-CONTAMINATION HAZARD IN `SKILL.md` FOR FUTURE RUNS:**  
> `.agents/skills/multi-school-jyotish-reading/SKILL.md` §0 and §7.1 contain biographical calibration notes for **Sachin** (`c584c0a3`, mentioning real-world ventures) and a brief legacy calibration row for **Sumit** (`75b0d618`, which actually had a stale `shodashottari` note that our subagent correctly overrode by trusting live DB `dasha.applicable`!).  
> **Rule for Reproducing on Sachin, Archisha, or Any Named Reference Chart:** Do **NOT** allow the subagent to read `.agents/skills/multi-school-jyotish-reading/SKILL.md` when reading a chart named inside §0/§7.1! Point it instead to our **100% chart-neutral, self-contained specification** [`docs/techniques/career-blind/09-unified-adaptive-blind-career-engine.md`](./09-unified-adaptive-blind-career-engine.md) (which embeds every single rule from `SKILL.md` with zero biographical names).

---

## 3. Layer 2 — Exact Verbatim User / Task Prompt Sent to the Subagent

Below is the **100% verbatim, character-for-character prompt** passed to `invoke_subagent` (`TypeName: "self"`, `Role: "Blind Career Jyotish Analyst"`, `Model: "inherit"`) that generated `sumit_blind_career_reading.md`:

````markdown
You are performing a **100% BLIND Vedic Astrology Career Reading** for Kundli ID `75b0d618-90b7-4db6-bff8-cc7bb0ed561f`.
Current date: **2026-12-03**.
Focus: **Career** (core career architecture, leadership/domain profile, blind retrospective career milestones & turning points from adulthood to present so the user can test blind accuracy, current phase, near-term 12-month career outlook Dec 2026–Dec 2027, medium-term 2027–2030 outlook, remaining Mahadasha career trajectory, promotion/role-shift/job-change windows, structural bottlenecks & 4-tier behavioral playbook).

## STRICT 100% BLINDNESS & READ-ONLY RULES (NON-NEGOTIABLE)
1. **ZERO local docs/prior readings:** You MUST NOT list, search, grep, or read ANY file under `docs/`, `logs/`, `scratchpad/`, `evals/`, `tests/`, or any file mentioning "sumit" anywhere on disk. You MUST NOT inspect git log or git history.
   - Allowed repo files ONLY:
     - `c:\Users\Owner\Documents\work\AIAstra_Server\.agents\skills\multi-school-jyotish-reading\SKILL.md` (read this first and follow its 4-school synthesis & rigor standards)
     - `c:\Users\Owner\Documents\work\AIAstra_Server\prisma\schema.prisma` (only if you need column names)
     - `c:\Users\Owner\Documents\work\AIAstra_Server\src\lib\prisma.ts` (to import Prisma)
2. **ZERO biographical/prior-reading DB tables:** Query ONLY pure astronomical/chart tables for `kundli_id = '75b0d618-90b7-4db6-bff8-cc7bb0ed561f'`:
   - ALLOWED tables ONLY: `kundlis` (select only `id, biodata, place_resolved, d1, d2, d4, d7, d9, d10, charakaraka, vimsottari_dasa, narayana_dasa, digest_version, digest_built_at`), `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, `transit_snapshots` (global/sky transits or overlays for this kundli).
   - FORBIDDEN tables (DO NOT QUERY): `auth`, `person_facts`, `life_events`, `chats`, `messages`, `chat_logs`, `reading_runs`, `reading_agent_responses`, `reading_dossiers`, `reading_findings_cache`, `area_builds`, `technique_outputs`, `timeline_matches`, `timeline_calibration`, `user_generated_content`, `benchmark_charts`, `benchmark_events`.
3. **READ-ONLY:** Make ZERO database writes, ZERO paid API/LLM calls, ZERO edits to any repo files.
4. **Windows PowerShell & script hygiene:** Write any temporary read-only TypeScript DB query script ONLY inside `C:\Users\Owner\.gemini\antigravity\brain\aa6d52e4-eb95-4f29-9d81-60438cf0612e\scratch\` and execute it with `npx.cmd tsx --env-file=.env <script-path>` (from `c:\Users\Owner\Documents\work\AIAstra_Server`). Remember PowerShell 5.1 does not support `&&`.
5. **Engine-wide technical caveats (do not rely on known buggy stored fields):**
   - Withhold / do NOT cite stored Shadbala totals, Moola Dasha, Sudasa Dasha, or Kalachakra L2 sub-periods (known engine-wide defects under remediation).
   - Rely on verified stored values: planetary longitudes/nakshatras/dignities, D1/D9/D10 (and D2/D4/D24/D60 as stored), Chara Karakas, Arudhas (AL, A10, A11, A2, A6, A7), Argala, Ashtakavarga (BAV/SAV), Avasthas (Baladi/Jagradadi/Diptadi), Vimsottari Dasha (L1/L2/L3), Narayana Dasha (L1/L2), Ashtottari Dasha (L1/L2), Kalachakra L1, Yogini / Tithi Pravesha / Varshaphala / Tajaka (if stored), and stored transits / activations.
6. **Astrology hygiene:**
   - Never compute astrology in Node/TypeScript — read and cite ONLY what is stored in the database rows!
   - Never mention internal engine names (`Radha`, `pyjhora`, `jhora`) in the reading prose; refer to "the ephemeris", "stored chart data", or "the divisional charts".
   - Verify every planet sign, degree, nakshatra, house, karaka, dasha date, and transit date directly from the DB query output before writing a single word (Rule 0).

## METHODOLOGY & REQUIRED OUTPUT STRUCTURE
First read `c:\Users\Owner\Documents\work\AIAstra_Server\.agents\skills\multi-school-jyotish-reading\SKILL.md`, then extract Sumit's stored chart data from the allowed DB tables, verify every data point, and produce a comprehensive, brutally honest, technically grounded **Blind Career Reading** covering:
1. **Verified Chart Anchor Ledger (from stored DB rows only):** Lagna, Moon, Sun, D1 & D9 & D10 planet tables (sign, degree, nakshatra, house, dignity), Chara Karakas (AK, AmK, etc.), Arudhas (AL, A10, A11, A2, A6), BAV/SAV career houses (1st, 2nd, 6th, 7th, 9th, 10th, 11th), key Avasthas, active Dashas as of `2026-12-03` (Vimsottari L1/L2/L3, Narayana L1/L2, Ashtottari if applicable, Tithi Pravesha / annual chart if stored), and current slow-planet transits (Saturn, Jupiter, Rahu/Ketu) across 2025–2030.
2. **4-School Career Architecture Synthesis (D1 + D9 + D10 Joint Confirmation):**
   - **Parashara:** 10th house/lord, 6th/11th/2nd/9th linkages, D10 Dasamsa structure & Lagna/10th lord, Ashtakavarga Bindus, Avastha delivery multipliers, key Yogas & structural bottlenecks.
   - **Jaimini:** AmK (Amatyakaraka) + AK + Swamsa/Karakamsa, 10th from AL & A10 (Rajyapada), Argala on 10th/A10/AL, Narayana Dasha career windows.
   - **Sanjay Rath / Pt. Tradition:** D10 Artha Trikona (2-6-10) vs Kama Trikona (3-7-11) — service vs independent/advisory/leadership orientation, 10th from AL, AL–A10 relationship, Tithi Pravesha / year lord for current year (Sept 2026–Sept 2027) and next year (Sept 2027–Sept 2028) if stored.
   - **Lunar Astro / Deepanshu Giri:** Nakshatra-level career signature, BNN / planetary degree/sign progression or dasha-pravesh triggers, repeated karmic friction points (where promotions stall, politics/recognition gaps, sudden pivot triggers).
3. **Blind Retrospective Career Audit (Age ~22 to Present, 1997–2026):**
   - Purely from the stored Vimsottari + Narayana + Ashtottari + transit triggers (ZERO prior knowledge!), list the top **8–12 highest-probability past career inflection windows** (first major job/launch, breakthroughs/promotions, friction/plateaus, major job/role pivots) with exact date windows, astrological triggers, and predicted event archetype — so the user can score blind hit-rate!
4. **Current Career State (as of Dec 2026) & Near-Term Tactical Window (Dec 2026 – Dec 2027):**
   - Exact active Mahadasha / Antardasha / Pratyantardasha + Narayana Dasha + current-year Tithi Pravesha (if stored) + Jupiter/Saturn/Rahu-Ketu transit overlays.
   - Clear probability-weighted breakdown by sub-question:
     - **Promotion / title elevation** (for vs against, exact windows)
     - **Internal role / group / scope shift** (for vs against, exact windows)
     - **External job change / company switch** (for vs against, exact windows)
     - **Politics / stagnation / burnout risk windows** (exact warning dates)
5. **Medium-Term & Remaining Mahadasha Career Charter (2027 – 2033+):**
   - Exact upcoming career inflection windows across 2027, 2028, 2029, 2030, and into the next major Mahadasha/Antardasha shifts (citing only stored dasha & transit dates).
   - Peak wealth/status acceleration windows vs defensive consolidation windows.
6. **4-Tier Behavioral Playbook (Sattvic / Rajasic / Mediocre / Baseline Floor) & Practical Strategy:**
   - Never fatalistic; translate every career bottleneck into concrete executive/career behaviors and remedies/adjustments.
7. **Data Provenance & Withheld Items Disclosure:**
   - Explicitly list which DB tables were queried, confirm ZERO local docs or biographical tables were touched, and list any metrics withheld (e.g., Shadbala totals, Moola/Sudasa, missing transits beyond stored horizon).

Save the full blind reading report to `C:\Users\Owner\.gemini\antigravity\brain\aa6d52e4-eb95-4f29-9d81-60438cf0612e\sumit_blind_career_reading.md` (with ArtifactMetadata `UserFacing: true, RequestFeedback: false`) and return a concise executive summary + confirmation of 100% blind compliance and the exact file path to me.
````

---

## 4. Layer 3 — Exact Data Provided & The 5-Stage Progressive Compression Funnel

No chart facts were pasted into the user prompt! Instead, the subagent queried the live PostgreSQL database read-only and ran a **5-stage progressive compression funnel** that shrank **`146.8 MB` of raw rows down to `~130 KB` of 100%-signal astronomical ledgers**:

```mermaid
flowchart TD
    DB["Live PostgreSQL DB — 7 Allowed Astronomical Tables Only"] --> S1
    subgraph S1["Script 1: dump_blind_chart.ts (146.8 MB Raw Dump)"]
        D1["kundli_core.json (182 KB) — biodata, D1/D2/D4/D7/D9/D10, charakaraka"]
        D2["kundli_digest.json (20.9 MB) — 2,041 rows (house, planet, point, star, yoga, annual)"]
        D3["kundli_activation.json (20.0 MB) — 47,818 rows (42+ dasha systems)"]
        D4["kundli_data_full.json (95.3 MB) — 945 rows (dasha.applicable, ashtakavarga, raw TP/VP/tajaka)"]
        D5["kundli_facts.json (167 KB) + kundli_transit_overlays.json (10.2 MB) + transit_snapshots.json (76 KB)"]
    end

    S1 --> S2["Script 2: analyze_blind_chart.ts -> 13.2 MB Filtered Domain JSON — report_core (2.2 MB), report_dashas (106 KB), report_transits (10.9 MB)"]
    S2 --> S3["Script 3: print_tables.ts -> 3.57 MB Structured Ledgers — ledger1_charts (234 KB), ledger2_dashas (53 KB), ledger3_annual (859 KB), ledger4_transits (2.4 MB)"]
    S3 --> S4["Script 4: summarize_annual_transits.ts -> 272 KB Compressed Annual & Sky — summary_annual (230 KB), summary_transits (42 KB)"]
    S4 --> S5["Script 5: extract_final_details.ts + 2 Spot Checks -> 35.8 KB Surgical Final Brief — TP/VP 2025-2030, Double Transit, Stations, Historical 1997-2024 TP/VP, Lagna Degrees"]
    S5 --> SYNTH["STEP 57: Single-Pass High-Reasoning Synthesis — 259K Cached Context -> 39K Output Tokens -> sumit_blind_career_reading.md (51.1 KB)"]
    SYNTH --> QA["STEP 60: Post-Write Regex Verification — 0 Engine Names, 0 Shadbala Totals"]
```

### 4.1 Exact 7 Database Tables & Queries (`dump_blind_chart.ts`)

| # | Prisma Model (`Table`) | Exact Query Filter & Projection | Raw Bytes Dumped |
|---|---|---|---|
| **1** | `prisma.kundli.findUnique` (`kundlis`) | `where: { id: KUNDLI_ID }`, explicit `select`: `id, biodata, place_resolved, d1, d2, d4, d7, d9, d10, charakaraka, vimsottari_dasa, narayana_dasa, digest_version, digest_built_at` | `182 KB` |
| **2** | `prisma.kundliDigest.findMany` (`kundli_digest`) | `where: { kundli_id: KUNDLI_ID }`, ordered by `section, key` (`2,041` rows) | `20.9 MB` |
| **3** | `prisma.kundliActivation.findMany` (`kundli_activation`) | `where: { kundli_id: KUNDLI_ID }`, ordered by `system, level, from_date` (`47,818` rows) | `20.0 MB` |
| **4** | `prisma.kundliData.findMany` (`kundli_data`) | `where: { kundli_id: KUNDLI_ID }`, ordered by `data_type, variant` (`945` rows) | `95.3 MB` |
| **5** | `prisma.kundliFacts.findMany` (`kundli_facts`) | `where: { kundli_id: KUNDLI_ID }`, ordered by `facts_version desc` (`1` row) | `167 KB` |
| **6** | `prisma.kundliTransitOverlay.findMany` (`kundli_transit_overlays`) | `where: { kundli_id: KUNDLI_ID }`, ordered by `kind, from_date` | `10.2 MB` |
| **7** | `prisma.transitSnapshot.findMany` (`transit_snapshots`) | `where: { OR: [{ kundli_id: KUNDLI_ID }, { kundli_id: null }] }`, ordered by `from_date` *(Hardening note for future runs: always filter strictly `where: { kundli_id: KUNDLI_ID }` first so another kundli's row can never enter!)* | `76 KB` |

### 4.2 Exact Distilled Fields Actually Read Into Reasoning Context Before `STEP 57`
Before writing `sumit_blind_career_reading.md`, the subagent read **only these clean, high-density slices** (never the raw `95 MB` JSON!):
1. **`ledger1_charts.txt` (Planets, Houses, Points, Yogas, Star Profile, Ashtakavarga):** `biodata`, `star_profile` (`pendingKarmaHouses`), compact planet cards across `D1, D9, D10, D2, D4, D24, D60` (`sign, deg, house, star, pada, starLord, dignity, retro, combust, sunProximity, owns, coOwns, dispositor, chain, starChain, avasthas, avasthaMultipliers, bav, karaka, yogiRole, dashaCharter`), `D1/D9/D10` house cards (`argala`, `sav`, `aspectedGraha`, `aspectedRasi`), `D1/D9/D10` points (`AL, A1..A12, UL, AK..DK, BB, K64M, K64L, KD22, badhaka`), raw `ashtakavarga`, and `D1/D9/D10` yogas.
2. **`ledger2_dashas.txt` (`52.7 KB`):** `dasha.applicable` verdict (`chathuraaseethi_sama: applies=true`) + active & historical `L1/L2/L3` windows across `1995–2051` for `Vimshottari`, `Chaturaseethi Sama`, `Narayana`, `Chara`, `Yogini`, `Tithi Ashtottari`, `Kaala`, and `Kalachakra L1`.
3. **`summary_transits.txt` (`41.9 KB`):** Slow-planet (`Sa, Ju, Ra, Ke`) sign spans, Sade Sati / Ashtama Shani dates, and exact natal contacts across **`1995–2035`** (feeding both the 1997–2026 blind retrospective audit and the 2026–2032 forward forecast!).
4. **`final_details.txt` (`35.8 KB`) + 2 Spot-Check One-Liners (`STEP 50`, `STEP 55`):** Exact `TP` & `VP` `D1/D10` charts for `2025–2030`, raw `annual.tajaka` (`ithasala`, `kamboola`, `radda`, `eesarpha`), `transit_snapshots` (`double_transit`, `stations`, slow + Mars rows across `2026-11-01..2028-11-01`), historical `1997–2024` `TP/VP` career-year table, and exact Lagna degrees + `yearLord` null verification.

---

## 5. Layer 4 — Chronological Step-by-Step Execution Trace (`STEP 1` → `STEP 65`)

| Steps | UTC Time | Action Performed | Key Output / Effect |
|---|---|---|---|
| **`STEP 1`** | `11:50:03` | Read `SKILL.md`, `src/lib/prisma.ts`, `prisma/schema.prisma` (`L1–800`) in parallel | Loaded 4-school methodology + exact Prisma column names (`35.7K` input tokens cached for every remaining turn!). |
| **`STEP 6–11`** | `11:50:14–11:51:06` | Wrote & ran `dump_blind_chart.ts` (`npx.cmd tsx --env-file=.env`) | Pulled all 7 allowed astronomical tables (`146.8 MB`) read-only into `scratch/`. |
| **`STEP 13–16`** | `11:51:06–11:52:08` | Wrote & ran `analyze_blind_chart.ts` | Stripped noise; split into `report_core.json`, `report_dashas.json`, `report_transits.json` (`13.2 MB`). |
| **`STEP 18–21`** | `11:52:08–11:52:54` | Wrote & ran `print_tables.ts` | Printed 4 structured text ledgers (`ledger1_charts` .. `ledger4_transits`). |
| **`STEP 23–29`** | `11:52:55–11:53:39` | Read `ledger1_charts.txt`, `ledger2_dashas.txt` + wrote `summarize_annual_transits.ts` | Ingested verified natal/divisional/dasha ledgers (`66.6K` tokens); recognized `ledger3_annual` & `ledger4_transits` were too verbose (`3.3 MB`) and built a targeted compressor! |
| **`STEP 35–41`** | `11:53:39–11:54:31` | Ran `summarize_annual_transits.ts`, read `summary_annual.txt` & `summary_transits.txt`, wrote `extract_final_details.ts` | Ingested `1995–2035` slow transits/contacts and spotted raw `annual.tajaka` + `transit_snapshots` fields needing precision extraction. |
| **`STEP 44–55`** | `11:54:31–11:55:51` | Ran `extract_final_details.ts`, read all `420` lines of `final_details.txt`, ran 2 quick inline JSON spot-checks | Verified exact `D1/D9/D10` Lagna degrees, `double_transit` dates, `stations`, `VP2026` `Radda`/`Kamboola`, and confirmed `TP` `yearLord` was `null` (avoiding hallucination!). |
| **`STEP 57`** | `11:55:57–12:01:36` | **Single uninterrupted `write_file` synthesis turn** (`259K` cached tokens → **`39,031` output tokens**) | Wrote the entire `281`-line (`51.1 KB`) `sumit_blind_career_reading.md` with coherent executive tone, 10 blind historical windows (`1996–2026`), 4 sub-question probability bands, 1/3/6/9/12-month action ladder, 2027–2051 Saturn MD charter, and 4-tier playbook. |
| **`STEP 60–65`** | `12:01:38–12:02:12` | Ran PowerShell `Select-String` hygiene audit & sent concise handoff summary to parent | Confirmed **`0` engine names**, **`0` Shadbala totals**, and 100% blind read-only compliance. |

---

## 6. Why This Architecture Felt So Cohesive (Single-Subagent Funnel vs. Multi-Agent Team)

| Dimension | Single High-Reasoning Subagent (`sumit_blind_career_reading.md`) | Multi-Agent `/teamwork` Pipeline (`09` Unified Engine) |
|---|---|---|
| **Biggest Strength** | **Unified narrative voice & holistic synthesis:** One model holds natal, 30-year retro history, current year, and 25-year charter simultaneously in `259K` cached context — spotting subtle cross-chapter links effortlessly. | **Extreme granularity & adversarial QA:** Handles 56-week tables, dual-model numeric scoring, TypeScript registration, and catches subtle DB bugs (like `transit_snapshots` scoping & pipe parity) via independent 3rd-party DB verification. |
| **Speed & Cost** | Fast (`~12 min`), `92.1%` cache-read efficiency. | Longer (`~30–40 min`), higher total token budget across orchestrator/workers/reviewers. |
| **Blind-Spot Risk** | Self-checked only (no independent 3rd-party empirical DB challenger unless added as a second short pass!). | Independent 3rd-party reviewer catches empirical drift automatically. |
| **Best Combined Pattern** | **Run this exact 5-stage funnel + single-pass synthesis on Gemini 4 Neon High, THEN attach a 2-minute independent Gate 2 DB spot-check subagent (`.agents/skills/jyotish-reading-qa-auditor`)!** | Best of both worlds: cohesive executive voice + zero empirical hallucinations. |

---

## 7. Reusable Reproduction Protocol (Run This on ANY Person)

### 7.1 One-Line Way to Request This From Any Future Session

Simply tell the assistant:

> **"Run the exact blind career reading blueprint in `docs/techniques/career-blind/11-reproduction-blueprint-sumit-blind-career-reading.md` for Kundli ID `<KUNDLI_UUID>` as of `<YYYY-MM-DD>`, using a fresh isolated `self` subagent on High effort, and save the report + `.docx` copy."**

### 7.2 Parameterized Copy-Paste Prompt for `invoke_subagent` (`TypeName: "self"`, `Model: "inherit"` on High Effort)

Replace the `{{PLACEHOLDERS}}` below before invoking:

````markdown
You are performing a **100% BLIND Vedic Astrology Career Reading** for Subject `{{SUBJECT_LABEL}}` (Kundli ID `{{KUNDLI_ID}}`).
Current anchor date: **{{AS_OF_DATE}}**.
Focus: **Career** (core career architecture, leadership/domain/archetype profile, blind retrospective career milestones & turning points from adulthood to present so the user can test blind accuracy, current phase, near-term 12-month career outlook, medium-term 3–5 year outlook, remaining largest Mahadasha career trajectory, promotion/deal-flow/role-shift/job-change windows, structural bottlenecks & 4-tier behavioral playbook).

## STRICT 100% BLINDNESS & READ-ONLY RULES (NON-NEGOTIABLE)
1. **ZERO local docs/prior readings:** You MUST NOT list, search, grep, or read ANY file under `docs/` (EXCEPT `docs/techniques/career-blind/09-unified-adaptive-blind-career-engine.md`), `logs/`, `scratchpad/`, `evals/`, `tests/`, `.agents/skills/multi-school-jyotish-reading/SKILL.md` *(if subject is Sachin, Sumit, or Archisha)*, or git history.
   - Allowed repo files ONLY:
     - `c:\Users\Owner\Documents\work\AIAstra_Server\docs\techniques\career-blind\09-unified-adaptive-blind-career-engine.md` (100% chart-neutral methodology — use this for ALL subjects; you may also read `.agents/skills/multi-school-jyotish-reading/SKILL.md` ONLY if the subject is NOT named in its §0/§7.1 examples)
     - `c:\Users\Owner\Documents\work\AIAstra_Server\prisma\schema.prisma` (only if you need column names)
     - `c:\Users\Owner\Documents\work\AIAstra_Server\src\lib\prisma.ts` (to import Prisma)
2. **ZERO biographical/prior-reading DB tables:** Query ONLY pure astronomical/chart tables scoped strictly to `kundli_id = '{{KUNDLI_ID}}'`:
   - ALLOWED tables ONLY: `kundlis` (explicit chart `select`: `id, biodata, place_resolved, d1, d2, d4, d7, d9, d10, charakaraka, vimsottari_dasa, narayana_dasa, digest_version, digest_built_at`), `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, `transit_snapshots` (**ALWAYS filter `where: { kundli_id: '{{KUNDLI_ID}}' }` — never unfiltered!**).
   - FORBIDDEN tables: `auth`, `person_facts`, `life_events`, `chats`, `messages`, `chat_logs`, `reading_runs`, `reading_agent_responses`, `reading_dossiers`, `reading_findings_cache`, `area_builds`, `technique_outputs`, `timeline_matches`, `timeline_calibration`, `user_generated_content`, `benchmark_charts`, `benchmark_events`.
3. **READ-ONLY & ZERO NODE ASTROLOGY:** Zero DB writes, zero paid API calls, zero repo edits, zero astrology computed in Node, zero estimation of missing DB fields (`NOT STORED` explicitly disclosed).
4. **Windows PowerShell & Progressive Compression Funnel:**
   - Write temporary read-only TypeScript scripts ONLY inside `{{SCRATCH_DIR}}` and run via `npx.cmd tsx --env-file=.env <script>` (no `&&` in PowerShell 5.1).
   - **Follow the 5-Stage Compression Funnel:** (1) Dump the 7 allowed tables -> (2) Extract compact natal/divisional/Avastha/Arudha/SAV/dasha/annual/transit ledgers (`~100–150 KB` total, bypassing buggy `kundli_digest` `VP` `tajakaYogas` by reading raw `annual.tajaka`!) -> (3) Read every line of your verified ledgers -> (4) Spot-check exact Lagna degrees, `dasha.applicable`, `double_transit`, and `stations` -> (5) Write the entire 7-section report in ONE cohesive pass -> (6) Run a post-write regex audit confirming `0` internal engine names (`Radha`, `pyjhora`, `jhora`), `0` withheld `Shadbala` totals / `Moola` / `Sudasa` / `Kalachakra L2`, and `0` Markdown table pipe mismatches.

## REQUIRED 7-SECTION OUTPUT STRUCTURE
1. **Verified Chart Anchor Ledger (Stored DB Rows Only):** Panchanga, `D1/D9/D10` Lagnas & cusp check, `dasha.applicable` verdict, `D1` planetary table with 5-system Avastha effective multipliers & `sunProximity`, `D9` + `D10` joint career ledger (with Step 3a debilitation cancellation checks), Arudhas (`AL, A10, A11, A6, A7, A8`) + `SAV/BAV` + key yogas, active multi-clock dasha snapshot as of `{{AS_OF_DATE}}`, and slow-planet transit + exact contact map (`-1 yr` to `+4 yrs`).
2. **Four-School Career Architecture Synthesis (`D1 + D9 + D10` + 5-Reference Axis):** Parashara, Jaimini (`AK/AmK/AL/A10/Argala`), Sanjay Rath (`D10` Artha vs. Kama Trikona + Mode-of-Earnings / Archetype auto-detection), and Lunar Astro (dispositor chains, pending karma, `BB/K64M/K64L/KD22`).
3. **Blind Retrospective Career Audit (Age ~22 to `{{AS_OF_DATE}}`):** Top **8–12 highest-probability past career inflection windows** derived strictly from stored multi-clock dashas + slow transits + historical `TP/VP` — formatted as a scorable table (`Hit / Partial / Miss`).
4. **Current Career State (`{{AS_OF_DATE}}`) & Near-Term Tactical Forecast (Next 12 Months):** Why right now is an inflection/transition, probability-weighted breakdown across the chart's detected archetype sub-questions (e.g., Promotion / Scope Shift / External Switch / Politics-Risk — or Deal Flow / Partner Leverage / Pivot / Cashflow Risk for Founders/Hybrids), exact `Radda`/eclipse/`Me Rx` warning windows, and an **Immediate 1 / 3 / 6 / 9 / 12-Month Action Ladder**.
5. **Medium-Term (3–5 Years) & Remaining Largest Mahadasha Career Charter (`>= 10 Yr`):** Year-by-year inflection map, approaching **Hurricane / Shelter-in-Place Protocol**, and 5-Vector + `9×9` Fruition Charter for the remaining largest Mahadasha (plus chronological `bridge` if `< 10` years remain in the running MD).
6. **Four-Tier Behavioral Playbook (`Sattvic / Rajasic / Mediocre / Baseline Floor`) & Concrete Strategic Adjustments** (zero fatalism).
7. **Data Provenance, 100% Blind Compliance & Withheld / `NOT STORED` Disclosure.**

Save the full report to `{{OUTPUT_MD_PATH}}` (with `ArtifactMetadata: { UserFacing: true, RequestFeedback: false }`) and return a concise executive summary + blind compliance confirmation.
````

### 7.3 Recommended Post-Run Step (2-Minute Independent QA Upgrade)
Right after the subagent writes `{{OUTPUT_MD_PATH}}`:
1. Run an independent **QA Auditor** check (`.agents/skills/jyotish-reading-qa-auditor`) to spot-check `>= 15` dates, degrees, `Double Transit` houses, and pipe-table column parity directly against the live DB.
2. Convert to `.docx` via `python scripts/md-to-docx.py "{{OUTPUT_MD_PATH}}"` and copy to `C:\Users\Owner\Documents\AdAstra-AI\Readings\`.
