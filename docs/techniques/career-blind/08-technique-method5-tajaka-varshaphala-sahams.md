# 08 — Technique Specification: Method 5 — Tajaka Varshaphala + Sahams + Mudda / Patyayini

> **Proposed Technique ID:** `career.method5_tajaka_varshaphala`  
> **Live Calibration Source:** `sumit_tajaka_varshaphala_career_reading_dec2026_dec2027.md` (`kundli_id: 75b0d618-90b7-4db6-bff8-cc7bb0ed561f`, `VP2026` + `VP2027`, `56` weeks `W01–W56`, `13` months)  
> **Shared Foundation Inherited:** [`00`](./00-overview-and-master-flowchart.md) · [`01`](./01-mandatory-vs-optional-data-and-assumptions.md) · [`02`](./02-astrological-systems-selection-and-weightage.md) · [`03`](./03-reusable-agents-and-execution-dag.md) · [`04`](./04-gaps-quality-controls-and-roadmap.md)

---

## 1. What Makes Method 5 Distinct

While Techniques `05`–`07` center on multi-decade natal dasha stacks, **Method 5 (`Tajaka Varshaphala + Sahams + Mudda / Patyayini`)** treats each **Solar Return year (`VP(Y)` and `VP(Y+1)`)** as a self-contained 12-month contract clock. Its unique superpower is **spotting "blocked, stalled, or cancelled deals" (`Radda` / `Manahoo` / `Easarapha` / `Duhphali Kutta` / `Bandhana Saham`)** that look superficially attractive on natal dashas alone—while having a deliberately narrower view of multi-decade arcs.

---

## 2. Technique-Specific Execution Flowchart

```mermaid
flowchart TD
    S0["Shared Stages 0–2: Preflight + Blind Extract (Dual VP + Raw Tajaka + 36 Sahams + Mudda/Patyayini) + System Selector (Model B)"] --> PAR

    subgraph PAR["Stage 3 — Parallel Tajaka & Sky Workers"]
        T3A["shared.natal_career_architect — Minimal Natal Anchor (D1/D10 Lagnas & 10H/10L for Varsha Mapping)"]
        T3B["shared.annual_return_analyst (PRIMARY) — Raw annual.tajaka (BYPASS buggy digest!) + VP(Y)/VP(Y+1) D1/D9/D10 + 36 Sahams"]
        T3C["tajaka.annual_dasha_aligner — Mudda L1/L2 x Patyayini L1/L2 Exact Date Matrix"]
        T3D["shared.transit_calendar_builder — Daily 9-Planet Transits Over Varsha Houses & Active Saham Degrees (+-3 deg)"]
    end

    T3A & T3B & T3C & T3D --> VETO

    subgraph VETO["Stage 4 — Tajaka Convergence & Blocked-Deal Veto Engine (Sequential)"]
        V1["4.1 Contrast VP(Y) Tail vs VP(Y+1) Launch — Lagna vs Natal D10, Muntha/Varshesha, Saham Migrations"]
        V2["4.2 Partition Tajaka Yogas — Deal-Makers (Clean Ithasala/Kamboola) vs Deal-Blockers (Radda/Manahoo/Easarapha)"]
        V3["4.3 Score Mudda x Patyayini Windows via Model B — Apply -25%..-40% Hard Veto on Radda/Manahoo Collisions"]
        V4["4.4 Map Exact Saham Transit Ignitions (Karya Siddhi, Rajya, Karma, Vyaapaara, Laabha, Bandhana, Paradesa)"]
        V5["4.5 Emit 13-Month Matrix + 56-Week Tactical Table + Blocked-Deal Case Files"]
        V1 --> V2 --> V3 --> V4 --> V5
    end

    V5 --> S5["Stage 5: shared.behavioral_playbook_synth — Outreach vs Offer vs Radda-Trap Calendar + 4-Tier Playbook"]
    S5 --> S6["Stage 6: Gate 1 + Gate 2 Verification (Confirm Raw annual.tajaka Used & Zero Missing-Year Estimation)"]
```

---

## 3. Critical Stored-Data & Bypass Rules Specific to Method 5

1. **Mandatory Raw `kundli_data` Bypass (`GAP-1`):** NEVER read `tajakaYogas` or `muntha.house` from `kundli_digest` (`VP2026.D1`) until `GAP-1` is fixed; ALWAYS extract directly from `kundli_data` `annual.tajaka[year=<Y>]`.
2. **Dual Solar-Return Boundary Handling (`VP2026` -> `VP2027`):** Because Sumit's Solar Return occurs on **September 6** (`2026-09-06 16:37` -> `2027-09-06 22:46`), any 13-month horizon `Dec 2026 – Dec 2027` spans **two completely different Solar Return charts** (`VP2026` Capricorn Lagna through `Sep 6, 2027`; `VP2027` Taurus Lagna = Natal `D10` Lagna from `Sep 6, 2027` onward). The technique MUST always extract and compare **both** years!
3. **Zero-Estimation Disclosure on Partial `VP(Y+1)` Data (`GAP-2`, `GAP-4`, `GAP-7`):**
   - If `annual.tajaka[year+1]` is absent, report `Muntha` and `Tajaka Yogas` as `NOT STORED` for `VP(Y+1)` and cite only stored `annual.varsha[year+1]` flags (`year_lord_retrograde`, `year_lord_combust`, `year_lord_motion_state`), `D1/D9/D10`, `36` Sahams, `Mudda`, and `Patyayini`.
   - If annual `Panchavargiya Bala` / `Pancha Adhikaris` are absent, use stored Varsha `cheshta_bala` + dignities + natal `strength.harsha[]` (explicitly labeled natal reference).
   - Flag stored Saham formula parities transparently (`Rajya === Pithri`, `Vyaapaara === Sathru`, `Karyasiddhi === Sa + 30°`).

---

## 4. Blocked-Deal (`Radda` / `Manahoo` / `Easarapha`) & Convergence Rules

Method 5 scores each window using **Model B (`02` §3.2)** with three specialized diagnostic filters:

### 4.1 Deal-Closing vs. Blocked-Deal Filter
| Stored Tajaka Condition | Effect on Promotion / Job-Change Score | Decision Rule |
|---|---|---|
| **Clean `Ithasala + Kamboola`** (zero `Radda`/`Manahoo`/`Easarapha`, e.g., `VP2026` `Moon 7L ↔ Exalted Munthesha Jupiter`) | **`+20% to +30%`** when either planet leads `Mudda` or `Patyayini` | **Primary Closing Window** (`May 17–Jun 9`: exact `Mudda Ju × Pat Ju`!). |
| **`Ithasala` Tainted by `Radda`** (e.g., `Moon–Mars` or `Moon–Saturn` with `Sa Vakra`) | **`-25% to -35%` Hard Veto** when both planets activate simultaneously | **Blocked / Reversed Deal Trap:** Do not resign on verbal promises; expect budget freeze / rescission on first pass (`Mar 2–24`: `Mudda Ma × Pat Mo`!). |
| **`Poorna Ithasala` Tainted by `Manahoo`** (e.g., `Sun–Jupiter` in `8H Leo` with `Rajya Saham`) | **`-20% to -30%`** on internal promotion closure | **Boardroom / Reorg Intervention:** Executive-sponsored deal hits sudden structural snag; require written milestones + parallel external track. |
| **Triple Trap (`Radda + Manahoo + Duhphali Kutta`, e.g., `Sun–Mars`)** | **`-35% to -40%` Hard Veto** | **Strict Do-Not-Push / Do-Not-Escalate Window** (`Jan 13–31`, `May 9–16`). |
| **`Easarpha / Ishrafa` (Separating Pair)** (e.g., `Ju–Sa`, `Me–Ju`) | `-10%` on legacy/stale threads | **Missed Boat Indicator:** Stop chasing stale 2026 internal requisitions; pivot to fresh external pipelines. |
| **`Bandhana Saham` Within `3°` of `10L`** (e.g., `VP2026` `5°36' Li` beside `10L Ve 3°06' Li`) | Caps passive internal promotion (`<= 50%`) | **"Golden Handcuffs" Warning:** High retention/comfort in current seat without commensurate title upward mobility until `VP(Y+1)` shifts `Bandhana` out of `10H`. |

### 4.2 Career Saham Routing Table (Exact House Interpretation)
- **Promotion & Rank Accelerators:** `Rajya` (authority/title), `Gaurava` (prestige), `Yashas` (fame), `Punya` (fortune), `Karya Siddhi` (undertaking success) — strong when placed in `1H / 9H / 10H / 11H` (e.g., `VP2027` moves `Karya Siddhi` & `Gaurava` into `1H` and `Rajya` & `Artha` into `9H`!).
- **External Switch & Commercial Deal Accelerators:** `Paradesa` (out-of-org / distant move in `10H` or `2H`), `Vyaapaara` (deals), `Asha` (ambition in `7H`), `Karma` & `Laabha` in `11H/5H/8H` (signing bonus/equity).
- **Transit Ignition Rule:** When transiting `Su`, `Me`, `Ve`, `Ma`, or `Ju` passes within `±3°` of an active Career Saham during a supportive `Mudda × Patyayini` window, promote that exact week to a **Peak Outreach** or **Peak Closing** trigger.

---

## 5. Technique-Specific Output Schema Delta (`TajakaCareerReadingOutput`)

Extends `CareerReadingCanonicalOutput` (`04` §4) with:
- `dual_varsha_comparison`: `{ vp_current, vp_next, structural_shifts[] }`
- `tajaka_yoga_ledger`: `{ deal_makers[], deal_blockers[], negative_checks[] }`
- `career_saham_ledger`: `Array<{ saham, vp_current_pos, vp_next_pos, lord_status, parity_caveat, transit_ignition_dates[] }>`
- `annual_dasha_matrix`: `{ mudda_l1_l2[], patyayini_l1_l2[], convergence_windows[], radda_collision_traps[] }`
- `monthly_13m_matrix` + `weekly_56w_table` + `blocked_deal_case_files[]`.
