# 03 — Reusable Agents, Typed Contracts & Parallel vs. Sequential Execution DAG

> **Role in Suite:** Breaks down the **exact execution sequence** used by Gemini Neon across all four blind career readings into **reusable deterministic sub-techniques and LLM agents**, specifying **what MUST run in sequence**, **what runs in parallel fan-out**, **what exact Input/Output data each agent requires**, and how caching aligns with `AGENTS.md` (*code first, model second; sub-techniques run once, areas select; 45-minute cache recycling*).

---

## 1. Execution Sequence vs. Parallel Fan-Out DAG

A reading pipeline achieves **both speed and determinism** only when strict data dependencies stay **sequential** while independent domain analyses run in **parallel fan-out**.

```mermaid
flowchart TD
    subgraph SEQ0["Stage 0 — Sequential Preflight Gate (< 100 ms · Code)"]
        S0_GATE["0.1 Validate kundli_id, as_of_date, horizon, mode & Mandatory M1..M8"]
    end

    subgraph SEQ1["Stage 1 — Sequential Extraction & Sanitization (0.5–2 s · Code)"]
        S1_EXT["1.1 shared.blind_data_extractor — Query ONLY allowed astronomical tables"]
        S1_SAN["1.2 piece.guard.withhold_and_blind — Strip Shadbala/Moola/Sudasa/Kalachakra L2 & redact engine strings"]
        S1_COV["1.3 Emit Sanitized AstroBundle + CoverageInventory JSON"]
        S1_EXT --> S1_SAN --> S1_COV
    end

    subgraph SEQ2["Stage 2 — Sequential Clock & Weight Resolution (< 50 ms · Code)"]
        S2_SEL["2.1 shared.system_selector — Age>=36 D9 Gate + dasha.applicable -> SelectedClocks & WeightProfile"]
    end

    subgraph PAR3["Stage 3 — Parallel Domain Fan-Out (4 Independent Workers · Cached)"]
        P3_NAT["3A shared.natal_career_architect — D1/D9/D10 + 4-School + Avasthas + Mode-of-Earnings (Cached: natal)"]
        P3_CHA["3B shared.dasha_charter_matrix — 5-Vector MD Charter + 9x9 Fruition + 6/8 & 2/12 Flags (Cached: natal+yr)"]
        P3_ANN["3C shared.annual_return_analyst — TP & VP D1/D10 + Muntha/Varshesha + Tajaka Yogas + 36 Sahams (Cached: annual)"]
        P3_TRN["3D shared.transit_calendar_builder — Daily/Weekly Gochara + Double Transit + Eclipses + Stations (Cached: transit)"]
    end

    subgraph SEQ4["Stage 4 — Sequential Convergence Join & Scoring (< 500 ms Code + Optional Analyst)"]
        S4_JOIN["4.1 shared.convergence_scorer — Join 3A+3B+3C+3D into Technique Time-Buckets (Retro / Monthly / Weekly / Tajaka)"]
        S4_PROB["4.2 Apply 3-Method Gate, Rank 3 Override Law & Veto Modifiers -> 0..100% Bands & Action Modes"]
        S4_JOIN --> S4_PROB
    end

    subgraph SEQ5["Stage 5 — Sequential Playbook & Output Assembly (LLM Synthesis · Cached Prefix)"]
        S5_PB["5.1 shared.behavioral_playbook_synth — 4-Tier Guna Playbook + Shelter-in-Place + Inflection Case Files"]
        S5_CAN["5.2 Emit Canonical JSON + Markdown Report — Presentation-Agnostic Contract"]
        S5_PB --> S5_CAN
    end

    subgraph PAR6["Stage 6 — Parallel Independent Verification Gates (Uncached QA)"]
        P6_G1["6A Gate 1 Verifier (Code) — Coverage, Continuity, Zero-Engine-Names, Blindness, Bounds"]
        P6_G2["6B Gate 2 Empirical Challenger (LLM) — Adversarial Audit of Dates, Degrees & Yogas vs. AstroBundle"]
    end

    SEQ0 --> SEQ1 --> SEQ2
    S2_SEL --> P3_NAT & P3_CHA & P3_ANN & P3_TRN
    P3_NAT & P3_CHA & P3_ANN & P3_TRN --> S4_JOIN
    S4_PROB --> S5_PB
    S5_CAN --> P6_G1 & P6_G2
    P6_G1 & P6_G2 --> OUT["Approved Verified Deliverable"]
```

### Why This Exact Sequential vs. Parallel Split Matters

| Stage | Topology | Why Sequential or Parallel? |
|---|---|---|
| **Stage 0 (Preflight)** | **Strictly Sequential** | Must fail closed before spending DB bandwidth or LLM tokens if mandatory inputs (`M1–M8`) are missing. |
| **Stage 1 (Extract & Sanitize)** | **Strictly Sequential** | Downstream workers MUST NEVER touch raw unsanitized tables; single read-only pass guarantees uniform blind isolation and withheld-field stripping. |
| **Stage 2 (System Selector)** | **Strictly Sequential** | Stage 3 workers need to know *which* conditional dasha applies (`chathuraaseethi_sama`), whether `Age >= 36` D9 confirmation is active, and which WeightProfile (`Multi-System` vs. `Tajaka`) governs scoring. |
| **Stage 3 (4 Domain Workers)** | **Parallel Fan-Out (`4x`)** | `Natal Architect`, `Dasha Charter`, `Annual Return`, and `Transit Calendar` read completely disjoint slices of `AstroBundle` and have zero dependency on each other. Running them concurrently cuts wall-clock latency by ~60% and allows independent caching (`natal` vs. `annual` vs. `transit`). |
| **Stage 4 (Convergence Join)** | **Strictly Sequential** | Cannot compute `3-Method Confirmation`, `Rank 3 > Rank 5 Override`, `Radda` vetoes, or numeric `0–100%` likelihood bands until **all four** Stage 3 artifacts have landed. |
| **Stage 5 (Playbook & Output)** | **Strictly Sequential** | Behavioral playbook and narrative explanations must reflect the *final calibrated* inflection windows and traps from Stage 4 so prose never contradicts the probability tables. |
| **Stage 6 (Gate 1 + Gate 2 QA)** | **Parallel Fan-Out (`2x`)** | Automated static/schema Gate 1 (`verify_reading`) and LLM Adversarial Empirical Challenger (Gate 2) are read-only checks over the same finished output and `AstroBundle` — running them in parallel finishes QA in one turn. |

---

## 2. Reusable Shared Agent Catalogue (9 Modular Building Blocks)

Every reusable building block below is specified as a standalone agent or deterministic sub-technique so it can be registered directly in `src/agents/registry.ts`, `src/techniques/catalog.ts`, and `src/techniques/subagentCachePlan.ts`.

### Agent 1 — `shared.blind_data_extractor` *(Deterministic Code)*
- **Purpose:** Executes narrow read-only Prisma `SELECT` queries against the 9 allowed astronomical tables, runs `piece.guard.withhold_and_blind` recursively, and emits a sanitized `AstroBundle` + `CoverageInventory`.
- **Required Input:** `{ kundli_id, as_of_date, horizon: { from, to }, mode: 'blind' | 'calibrated', required_slices: ('natal' | 'dasha_l3' | 'dasha_l4' | 'annual_tp' | 'annual_vp' | 'tajaka_raw' | 'transits_slow' | 'transits_daily')[] }`
- **Output Contract:**
  ```typescript
  interface BlindExtractionOutput {
    kundli_id: string;
    extracted_at: string;
    mode: 'blind' | 'calibrated';
    age_years_at_anchor: number;
    astro_bundle: {
      natal_vargas: Record<'D1' | 'D9' | 'D10' | string, DigestVargaSlice>;
      charakarakas: Record<string, string>;
      points_and_star: DigestPointsStarSlice;
      ashtakavarga: { sav: number[]; bav: Record<string, number[]> };
      dasha_applicable: Array<{ system: string; checked: boolean; applies: boolean | null; rule?: string }>;
      activations: Record<string, ActivationPeriod[]>;
      annual_tp: Record<string, AnnualChartBundle>;
      annual_vp: Record<string, VarshaTajakaBundle>;
      transits: { daily?: DailyTransitRow[]; slow_contacts: TransitContactRow[]; double_transits: DoubleTransitWindow[]; eclipses_and_stations: SkyEventRow[] };
    };
    coverage_inventory: Array<{ system: string; source_table: string; stored_levels: string[]; missing_or_partial: string[]; notes: string }>;
    withheld_audit: { stripped_keys_count: number; withheld_systems: string[]; prohibited_tables_queried: 0 };
  }
  ```
- **Cache Plan:** Ephemeral per run (`scratch/` or in-memory build context); never written to production user tables.

### Agent 2 — `shared.system_selector` *(Deterministic Code)*
- **Purpose:** Reads `age_years_at_anchor`, `dasha_applicable`, `activations`, and `technique_id` to produce the exact dynamic clock list, dual-lordship map, and normalized 100-point `WeightProfile` (per [`02-astrological-systems-selection-and-weightage.md`](./02-astrological-systems-selection-and-weightage.md)).
- **Required Input:** `{ age_years_at_anchor, d1_lagna, dasha_applicable, available_activation_systems, technique_id }`
- **Output Contract:** `{ d9_maturity_active: boolean; rank1_conditional: { system: string | null; reason: string }; selected_clocks: Array<{ system: string; rank: number; weight: number; stored_levels: string[] }>; dual_lordships: { scorpio: ['Ma','Ke']; aquarius: ['Sa','Ra'] }; weight_profile: 'multi_system_a' | 'tajaka_b' }`
- **Cache Plan:** `natal` (`digest_version`) in `technique_outputs`.

### Agent 3 — `shared.natal_career_architect` *(Deterministic Code + Cached LLM)*
- **Purpose:** Performs the one-time **Four-School Career Architecture** (`Parashara`, `Jaimini`, `Sanjay Rath`, `Lunar Astro`), `D1+D9+D10` mutual confirmation, Step 3a debilitation cancellation check (5 classical conditions), 5-System Planetary Avastha effective multiplier table, Rasi/Nakshatra dispositor chains, Pending Karma houses, Rule 0 Multi-Entity Disambiguation, and Mode-of-Earnings audit.
- **Required Input:** `astro_bundle.natal_vargas`, `charakarakas`, `points_and_star`, `ashtakavarga`, `system_selector.d9_maturity_active`, `dual_lordships`. *(Zero timing/horizon data required — keeps output 100% time-invariant!)*
- **Output Contract:** `{ core_anchor_table, avastha_multipliers: Record<Graha, { baladi, jagradadi, effective, sun_proximity, externalizes_via }>, d1_d9_d10_confirmations, cancellation_audits, four_school_synthesis, counterparty_tracks: EntityTrack[], mode_of_earnings_verdict, structural_bottlenecks, evidence_keys: string[] }`
- **Cache Plan:** **`natal` (`digest_version`)** in `reading_findings_cache` + `technique_outputs`. Stable prefix (`>= 1,024` tokens) placed in `parts[0]` with `cachePrefix: true`, `cacheOwner: { userId, kundliId }`, recycled after `45` minutes of inactivity (`informIndividualCacheUsed`). **Reused by ALL 4 techniques (`05`–`08`) with zero recomputation.**

### Agent 4 — `shared.dasha_charter_matrix` *(Deterministic Code)*
- **Purpose:** Builds the **5-Vector Mahadasha Charter** and **`9×9` Antardasha Fruition Matrix** for both the running Mahadasha(s) (Rank 1 Conditional + Rank 2 Vimshottari) and the primary remaining largest Mahadasha (`>= 10` years remaining, plus chronological `bridge` if `< 10` years remain), tagging every `6/8 Shadashtaka`, `2/12 Dwirdwadasha`, `starLordOfMd`, `signDispositorOfMd`, and `Dasha Sandhi` boundary.
- **Required Input:** `astro_bundle.natal_vargas.D1`, `astro_bundle.activations[rank1, vimsottari]`, `as_of_date`.
- **Output Contract:** `{ primary_charter_md, bridge_periods, active_md_charters: Record<System, FiveVectorCharter>, fruition_9x9: Record<MdAdKey, { house_from_md, fruition_class, is_6_8, is_2_12, special_links, tone }>, hurricane_windows: HurricaneWindow[] }`
- **Cache Plan:** `natal` + `as_of_year` in `technique_outputs`.

### Agent 5 — `shared.annual_return_analyst` *(Deterministic Code + Cached LLM)*
- **Purpose:** Parses all `TP` and `VP` annual charts overlapping `horizon`, **always reading raw `kundli_data` `annual.tajaka` (never trusting the buggy `kundli_digest` `VP` `tajakaYogas` flag!)**, extracting `D1/D9/D10` annual lagnas/placements, combustions, `Muntha`/`Varshesha`, all `20` Tajaka Yogas (`Ithasala`/`Kamboola` vs. `Radda`/`Manahoo`/`Easarapha`), `36` Sahams (with parity flags), `tithi_ashtottari` `L1/L2`, `Mudda` `L1/L2`, and `Patyayini` `L1/L2`.
- **Required Input:** `astro_bundle.annual_tp`, `astro_bundle.annual_vp`, `natal_career_architect.core_anchor_table`, `coverage_inventory`.
- **Output Contract:** `{ tp_years: TPYearAnalysis[], vp_years: VPYearAnalysis[], tajaka_yoga_ledger: { deal_makers, deal_blockers }, career_saham_ledger: SahamRow[], annual_dasha_schedules: { tithi_ashtottari, mudda, patyayini }, mudda_patyayini_convergences, missing_annual_fields: string[] }`
- **Cache Plan:** `annual` (valid until next Solar/Tithi Return date) in `reading_findings_cache` + `technique_outputs`.

### Agent 6 — `shared.transit_calendar_builder` *(Deterministic Code)*
- **Purpose:** Compiles the exact chronological sky calendar across `horizon`: slow-planet sign spans (`Sa, Ju, Ra, Ke`), exact slow-planet natal contacts, `Ashtama Shani` / `Sade Sati` boundaries, **Double Transit windows** (joining `step='month'` overlays + `transit_snapshots` since `step='day'` leaves `double_transit` empty), `Bhrigu Bindu` / `K64M` / `KD22` hits, eclipses, slow stations, `Mercury Rx` spans, and (for Tech 08) fast/slow transits crossing active `VP` Saham degrees (`±3°`).
- **Required Input:** `astro_bundle.transits`, `astro_bundle.ashtakavarga`, `astro_bundle.points_and_star`, optional `annual_return_analyst.career_saham_ledger`.
- **Output Contract:** `{ slow_spans, double_transit_windows, exact_natal_contacts, eclipses, retrogrades_and_stations, saham_degree_triggers, daily_or_weekly_index }`
- **Cache Plan:** `transit` / `(kundli_id, horizon)` in `technique_outputs`.

### Agent 7 — `shared.convergence_scorer` *(Deterministic Code — Parameterized by Technique `05` / `06` / `07` / `08`)*
- **Purpose:** The **Sequential Join Engine**. Aligns active periods from `selected_clocks`, `dasha_charter_matrix`, `annual_return_analyst`, and `transit_calendar_builder` into the technique's time buckets (Historical Peaks for `05`, 13 Months for `06`, 56 Canonical Weeks for `07`, or Dual-VP 13M/56W for `08`), evaluates the `WeightProfile` (`02`), enforces the `3-Method Gate`, `Rank 3 > Rank 5 Override`, and `Radda`/Eclipse/`Me Rx` vetoes, and outputs deterministic numeric `0–100%` likelihood bands + Action Modes (`Outreach/Interview` vs. `Offer/Sign/Join` vs. `Hold/Caution`).
- **Required Input:** Outputs of Agents `2, 3, 4, 5, 6` + `technique_id`.
- **Output Contract:** `{ buckets: ScoredTimeBucket[], peak_clusters: InflectionCluster[], trap_windows: TrapWindow[], headline_verdicts: { promotion, job_change, best_time_outreach, best_time_offer, hold_windows } }`

### Agent 8 — `shared.behavioral_playbook_synth` *(LLM Synthesis — Stable Cached Prefix)*
- **Purpose:** Translates the scored buckets, inflection clusters, and structural bottlenecks from Agents `3`–`7` into crisp executive prose, **4-Tier Behavioral Playbook (`Sattvic / Rajasic / Mediocre / Baseline`)**, **Shelter-in-Place vs. Evacuation Protocols**, and **Case-File Narratives** — strictly citing only verified evidence keys from `AstroBundle` with zero invented dates and zero internal engine names.
- **Required Input:** `parts[0]` (cached stable prefix: `natal_career_architect` + `dasha_charter_matrix`), `parts[1]` (dynamic: `convergence_scorer` output + `coverage_inventory` + user question).
- **Output Contract:** `CareerReadingCanonicalOutput` (canonical JSON + rendered Markdown document).

### Agent 9 — `shared.blind_gate_verifier` *(Parallel QA: Gate 1 Code + Gate 2 Adversarial LLM)*
- **Purpose:** Final zero-surprise quality firewall before delivery (detailed in [`04-gaps-quality-controls-and-roadmap.md`](./04-gaps-quality-controls-and-roadmap.md)).
- **Required Input:** Final `CareerReadingCanonicalOutput` + rendered Markdown + `BlindExtractionOutput` (`AstroBundle` + `CoverageInventory`) + extraction script source.
- **Output Contract:** `{ gate1_pass: boolean, gate1_checks: CheckResult[], gate2_pass: boolean, empirical_discrepancies: Discrepancy[], verdict: 'PASS' | 'FAIL_REQUIRES_PATCH' }`

---

## 3. Trace: How Gemini Neon Actually Combined Everything in This Session

To verify that our software DAG accurately mirrors what produced the high-quality readings in this conversation, here is the exact step-by-step sequence Gemini Neon actually executed across the 4 live runs:

| Step | What Gemini Neon Actually Did Live | Mapped Production Software Stage |
|---|---|---|
| **1. Strict Isolation Setup** | Spawned clean-context subagents / `/teamwork` teams blocked from `docs/`, `logs/`, `scratchpad/`, prior readings, and biographical DB tables. | Stage 0 + `piece.guard.withhold_and_blind` |
| **2. Schema & Inventory Discovery First** | Before pulling huge JSON blobs, inspected `kundli_data` `data_type` keys, `kundli_digest` sections, `kundli_activation` systems, and `dasha.applicable` to see *what actually existed* (catching missing `annual.tajaka[2027]`, `L4` cutoff `2027-11-30`, and `Kalachakra L1`-only). | Stage 1 (`CoverageInventory`) |
| **3. Physical Stripping & Compact Ledger Printing** | Stripped `shadbala*`, `moola`, `sudasa`, `kalachakra L2`, PII, and engine identifiers into compact, human-verifiable text/JSON ledgers (`ledger1_charts`, `ledger2_dashas`, `ledger3_annual`, `ledger4_transits`, `tajaka_56week_ledger`) so no raw 31 MB dump ever overflowed reasoning context. | Stage 1 (`Sanitized AstroBundle`) + Stage 3 deterministic builders |
| **4. Anchor Natal Architecture Before Timing** | Established `D1/D9/D10` joint confirmation, `1.00×` Bhadra Mercury vs. `0.025×` Saturn, `D10` `Me↔Ve` NBRY cancellation, `AmK/AK/AL/A10`, `SAV/BAV`, and 3 counterparty tracks *before* looking at a single 2027 date. | Stage 3A (`shared.natal_career_architect`) |
| **5. Overlay Clocks Top-Down (Macro -> Annual -> Micro -> Sky)** | Aligned `Rank 1 Conditional` (`Chaturaseethi Su-Ma -> Su-Me`) + `Rank 2 Vimshottari` (`Ju-Su -> Ju-Mo`) + `Narayana` (`Leo-Tau -> Leo-Gem`) -> overlaid `TP2026/TP2027` or `VP2026/VP2027` (`Sahams` + `Mudda × Patyayini`) -> overlaid daily transits, stations, `Me Rx`, eclipses, and Double Transit `[4,6,10]`. | Stage 3B/3C/3D -> Stage 4 (`shared.convergence_scorer`) |
| **6. Differentiate Promotion vs. Job Change & Apply Veto Filters** | Separated internal promotion vs. external switch (spotting why `VP2026` `Bandhana` + `8H Rajya` caps internal promotion while `7H` exalted `Ju` + `A10/A11` boosts external moves), then applied `Radda`/`Manahoo`/Eclipse/`Me Rx` penalties to separate Outreach vs. Offer/Signing vs. Hold weeks. | Stage 4.2 (Differential Scoring + Veto Filter) |
| **7. Translate Into Action + 4-Tier Playbook** | Wrote calendar-ready action ladders, case files, and 4-Tier Guna playbooks with explicit withheld-data disclosures. | Stage 5 (`shared.behavioral_playbook_synth`) |
| **8. Run Independent Gate 1 + Adversarial Gate 2** | Executed automated verification scripts (`verify_reading_gates.ts` / `verify_reading.ts`) plus independent empirical challenger audits, patching any minor discrepancy before final sign-off. | Stage 6 (`shared.blind_gate_verifier`) |
