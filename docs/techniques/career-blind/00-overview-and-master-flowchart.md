# 00 — Blind Career Reading Technique Suite: Overview & Master Flowchart

> **Suite Path:** `docs/techniques/career-blind/`  
> **Status:** Codified Technique Specification (Phase 1 — Docs & Contracts First; Code Registration Pending Review)  
> **Aligned With:** [`docs/techniques/01-architecture-and-reusable-pieces.md`](../01-architecture-and-reusable-pieces.md) · [`docs/techniques/README.md`](../README.md) · [`src/techniques/catalog.ts`](../../../src/techniques/catalog.ts) · [`.agents/skills/multi-school-jyotish-reading/SKILL.md`](../../../.agents/skills/multi-school-jyotish-reading/SKILL.md) · [`.claude/skills/career-reading/SKILL.md`](../../../.claude/skills/career-reading/SKILL.md)  
> **Live Calibration Reference:** Reverse-engineered from four 100% blind career readings executed on `kundli_id: 75b0d618-90b7-4db6-bff8-cc7bb0ed561f` (anchor date `2026-12-03`).

---

## 1. Purpose: Reproducible Quality with Zero Surprises

Ad-hoc LLM astrology readings fail in production for four predictable reasons:
1. **Unverified inputs & silent hallucinations** — missing charts or unstored dasha levels get estimated or invented.
2. **Sycophancy & biographical leakage** — prior notes, chat history, or user phrasing bias the astrological diagnosis.
3. **Arbitrary system picking** — no deterministic rule governing *which* dashas apply to *this* person or how much weight each clock carries.
4. **Monolithic prompts** — recomputing natal architecture, Avasthas, and transit calendars from scratch for every question instead of caching reusable pieces.

This specification suite codifies the exact **ingredients, hard-gate requirements, system selection & weightage algorithms, parallel/sequential multi-agent execution DAG, and automated quality controls** so software can reproduce this reading quality deterministically every time—and so engineers and astrologers can inspect, critique, and optimize each component independently.

---

## 2. Modular Suite Map (Common Foundation vs. Separate Techniques)

Everything shared across career readings lives in **Part A (`00`–`04`)**. Everything unique to a specific user question or astrological method lives in **Part B (`05`–`08`)**. The canonical unified master specification that supersedes per-person branching lives in **Part C (`09`)**.

### Part A — Common Reusable Foundation

| File | Scope | What It Standardizes |
|---|---|---|
| [`00-overview-and-master-flowchart.md`](./00-overview-and-master-flowchart.md) | **Overview & Master DAG** | Master end-to-end flowchart, suite index, reusability matrix across all 4 techniques. |
| [`01-mandatory-vs-optional-data-and-assumptions.md`](./01-mandatory-vs-optional-data-and-assumptions.md) | **Data Contract & Assumptions** | Fail-closed mandatory hard gates, optional graceful-degradation rules, withholding/blind sanitizer, live *Pulled vs. Used vs. Pruned* audit, and explicit astrological assumptions. |
| [`02-astrological-systems-selection-and-weightage.md`](./02-astrological-systems-selection-and-weightage.md) | **Systems & Weightage** | Provenance of system rules, dynamic per-person system selector (`dasha.applicable` + Age-36 gate), 100-point Multi-System & Tajaka weightage models, override laws, and Promotion vs. Job-Change vector separation. |
| [`03-reusable-agents-and-execution-dag.md`](./03-reusable-agents-and-execution-dag.md) | **Reusable Agents & Sequence** | Exact sequential vs. parallel fan-out DAG, 9 reusable shared agents with typed `Input`/`Output` contracts, cache windows, and exact trace of how Gemini Neon combined stages. |
| [`04-gaps-quality-controls-and-roadmap.md`](./04-gaps-quality-controls-and-roadmap.md) | **QA Gates, Gaps & Output Hooks** | Automated Gate 1 & Adversarial Gate 2 specs, 8 live DB/digest defects surfaced during execution, cross-method ensemble calibration, and presentation-agnostic JSON output hooks (Calendar / Video / UI / DOCX). |

### Part B — Separate Per-Question / Per-Method Techniques

| File | Proposed Technique ID | Primary Question / Method | Unique Specialization |
|---|---|---|---|
| [`05-technique-blind-past-events-and-career-charter.md`](./05-technique-blind-past-events-and-career-charter.md) | `career.blind_retrospective_charter` | **Blind Past Events & Multi-Decade Career Charter** | Zero-knowledge historical peak scanner (`Age 22 -> Present`, top 8–12 milestones for blind hit-rate scoring) + 4-school architecture + remaining largest Mahadasha charter (`10–25 yr`). |
| [`06-technique-monthly-7system-career-forecast.md`](./06-technique-monthly-7system-career-forecast.md) | `career.monthly_7system_forecast` | **13-Month Multi-System Career Forecast (`a/b/c`)** | Month-by-month `0–100%` probability matrix for Promotion, Job Change, and Best Time to Look across all 7 overlaid clocks (`Transits`, `TP`, `Chaturaseethi Sama`, `Vimshottari`, `Narayana`, `Kaala`/`Kalachakra`, `Yogini`). |
| [`07-technique-weekly-56week-tactical-career-forecast.md`](./07-technique-weekly-56week-tactical-career-forecast.md) | `career.weekly_56week_tactical` | **56-Week Tactical Career Decision Engine (`W01–W56`)** | Canonical 56-week table with weekly `0–100%` likelihood bands, strict Mode separation (**Outreach/Interviewing** vs. **Offer/Signing/Joining** vs. **Hold/Caution**), L4 boundary disclosure, and 10 inflection clusters. |
| [`08-technique-method5-tajaka-varshaphala-sahams.md`](./08-technique-method5-tajaka-varshaphala-sahams.md) | `career.method5_tajaka_varshaphala` | **Method 5: Tajaka Varshaphala + Sahams + Mudda/Patyayini** | Dual Solar-Return engine (`VP(Y)` vs. `VP(Y+1)`), Muntha/Varshesha, 36 Sahams, `Mudda x Patyayini` convergence, and **"Blocked / Cancelled Deal" (`Radda` / `Manahoo` / `Easarapha`) Veto Filter**. |

### Part C — Unified Adaptive Master Engine (`09`)

| File | Proposed Technique ID | Status | What It Unifies |
|---|---|---|---|
| [`09-unified-adaptive-blind-career-engine.md`](./09-unified-adaptive-blind-career-engine.md) | `career.unified_adaptive_blind_engine` | `planned` | **100% self-contained blind-execution master engine** unifying `05`–`08` via 7 deterministic Decision Branches (`B1`–`B7`: BTR Cusp Guard + 3-Event Quiz, 9-System Conditional Dasha Router, Age-36 D9 Gate, 12-Lagna + 5-Ref + Step 3a + 5 Avasthas, Blind Archetype Auto-Router, Dual-Model Scoring, Vitality/Hurricane Gate) plus **Stage 4.5 `career.ensemble_arbiter`** (`0.55/0.45` vs. `0.65/0.35` fusion and 6 verdict states). |
| [`11-reproduction-blueprint-sumit-blind-career-reading.md`](./11-reproduction-blueprint-sumit-blind-career-reading.md) | *(Operational Runbook)* | `built` | **Forensic reproduction blueprint** of the live `sumit_blind_career_reading.md` run: exact inherited system context, verbatim user/task prompt, 7 Prisma queries, 5-stage progressive compression funnel (`146.8 MB -> ~130 KB`), exact step/token trace (`92.1%` cache hit), and copy-paste parameterized template for any `kundli_id`. |
| [`12-gemini-neon-backend-prompts-monthly-weekly-and-personalization-handoff.md`](./12-gemini-neon-backend-prompts-monthly-weekly-and-personalization-handoff.md) | *(Prompt & Handoff Spec)* | `built` | **Production Gemini Neon backend prompt & data contract** for Monthly (`06`) and Weekly (`07`) technical reports plus the **Frontend Personalization Agent handoff**: 3-plane isolation diagram, 9 allowed DB tables & `GAP-1`/`GAP-6` bypasses, `parts[0]` cached natal prefix + `parts[1]` horizon schema, verbatim copy-paste system/user prompts, and zero-jargon `BANNED_RE` personalization contract. |

---

## 3. Master End-to-End Recipe Flowchart

This flowchart shows the exact deterministic + multi-agent recipe from initial request to verified deliverable, clearly separating **Sequential Hard Gates**, **Parallel Fan-Out Analysis**, **Technique-Specific Joiners**, and **Parallel QA Verification**.

```mermaid
flowchart TD
    REQ["User / System Request — kundli_id, as_of_date, horizon, mode, technique_id"] --> S0

    subgraph S0["Stage 0: Mandatory Hard-Gate Preflight (Sequential — Fail-Closed)"]
        G0{"Mandatory Parameters Present? — D1/D9/D10 + Lagna/10H/AmK + dasha.applicable + >=2 Clocks"}
        G0 -->|"FAIL"| ERR["Halt: MissingMandatoryDataError — Return exact missing keys"]
    end

    G0 -->|"PASS"| S1

    subgraph S1["Stage 1: Blind Extraction & Hygiene Sanitizer (Sequential — Deterministic Code)"]
        E1["shared.blind_data_extractor — Query allowed astronomical DB tables ONLY"]
        E2["piece.guard.withhold_and_blind — Strip Shadbala totals, Moola, Sudasa, Kalachakra L2, PII & engine names"]
        E3["Emit Sanitized AstroBundle + CoverageInventory — Stored vs. Missing, Zero Estimation"]
        E1 --> E2 --> E3
    end

    E3 --> S2

    subgraph S2["Stage 2: Per-Person System Selector (Sequential — Deterministic Code)"]
        SEL["shared.system_selector — Check Age>=36 D9 Gate + dasha.applicable applies=true + Dual Lordship Sc/Aq -> WeightProfile"]
    end

    SEL --> S3

    subgraph S3["Stage 3: Shared Analytical Fan-Out (Parallel — Cached per kundli_id / Window)"]
        A1["shared.natal_career_architect — 4-School D1/D9/D10 + AmK/AK/AL/A10 + SAV/BAV + 5 Avasthas + Mode-of-Earnings"]
        A2["shared.dasha_charter_matrix — 5-Vector MD Charter + 9x9 AD Fruition + 6/8 & 2/12 Hurricane Flags"]
        A3["shared.annual_return_analyst — TP & VP D1/D10 + Muntha/Varshesha + Tajaka Yogas + 36 Sahams + Annual Dashas"]
        A4["shared.transit_calendar_builder — Daily/Weekly Gochara + Double Transit + Eclipses + Stations + BB/K64M/KD22"]
    end

    A1 & A2 & A3 & A4 --> S4

    subgraph S4["Stage 4: Technique-Specific Convergence & Scoring (Sequential Join)"]
        T05["Tech 05: Blind Past Events — Historical Peak Scanner Age 22..Now + MD Charter"]
        T06["Tech 06: Monthly 7-System — 13-Month Matrix a/b/c + Tier 1/2/3 Search Windows"]
        T07["Tech 07: Weekly 56-Week — W01..W56 Bands + Outreach vs Offer Mode Split"]
        T08["Tech 08: Method 5 Tajaka — Sahams + Mudda x Patyayini + Radda/Manahoo Veto"]
        T09["Stage 4.5 (Tech 09): career.ensemble_arbiter — Fuse Model A + Model B + B1..B7 -> Tier S / Divergent / Hold"]
    end

> **Unification Note (`09`):** For production and blind-execution runs, [`09-unified-adaptive-blind-career-engine.md`](./09-unified-adaptive-blind-career-engine.md) (`career.unified_adaptive_blind_engine`) executes Stages `0`–`6` in one self-contained adaptive pipeline, adding `B1`–`B7` dynamic routing and Stage `4.5` `career.ensemble_arbiter` over the shared Stage `3` workers.

    S4 --> S5

    subgraph S5["Stage 5: Playbook & Presentation-Agnostic Output (Sequential)"]
        PB["shared.behavioral_playbook_synth — 4-Tier Guna Playbook + Shelter-in-Place Protocol"]
        CAN["Canonical Structured Output JSON + Markdown — Ready for Calendar / Video / UI / DOCX"]
        PB --> CAN
    end

    CAN --> S6

    subgraph S6["Stage 6: Independent Parallel QA Verification (Fan-Out Gates)"]
        QA1["Gate 1: Automated Structural & Purity Verifier — Coverage, Zero-Engine-Names, Blind Audit, Bounds"]
        QA2["Gate 2: Adversarial Empirical Challenger — Cross-Check Dates, Degrees & Yogas vs. Raw AstroBundle"]
    end

    QA1 & QA2 -->|"PASS"| DONE["Verified Reading Output"]
    QA1 & QA2 -->|"FAIL"| FIX["Surgical Patch Loop -> Re-run Failed Gate"]
    FIX --> S6
```

---

## 4. Reusability Matrix Across the Four Career Techniques

A core engineering principle from `AGENTS.md` (*Board and technique machinery §1: Sub-techniques run once; areas select*) is that expensive chart extraction and natal synthesis must **never** be recomputed per question. The table below shows exactly which shared agents/pieces are reused across techniques `05`–`08`.

| Shared Reusable Agent / Piece | Execution Type | Cache Scope / Validity Window | Tech 05 (Past Events & Charter) | Tech 06 (Monthly 7-Sys) | Tech 07 (Weekly 56-Wk) | Tech 08 (Method 5 Tajaka) | Tech 09 (Unified Adaptive) |
|---|---|---|---|---|---|---|---|
| `shared.blind_data_extractor` | Deterministic Code | Per `(kundli_id, horizon, mode)` | Required (Past + Future) | Required (13-Month) | Required (396-Day Daily) | Required (Dual VP + Daily) | **Required (`career.blind_extractor`, 9 tables + `GAP-1`/`GAP-6`)** |
| `piece.guard.withhold_and_blind` | Deterministic Code | Inline every run | Required | Required | Required | Required | **Required (Strip + `BANNED_RE` + `FATALISM_RE`)** |
| `shared.system_selector` | Deterministic Code | `natal` (`digest_version`) | Required | Required | Required | Required (Tajaka Profile) | **Required (`career.system_selector`: `B1`–`B5` routing)** |
| `shared.natal_career_architect` | Code + Cached LLM | `natal` (`digest_version`) | **Reused (100%)** | **Reused (100%)** | **Reused (100%)** | **Reused (Natal Anchor)** | **Reused (`career.natal_architect` + `B4` 5-Ref + Step 3a)** |
| `shared.dasha_charter_matrix` | Deterministic Code | `natal` + `as_of_year` | **Reused (Full Charter)** | **Reused (Active MDs)** | **Reused (Active MDs)** | Optional Context Only | **Reused (`career.dasha_charter` + `B7` Hurricane)** |
| `shared.annual_return_analyst` | Code + Cached LLM | `annual` (TP/VP year) | Reused (TP/VP Milestones) | Reused (`TP26/27` + `VP` ctx) | Reused (`TP26/27` + `VP` ctx) | **Primary Engine (`VP26/27`)** | **Reused (`career.annual_return`: TP + Dual-VP Raw Tajaka)** |
| `shared.transit_calendar_builder` | Deterministic Code | `transit` / `horizon` | Reused (Slow 1996–2032) | Reused (Daily/Monthly) | **Reused (396-Day Daily)** | **Reused (Saham/Varsha Hits)** | **Reused (`career.transit_calendar`: Daily + DT + Saham ±3°)** |
| `shared.convergence_scorer` | Deterministic Code | `dasha` / `horizon` | Retro Peak Variant | Monthly 7-Sys Variant | Weekly 56-Wk Variant | Tajaka Veto Variant | **`career.convergence_scorer` (Model A + B) + `career.ensemble_arbiter` (Stage 4.5)** |
| `shared.behavioral_playbook_synth` | Cached LLM | `natal` + `horizon` | **Reused (4-Tier + Hurricane)** | **Reused (4-Tier + Risk)** | **Reused (4-Tier + Clusters)** | **Reused (4-Tier + Radda)** | **Reused (`career.playbook_synth`: `W01–W57`/`W53` + 4-Tier + `B7`)** |
| `shared.blind_gate_verifier` | Code (G1) + LLM (G2) | Every Run (Uncached QA) | Required | Required | Required | Required | **Required (`career.blind_gate_verifier`: `G1-1..G1-7` + `E1..E4`)** |

> **Key Takeaway:** Across all four readings for the same person, **`shared.natal_career_architect`**, **`shared.system_selector`**, and **`shared.dasha_charter_matrix`** run **once** and serve all four techniques from cache. Only the horizon-specific extraction slice, convergence scorer variant, and final QA verification vary by technique.

---

## 5. How This Suite Maps to Existing AI AdAstra Machinery

- **Existing Pieces Reused (`src/techniques/pieces.ts`):** `piece.digest.house_cards`, `piece.digest.planet_cards`, `piece.digest.yoga_register`, `piece.digest.point_cards`, `piece.digest.star_profile`, `piece.digest.annual_set`, `piece.activation.calendar_slice`, `piece.transit.sky_overlay`, `piece.cache.date_range_window`.
- **Existing Code Modules Aligned:** `src/reading/self/clock.ts` (`parseApplicability`, `resolveClock`), `src/reading/area/career.ts` (`FAMILIES`, `evaluateD1D9MutualConfirmation`), `src/reading/life/charter.ts` (`selectCharterMahadasha`, `9×9` fruition matrix), and `src/reading/llm/cacheSweep.ts` (45-minute per-individual cache recycling).
- **Net-New Capabilities Codified Here:**
  1. **Physical Withholding & Blind-Isolation Sanitizer** (`piece.guard.withhold_and_blind`) enforcing zero biographical leakage and zero buggy-field contamination.
  2. **Explicit Numeric Probability Rubrics (`0–100%`)** separating internal **Promotion**, external **Job Change**, and **Outreach vs. Offer/Joining** modes.
  3. **Blind Retrospective Peak Scanner** (`Tech 05`) enabling objective hit-rate benchmarking against real user timelines.
  4. **Method 5 Tajaka `Radda`/`Manahoo`/`Easarapha` Blocked-Deal Veto Engine** (`Tech 08`) reading raw `annual.tajaka` + `36` Sahams + `Mudda`/`Patyayini`.
  5. **Two-Gate Independent QA Verification** (Automated Gate 1 script + Adversarial Gate 2 Challenger).
