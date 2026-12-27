# 07 — Technique Specification: Weekly 56-Week Tactical Career Forecast (`W01–W56`)

> **Proposed Technique ID:** `career.weekly_56week_tactical`  
> **Live Calibration Source:** `sumit_weekly_career_reading_dec2026_dec2027.md` (`kundli_id: 75b0d618-90b7-4db6-bff8-cc7bb0ed561f`, `56` canonical weeks / `396` days `2026-12-01..2027-12-31`, Gate 1 `9/9 PASS`, Gate 2 `CHALLENGE PASSED`, `0` empirical discrepancies)  
> **Shared Foundation Inherited:** [`00`](./00-overview-and-master-flowchart.md) · [`01`](./01-mandatory-vs-optional-data-and-assumptions.md) · [`02`](./02-astrological-systems-selection-and-weightage.md) · [`03`](./03-reusable-agents-and-execution-dag.md) · [`04`](./04-gaps-quality-controls-and-roadmap.md)

---

## 1. What Makes This Technique Distinct

**`career.weekly_56week_tactical`** increases temporal resolution from 13 monthly buckets (`06`) to **56 continuous calendar weeks (`W01–W56`, `396` days)** for **practical personal decision-making**:
1. Every single week receives **numeric `0–100%` likelihood bands** for both **(a) Chance of Promotion** and **(b) Chance of Job Change**.
2. Question **(c) ("best time to look for a new job")** is strictly **split into two operational modes** (plus Hold):
   - **Mode 1 — Active Outreach, Networking & Interviewing**
   - **Mode 2 — Offer, Negotiation, Signing & Joining**
   - **Mode 3 — Hold / Caution / Do-Not-Sign**
3. **Strict Micro-Resolution & Horizon Honesty:** Integrates `L4` (Sookshma) sub-periods and daily 9-planet transits (`step='day'`) across `W01–W52`, and **explicitly flags `L4: N/A` on `W53–W56`** once stored `L4` stops at `deep_to = 2027-11-30` — zero extrapolation.
4. Groups decisive weeks into **10 Inflection Clusters** with forensic narratives so the user can plan their calendar like an executive campaign.

---

## 2. Technique-Specific Execution Flowchart

```mermaid
flowchart TD
    S0["Shared Stages 0–2: Preflight + Blind Extract (396-Day Daily + L4) + System Selector (Model A)"] --> PAR

    subgraph PAR["Stage 3 — Parallel Shared Domain Workers"]
        A1["shared.natal_career_architect — Cached 4-School + Avasthas + 3 Counterparty Tracks"]
        A2["shared.dasha_charter_matrix — Active L1..L4 Trees + deep_to Cutoff Audit"]
        A3["shared.annual_return_analyst — TP2026/TP2027 + tithi_ashtottari L1/L2 + VP Context"]
        A4["shared.transit_calendar_builder — 396-Day Daily 9-Planet + Stations + Eclipses + Monthly Double Transit"]
    end

    A1 & A2 & A3 & A4 --> WK

    subgraph WK["Stage 4 — 56-Week Tactical Slicer & Mode Classifier (Sequential)"]
        W1["4.1 Generate Canonical 56 Weeks — W01 (Dec 1-6, 6d), W02..W55 (Mon-Sun 7d), W56 (Dec 20-31, 12d split)"]
        W2["4.2 Attach Active L1..L4 Clocks + TP L2 + Daily Sky Events Per Week — Flag L4: N/A Past deep_to"]
        W3["4.3 Apply Weekly Modulation Deltas to Monthly Baseline -> (a) Promotion % & (b) Job Change % Bands"]
        W4["4.4 Classify Weekly Mode: Outreach/Interview vs Offer/Sign/Join vs Hold/Caution"]
        W5["4.5 Detect Top 8–10 Multi-Week Inflection Clusters (Peaks & Category-4 Traps)"]
        W1 --> W2 --> W3 --> W4 --> W5
    end

    W5 --> S5["Stage 5: shared.behavioral_playbook_synth — 56-Week Decision Table + 10 Cluster Case Files + 4-Tier Playbook"]
    S5 --> S6["Stage 6: Parallel Gate 1 (9/9 Continuity & DB Checks) + Gate 2 Empirical Challenger"]
```

---

## 3. Canonical Week-Splitting & `L4` Horizon Boundary Rules

To guarantee deterministic continuity (`396` days with zero gaps and zero overlaps):
- **`W01`:** Partial opening week from `horizon.from` (`2026-12-01` Tue) through the first Sunday (`2026-12-06`, `6` days).
- **`W02–W55`:** Exact `Monday–Sunday` 7-day calendar blocks.
- **`W56`:** Closing tail (`2027-12-20` Mon through `2027-12-31` Fri, `12` days), annotated with an internal split (`Dec 20–23` pre-`Sa` station vs. `Dec 24–31` post-`Sa` direct station) when a major station occurs inside the tail week.
- **`L4` Boundary Law:** Check `deep_to` on each dasha system (`2027-11-30` for Sumit, with last stored `L4` intervals ending `12-01`, `12-02`, or `12-09`). For every week past the last stored `L4` end date (`W53` partial, `W54–W56`), the table cell MUST print `L4: N/A` and rely strictly on `L3` + `TP L2` + daily transits.

---

## 4. Weekly Modulation Deltas & Outreach vs. Offer Mode Rules

Starting from the month's structural baseline (`06` §4), each week receives deterministic micro-adjustments:

### 4.1 Weekly Likelihood Band Modulators
| Weekly Micro-Trigger | Promotion Delta | Job-Change Delta | Effect on Weekly Action Mode |
|---|---|---|---|
| **Exact `10L`/`AmK`/`11L` `L3` or `L4` onset** (e.g., `Chaturaseethi Su-Me-Me`, `TP27 Me`, `Yogini Su-Me`) | **`+10% to +15%`** | **`+10% to +15%`** | Upgrades to **Offer/Sign** if sky is clean |
| **Exact `Ju` ingress into `10H` (`BAV=6`) + `Double Transit [4,6,10]`** | **`+15% to +20%`** | **`+10%`** | Peak **Promotion + Closing** window (`W51–W53`) |
| **`Ju` exact contact on natal `Ve`/`Su`/`Mo` (`AL`)** | **`+8% to +12%`** | **`+8%`** | Strong sponsorship, callbacks, final-round traction |
| **Direct `Me` / `Ma` ingress into `10H` or `7H`/`A10`** | `+5%` | **`+10%`** | Accelerates **Outreach & Interviewing** velocity |
| **Exact `Me Rx` window (`Feb 9–Mar 3`, `Jun 10–Jul 5`, `Oct 7–28`)** | `-10%` | `-5%` *(outreach ok for warm leads)* | **Demotes Offer/Sign -> Hold or Warm Re-Engage Only** |
| **Solar/Lunar Eclipse on `8H/2H/AL` (`±7d`, esp. `Aug 2` Total Solar Eclipse over natal `Sa`)** | **`-15% to -25%`** | `+5%` *(push/friction)* / **`-25%` on safe signing** | **Hard Override -> Hold / Do-Not-Sign (`W36–W38`)** |
| **`Sa` station (`±5d`) or exact `BB (359.999°)` / `Ju` contact (`Jun 3–6`, `Oct 15–20`, `Dec 24`)** | **`-10% to -15%`** | `-10%` | **Caution / Audit** (avoid hasty resignations or ultimatums) |

### 4.2 Strict Separation Rule for Question (c)
- **Outreach / Networking / Interviewing (`outreach_interview`):** Fires when `3H/6H/7H` clocks or `Me`/`Ma` direct transit support communication and interview momentum, *even if* macro closing gates are not yet open (`W04–W05`, `W09`, `W14–W18`, `W31–W35`, `W39–W40`, `W47–W50`).
- **Offer / Negotiation / Signing / Joining (`offer_sign_join`):** Requires **zero active `Me Rx`**, **zero active eclipse orb (`±5d`)**, and **>= 2–3 aligned `10H/11H/2H/A10/A11` clocks** (`W20–W24`, **`W41–W44`**, **`W50–W54`**).
- **Hold / Caution / Do-Not-Sign (`hold_caution`):** Triggered automatically by any eclipse on `8H/2H/AL`, `Me Rx` peak, `Sa` station on `BB/K64M`, or `6/8` shock week (`W02–W03`, `W10–W13`, `W26–W28`, **`W36–W38`**, `W45–W48`, `W55–W56`).

---

## 5. Technique-Specific Output Schema Delta (`WeeklyTacticalCareerOutput`)

Extends `CareerReadingCanonicalOutput` (`04` §4) with:
- `weekly_table`: `Array<56>` (`W01..W56`), each containing `{ week_id, from, to, days, active_7_systems_with_l4_flag, key_daily_transits, promotion_band_pct, job_change_band_pct, action_mode, micro_rationale }`.
- `inflection_clusters`: `Array<8..10>` multi-week deep dives detailing the exact turning points, risk protocols, and executive actions.
- `separated_search_calendar`: Explicit three-bucket schedule (`outreach_interview[]`, `offer_negotiate_join[]`, `hold_do_not_sign[]`).
