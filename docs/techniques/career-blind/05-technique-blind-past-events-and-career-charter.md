# 05 — Technique Specification: Blind Past Events Audit & Multi-Decade Career Charter

> **Proposed Technique ID:** `career.blind_retrospective_charter`  
> **Live Calibration Source:** `sumit_blind_career_reading.md` (`kundli_id: 75b0d618-90b7-4db6-bff8-cc7bb0ed561f`, anchor `2026-12-03`)  
> **Shared Foundation Inherited:** [`00-overview-and-master-flowchart.md`](./00-overview-and-master-flowchart.md) · [`01-mandatory-vs-optional-data-and-assumptions.md`](./01-mandatory-vs-optional-data-and-assumptions.md) · [`02-astrological-systems-selection-and-weightage.md`](./02-astrological-systems-selection-and-weightage.md) · [`03-reusable-agents-and-execution-dag.md`](./03-reusable-agents-and-execution-dag.md) · [`04-gaps-quality-controls-and-roadmap.md`](./04-gaps-quality-controls-and-roadmap.md)

---

## 1. What Makes This Technique Distinct

Unlike tactical 12-month forecasts (`06`, `07`, `08`), **`career.blind_retrospective_charter`** answers two macro questions **completely blind** (zero access to resume, chat history, or life-event logs):
1. **Retrospective Proof of Clock Calibration (`Age 22 -> Present`):** Can the chart's multi-clock machinery independently pinpoint the native's **top 8–12 historical career inflection windows** (first job launch, major promotions, org shocks/resets, company switches, plateaus) so the user can score blind hit-rate (`Hit / Partial / Miss`)?
2. **Multi-Decade Career Charter (`Present -> +25 Years`):** What is the native's core 4-school career architecture, immediate 1/3/6/9/12-month action ladder, approaching **Hurricane / Shelter-in-Place window**, and **Remaining Largest Mahadasha (`>= 10 yr`) Charter**?

---

## 2. Technique-Specific Execution Flowchart

```mermaid
flowchart TD
    S0["Shared Stages 0–2: Preflight + Blind Extract + System Selector — Horizon: birth+20y .. birth+75y"] --> PAR

    subgraph PAR["Stage 3 — Parallel Shared Domain Workers"]
        A1["shared.natal_career_architect — 4-School D1/D9/D10 + Avasthas + Mode-of-Earnings"]
        A2["shared.dasha_charter_matrix — Active Bridge + Primary >=10yr MD Charter + 9x9 Matrix"]
        A3["shared.annual_return_analyst — Historical Peak-Year TP/VP + Current/Next TP"]
        A4["shared.transit_calendar_builder — Historical Slow Transits Age 22..Now + Future 5yr"]
    end

    A1 & A2 & A3 & A4 --> SCAN

    subgraph SCAN["Stage 4 — Unique Technique Joiners (Parallelizable After Stage 3)"]
        R_PEAK["career.retrospective_peak_scanner — Scan Age 22..Now for Top 8–12 Multi-Clock Inflections"]
        F_NOW["career.near_term_tactical_ladder — Current State + 1/3/6/9/12-Month Action Ladder"]
        F_CHARTER["career.remaining_md_charter_synth — Bridge + 10–19yr MD Charter + Hurricane Protocol"]
    end

    R_PEAK & F_NOW & F_CHARTER --> S5["Stage 5: shared.behavioral_playbook_synth — 4-Tier Guna Playbook + BlindCareerCharterOutput"]
    S5 --> S6["Stage 6: Parallel Gate 1 + Gate 2 QA Verification"]
```

---

## 3. Unique Mandatory & Optional Data Deltas (Over `01`)

| Requirement | Mandatory / Optional | Exact Stored Requirement |
|---|---|---|
| **Historical `kundli_activation` (`birth + 20y .. as_of_date`)** | **Mandatory** | `L1 + L2` across `vimsottari`, `narayana`, and applicable conditional dasha (`chathuraaseethi_sama` for Sumit), plus `yogini`/`chara` where stored. |
| **Long-Horizon `kundli_activation` (`as_of_date .. birth + 75y`)** | **Mandatory** | `vimsottari` `L1 + L2` covering at least one full `>= 10`-year Mahadasha starting within 10 years of `as_of_date` (`selectCharterMahadasha`). |
| **Historical Slow-Planet Transits (`birth + 20y .. as_of_date`)** | **Mandatory** | `Saturn`, `Jupiter`, `Rahu`, `Ketu` sign spans and exact natal contacts over `10H/10L`, `9H/AL`, `Moon` (Sade Sati / Ashtama Shani), and `1H`. |
| **Historical Annual `TP` Charts (`TP<year>`)** | **Optional** | Used to confirm top candidate retrospective windows (e.g., `TP2003/2004`, `TP2007`, `TP2012`, `TP2014/2015`, `TP2016/2017`, `TP2020/2021`, `TP2024/2025`). |
| **User Resume / `life_events`** | **STRICTLY FORBIDDEN** | Zero access during generation; compared *only* after output is sealed to compute blind hit-rate. |

---

## 4. Exact Blind Retrospective Peak-Detection Algorithm (`career.retrospective_peak_scanner`)

To reproduce the 10 blind historical windows (`1996–2026`) deterministically without knowing a single biographical fact, scan every 6-month slice from `birth + 21 years` to `as_of_date` and compute a **Multi-Clock Peak Score**:

### 4.1 Peak Scoring Rules (Retrospective Detection)
1. **Macro Dasha Boundary Spike (`+35 pts`):** `L1` Mahadasha transition (Dasha Sandhi ±6 months) in `Vimshottari`, `Applicable Conditional Dasha`, or `Narayana` (`L1` sign entering `10H`, `AL`, `A10`, `2H`, or `6H`).
2. **Double-Significator Convergence (`+30 pts`):** Simultaneous activation of the chart's sovereign `10L` or `AmK` across **two independent dasha families** (e.g., Sumit's `2006–2008` Double Mercury: `Vimshottari Ra–Me` + `Chaturaseethi Ve–Me`!).
3. **Age-36 Navamsha Unlock (`+20 pts`):** Exact window around `birth + 36 years` when a `d9_redeemed` planet (`Ve`, `10L`, or `AmK`) is running in `L2` (e.g., Sumit's `2011–2012` `Ra–Ve` + Sade Sati exit).
4. **Slow-Planet Exact Contact / Station on Natal Career Spine (`+20 pts`):**
   - `Jupiter` transiting `10H` or stationing within `<= 1°` of natal `10L` (e.g., `2005-06-05` `Ju` stationary `0.31°` from natal `Me`!).
   - `Saturn` return, exact hit on `Su`/`Mo`/`10L`, Sade Sati peak, or `Ashtama Shani` onset.
   - `Rahu`/`Ketu` exact hit (`<= 1°`) on natal `10L` or `AL` (e.g., `Ra` on `Me` `2015-04`; `Ke` on `Me` `2024-08`).
5. **Annual `TP` Confirmation (`+15 pts`):** `TP` Lagna = natal `10H`/`1H`/`A10`, or `10L`/`Su`/`Ju` occupying `TP H10` (or `TP.D10 10L` debilitated in `H8` for plateau/friction).

### 4.2 Archetype Classification Matrix
Select the **top 8–12 non-overlapping local maxima** (minimum `12` months separation) and assign an event archetype deterministically:

| Dominant Signal Cluster | Assigned Blind Archetype |
|---|---|
| `Age 21–25` + `10L/11L/12H` MD/AD launch + `10H` Narayana/nodal hit | **Career Launch / First Major Job / Geographic or MNC Pivot** |
| `10L` or `AmK` double-clock convergence + `Ju` on `10H/10L` + strong `TP H10` | **Breakthrough Elevation / Promotion / Compensation Jump** |
| `6/8 Shadashtaka` or `Ra–Ke` nodal cut + `Sa` exact on `Su/Mo/10L` + Sade Sati peak | **Acute Career Turbulence / Reorg / Forced Pivot or Reset** |
| `Dasha Sandhi` (closing 18-yr/16-yr MD) + `Rahu` on natal `10L` | **Major Chapter Transition / Strategic Company or Role Switch** |
| `10L` in `6/8` from MD + `Sa` in `M6` (good) + `Chaturaseethi` MD shift | **High-Stakes Move / Scope Expansion Amid High Stress** |
| `Ke` over `10L` & `AL` + `Ashtama Shani` + `D10`-weakened AD lord + `TP.D10 10L` in `H8` | **Plateau / Credit Gap / Boss Friction & Restless Detachment** |

---

## 5. Remaining Largest Mahadasha Charter & Hurricane Evacuation Rules

- **Primary Charter Rule (`selectCharterMahadasha`):** If the current `Vimshottari` MD has `>= 10` years remaining, chart it directly; if `< 10` years remain (Sumit's `Jupiter MD` has `5.1` years left), map the remaining sub-periods as the **`Chronological Bridge`** (`Ju–Su`, `Ju–Mo`, `Ju–Ma`, `Ju–Ra`) and chart the **next `>= 10`-year MD** (`19-year Saturn MD 2032–2051`) across all **5 Vectors** (`Occupied House/Arudhas`, `Sign Dispositor`, `Nakshatra Lord`, `Lordships/Co-Lordship/Drishti`, `Yogi/Avayogi`) + `9×9` Fruition Matrix.
- **Hurricane Evacuation Trigger:** Any upcoming AD where `isShadAshtaka68 === true` AND (`Dasha Sandhi` OR `12H/8H/KD22/K64M` activation — e.g., Sumit's `Ju–Ra` `2029-08-24..2032-01-16`) MUST generate a **Shelter-in-Place / Evacuation Protocol** with lead-time preparation milestones 12–18 months ahead.

---

## 6. Technique-Specific Output Schema Delta (`BlindCareerCharterOutput`)

Extends `CareerReadingCanonicalOutput` (`04` §4) with:
- `retrospective_audit`: `Array<{ rank: 1..12, from, to, age_band, multi_clock_triggers, peak_score, predicted_archetype, blind_score_slot: 'Hit' | 'Partial' | 'Miss' | null }>`
- `action_ladder_1_3_6_9_12m`: `Array<{ bucket: '1m'|'3m'|'6m'|'9m'|'12m', from, to, directive, evidence_keys }>`
- `mahadasha_charter`: `{ bridge_periods[], primary_charter_md, five_vectors, fruition_table[], hurricane_protocol }`
