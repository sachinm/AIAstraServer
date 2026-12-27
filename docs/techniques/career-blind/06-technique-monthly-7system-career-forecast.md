# 06 — Technique Specification: Monthly 7-System Career Forecast (`Dec 2026 – Dec 2027`)

> **Proposed Technique ID:** `career.monthly_7system_forecast`  
> **Live Calibration Source:** `sumit_career_reading_dec2026_dec2027.md` (`kundli_id: 75b0d618-90b7-4db6-bff8-cc7bb0ed561f`, 13 months `Dec 2026 – Dec 2027`, Gate 1 `6/6 PASS`, Gate 2 `PASS`)  
> **Shared Foundation Inherited:** [`00`](./00-overview-and-master-flowchart.md) · [`01`](./01-mandatory-vs-optional-data-and-assumptions.md) · [`02`](./02-astrological-systems-selection-and-weightage.md) · [`03`](./03-reusable-agents-and-execution-dag.md) · [`04`](./04-gaps-quality-controls-and-roadmap.md)

---

## 1. What Makes This Technique Distinct

**`career.monthly_7system_forecast`** answers a focused **12-to-13-month strategic question** at **monthly cadence**:
- **(a) Chance of Promotion** (monthly rating + numeric `0–100%` band)
- **(b) Chance of Job Change** (monthly rating + numeric `0–100%` band)
- **(c) Best Time to Look for a New Job** (ranked **Tier 1 Peak**, **Tier 2 Tactical**, and **Tier 3 Hold / Shelter-in-Place** windows with exact intra-month dates)

Its defining constraint is **explicit 7-system overlay transparency** across:
1. **Transits (Gochara)**
2. **Yearly Tithi Pravesha (`TP`)** *(with Varsha context where stored)*
3. **Applicable Conditional Dasha** *(e.g., `Chaturaseethi Sama` for Sumit)*
4. **Vimshottari Dasha**
5. **Narayana Dasha**
6. **Kaala / Kalachakra Dasha** *(explicitly distinguishing `kaala L1–L3` vs. `kalachakra L1`-only with `L2` absent & withheld)*
7. **Yogini Dasha**

---

## 2. Technique-Specific Execution Flowchart

```mermaid
flowchart TD
    S0["Shared Stages 0–2: Preflight + Blind Extract (13-Month Slice) + System Selector (Model A)"] --> PAR

    subgraph PAR["Stage 3 — Parallel Shared Domain Workers"]
        A1["shared.natal_career_architect — Cached 4-School + Avasthas + Counterparty Tracks"]
        A2["shared.dasha_charter_matrix — Active L1/L2/L3 Charters & 9x9 Fruition"]
        A3["shared.annual_return_analyst — TP2026 + TP2027 D1/D10 + tithi_ashtottari + VP Context"]
        A4["shared.transit_calendar_builder — Monthly Double Transit + Slow Spans + Eclipses + Me Rx"]
    end

    A1 & A2 & A3 & A4 --> BUCKET

    subgraph BUCKET["Stage 4 — Monthly 7-System Convergence Engine (Sequential)"]
        M1["4.1 Build 13 Canonical Month Slices — Dec 2026 .. Dec 2027"]
        M2["4.2 Overlay All 7 Systems Per Month — L1/L2/L3 + TP Sub-Period + Sky Events"]
        M3["4.3 Score Separate Vectors: (a) Promotion % vs (b) Job Change % via Model A + 3-Method Gate"]
        M4["4.4 Classify (c) Search Tiers: Tier 1 Peak / Tier 2 Tactical / Tier 3 Hold + Intra-Month Sweet Spots"]
        M1 --> M2 --> M3 --> M4
    end

    M4 --> S5["Stage 5: shared.behavioral_playbook_synth — 13-Month Matrix + Deep Monthly Forensic Entries + Risk Protocol"]
    S5 --> S6["Stage 6: Gate 1 (6/6 Structural/Purity Checks) + Gate 2 Empirical Challenger"]
```

---

## 3. Unique Mandatory & Optional Data Deltas (Over `01`)

- **Mandatory:** Stored `L1–L3` across the full 13-month window for `vimsottari`, `narayana`, `yogini`, `kaala`, and applicable conditional dasha (`chathuraaseethi_sama`); `TP` `D1/D10` + `tithi_ashtottari` for both birthday years overlapping the horizon (`TP2026` & `TP2027`); slow-planet transits, `Double Transit` windows, eclipses, and `Me Rx` spans.
- **Explicit Gap Handling (`Kaala` vs. `Kalachakra` & `TP` Nulls):**
  - Pull `kaala` (`L1–L3` from `kundli_activation`; `L1–L4` from `kundli_data`) and integrate at `L1–L3`.
  - Inspect `kalachakra`: confirm `L1`-only (`levels: 1`, `children: []`), cite `L1` strictly as macro backdrop, and **explicitly disclose `Kalachakra L2` absent & withheld**.
  - Disclose `TP2026`/`TP2027` `yearLord: null` and `muntha: null` without estimating them.
- **Pruned vs. Weekly (`07`):** Full `L4` (Sookshma) sub-periods and daily `D9/D30` transit instants are **NOT required** for monthly granularity—pruning them trims extractor payload size by `>70%` without affecting monthly accuracy.

---

## 4. Monthly 0–100% Probability Rubric & Tier Classification

For each month $m \in \{1..13\}$, compute two independent scores using **Model A (`02` §3.1)** and the **Promotion vs. Job-Change Differential Matrix (`02` §4)**:

| Score Band | Label | Required Astrological Evidence Threshold |
|---|---|---|
| **`65–75%`** | **Peak / High** | **>= 3 independent families aligned** (Rank 1/2 career lord + Narayana/TP + transit trigger/Double Transit), zero unmitigated `Me Rx` or eclipse dominating the full month. |
| **`50–64%`** | **Mod–High** | **2–3 families aligned**, or 3 families present with a partial month drag (e.g., `Me Rx` mid-month, combustion in `TP`, or `Ashtama Shani` friction). |
| **`35–49%`** | **Moderate** | **2 families supportive** (e.g., Rank 2 + TP), or mixed push/pull (high search energy under `6H`/`8H` pressure without clean `10H`/`11H` closing support). |
| **`20–34%`** | **Low–Mod** | **1 family supportive** or strong structural brake (`Ju Rx` in `8H` `BAV=2`, `Ashtama Shani`, `6/8` grind) capping conversion to prep/research only. |
| **`0–19%`** | **Low / Blocked** | **0–1 supportive families** + active multi-malefic obstruction (double eclipses + `Me Rx` + `Ju/Ma Rx` in `8H`). |

### Action Tier Classification for `(c) Best Time to Look`
- **Tier 1 Peak Windows:** Months with `Job Change >= 60%` AND Rank 1/2 `10L`/`AmK` + `A10/A11` + non-combust `Me` active (with exact intra-month sub-dates carved around any `Me Rx` or eclipse).
- **Tier 2 Tactical Windows:** Months with `35–55%` score + benefic `L3`/`TP` opening (e.g., `Ju-Su-Ve` + `TP26 Ju` in April–May) — ideal for quiet networking, pipeline building, and benchmarking.
- **Tier 3 Hold / Shelter-in-Place Windows:** Exact intra-month spans of `Me Rx`, `8H/2H/AL` eclipses, `6/8` nodal cuts (`Ju-Su-Ke`), or `Sa/Ju` stations near `BB/K64M`.

---

## 5. Technique-Specific Output Schema Delta (`MonthlyCareerForecastOutput`)

Extends `CareerReadingCanonicalOutput` (`04` §4) with:
- `monthly_matrix`: `Array<13>` (`December 2026` .. `December 2027`), each containing all 7 active clock strings, `(a) promotion_band`, `(b) job_change_band`, `(c) action_tier`, `intra_month_sweet_spots[]`, `intra_month_hold_dates[]`, and `forensic_drivers`.
- `overlay_coverage_register`: Explicit row per all 7 systems + mandatory `Kaala`/`Kalachakra` & `withheld` audit section.
