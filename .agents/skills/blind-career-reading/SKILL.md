---
name: blind-career-reading
description: >-
  Executes a 100% blind, read-only, multi-school and Tajaka Varshaphala career reading
  using the Unified Adaptive Blind Career Engine (09) strictly from stored astronomical
  database tables. Use whenever running a blind career forecast, retrospective career audit,
  promotion/job-change/venture timing analysis, or benchmarking reading accuracy without
  biographical or local-doc contamination.
---

# Blind Career Reading (Unified Adaptive Engine)

> **Full Reference Spec:** [`docs/techniques/career-blind/09-unified-adaptive-blind-career-engine.md`](../../../docs/techniques/career-blind/09-unified-adaptive-blind-career-engine.md)  
> **Strict Isolation Rule:** During a blind run, never read `multi-school-jyotish-reading/SKILL.md` (contains reference-native biographical examples), non-`09` `docs/`, `logs/`, `scratchpad/`, `evals/`, `tests/`, git history, prior readings, or biographical/prior-reading DB tables.

## Mandatory Execution Procedure

1. **Stage 0 — Fail-Closed Preflight & Birth-Time Cusp Guard (`B1`):**
   - Verify `kundlis` (`queue_status='completed'`, `facts_status='ready'`, `digest_status='ready'`) and mandatory tables `M1–M8`.
   - Convert `D1`, `D9`, and `D10` Lagna cusp distances into **equivalent birth-time minutes** (`D1`: `deg * 4 min`; `D9`: `(deg / 9) * 4 min`; `D10`: `(deg / 10) * 4 min`).
   - If `min_to_cusp < 5 min` on `D9` or `D10` (or birth time is rounded `:00`/`:15`/`:30`/`:45` near a cusp), set `CUSP_CAUTION`, halve divisional-only weight, suppress `L4` (Sookshma) reliance, and emit a 3-event BTR verification check.

2. **Stage 1 — Strictly Scoped Read-Only Extraction & Hygiene Sanitizer:**
   - Query **only** the 9 allowed astronomical tables (`kundlis` chart columns only via explicit Prisma `select`, `kundli_data`, `kundli_facts`, `kundli_digest`, `kundli_activation`, `kundli_transit_overlays`, `transit_snapshots`, `transit_instants`, `transit_range_skies`).
   - **Mandatory `kundli_id` Scope:** Filter **all 7 kundli-scoped tables** — explicitly including `transit_snapshots` — with `where: { kundli_id }` to prevent cross-chart contamination.
   - **Mandatory Raw Bypasses:** Read raw `kundli_data` `annual.tajaka` directly (bypassing corrupted `kundli_digest` `VP` `tajakaYogas`/`muntha`); join `step='month'` overlays + `kundli_id`-scoped `transit_snapshots` for `double_transit`.
   - **Physical Stripping & Zero Estimation:** Strip `shadbala*`, `moola`, `sudasa`, `kalachakra L2+`, PII, and internal engine tokens (`Radha`, `pyjhora`, `jhora`). Record every absent layer as `NOT STORED` in `CoverageInventory` — never estimate or compute astrology in Node.
   - **Location Routing:** Cast Natal/TP/VP per stored birthplace coordinates; align calendar day boundaries, station timestamps, and tactical daily windows to `current_location` when supplied (else explicitly state birthplace timezone).

3. **Stage 2 — Adaptive Routing (`B2`–`B5`) & Rath/Rao Career Reference Table:**
   - Read live `dasha.applicable` (`checked === true && applies === true`) for `0_cond` (`Vim 35%`), `1_cond` (`Rank 1 Cond 25%`), or `2+_cond` (`18% / 10%`) weighting.
   - Apply Age-Tiered Varga gate (`18–25` launch, `26–35` ramped `D9`, `36–55` full `D1+D9+D10`, `56+` legacy + strict vitality).
   - Compute the **Full Career Reference Table**: `10th` from `Lagna`, `Moon`, `Sun`, `AL`, `Karakamsa`, **`Ghati Lagna` (`GL`)**, **`Hora Lagna` (`HL`)**, **`Paka Lagna`**, **`11th` vs. `12th` from `AL`** (income vs. drain), **`10L` Navamsha dispositor**, **`Badhaka` from Lagna**, and `D5` (authority) when stored.
   - Auto-classify Career Archetype (`Salaried`, `Founder`, `Independent/Creator`, `Public/Academic`, `Hybrid Multi-Track`) before choosing sub-questions; score Track 1 & Track 2 separately for Hybrid charts.

4. **Stage 3 — Dual-Clock + Annual Divisional Sweep:**
   - Evaluate active `TP(Y)` and `TP(Y+1)` across stored career-relevant TP vargas (**`D1, D2, D5, D6, D10, D11, D24, D30`** in `kundli_digest` `TP<Y>.D*`) plus `tithi_ashtottari`.
   - Evaluate `VP(Y)` and `VP(Y+1)` via raw `annual.tajaka`, `36` Sahams (with inline parity caveats), and `Mudda × Patyayini` (`L1/L2`).
   - Run **Vitality & Runway Gate (`B7`)**: `Shoola`, `6/8 Shadashtaka`, `K64M/K64L/KD22/BB`, and `2L` cashflow buffer.

5. **Stage 4 — Reproducible Scoring & Stage 4.5 Ensemble Arbiter (`B6`):**
   - Implement scoring in a single reproducible TypeScript script in `scratch/` (never hand-edited draft JSONs).
   - Apply the **4-Stage Hierarchical Funnel** (*Promise & `AL` Income/Drain → Primary Career Dasha → Annual Return + `Radda` Veto → Exact Transit Trigger*) alongside `0.55/0.45` (`VP` tajaka stored) vs. `0.65/0.35` (`VP` tajaka `NOT STORED`).
   - Guard `DIVERGENT_TACTICAL_BREAKOUT` with `&& !hasEclipse && !hasMeRx && !hasTripleTrap`, and pause `offer_sign_join` when `Sa` is within `<= 0.5°` of `BB`.

6. **Stage 5 & 6 — DOCX-Safe Tables & Mandatory Independent QA:**
   - Escape or replace internal `|` characters inside Markdown table cells so every row matches its header pipe count for `scripts/md-to-docx.py`.
   - Audit every completed reading with [`jyotish-reading-qa-auditor`](../jyotish-reading-qa-auditor/SKILL.md) in a fresh isolated context before delivery.
