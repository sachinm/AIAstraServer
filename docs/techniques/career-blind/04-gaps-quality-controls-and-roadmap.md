# 04 — Quality Controls, Live Gaps Register & Presentation-Agnostic Output Contract

> **Role in Suite:** Codifies the **automated quality firewalls** that guarantee consistent, surprise-free execution every time; logs the **exact 8 technical/data gaps discovered during our live blind runs** so engineering can review and fix them; documents **cross-method convergence vs. divergence**; and defines the **canonical structured output contract** ready for future presentation surfaces (Calendar, Video, Illustration, Interactive UI, DOCX).

---

## 1. Automated Quality Controls ("Zero-Surprise Guarantees")

No blind career reading may be returned to a user or benchmark harness until **both Gate 1 (Deterministic Code) and Gate 2 (Adversarial Challenger)** return `PASS`.

```mermaid
flowchart LR
    OUT["Candidate Output — Canonical JSON + Markdown"] --> G1
    OUT --> G2
    BUNDLE["Sanitized AstroBundle + CoverageInventory"] --> G1
    BUNDLE --> G2

    subgraph G1["Gate 1: Deterministic Automated Verifier (Code · < 2 s)"]
        C1["C1: Bundle Integrity & kundli_id Match"]
        C2["C2: Time-Bucket Continuity — 13M or 56W, Zero Gaps"]
        C3["C3: Mandatory (a)/(b)/(c) + 0..100% Numeric Bounds"]
        C4["C4: All Requested Systems + Missing-Level Disclosures"]
        C5["C5: Withholding Check — Zero Shadbala/Moola/Sudasa/KC L2"]
        C6["C6: Redaction Purity — Zero Internal Engine Identifiers"]
        C7["C7: Static Blindness Audit — Allowed Tables & Zero Writes"]
    end

    subgraph G2["Gate 2: Adversarial Empirical Challenger (Independent Agent)"]
        E1["Spot-Check >= 15 Dates, Degrees, Houses & Yogas vs. Raw AstroBundle"]
        E2["Verify Step 3a Debilitation Cancellations Cited Correctly"]
        E3["Verify 3-Method Gate: No >= 65% Score From < 3 Families"]
        E4["Verify Zero Unstored Extrapolation — e.g. L4 past deep_to"]
    end

    G1 -->|"ALL PASS"| MERGE{"Both Gates PASS?"}
    G2 -->|"0 Discrepancies"| MERGE
    MERGE -->|"YES"| SHIP["Deliver Verified Reading"]
    MERGE -->|"NO"| PATCH["Targeted Fix -> Re-Run Failed Checks"]
    PATCH --> G1 & G2
```

### Gate 1 Deterministic Check Table (Adapted Directly From Live `verify_reading.ts` & `verify_reading_gates.ts`)

| Check ID | Assertion | Failure Trigger |
|---|---|---|
| `G1-1` | **Bundle Integrity** | Missing JSON keys, mismatched `kundli_id`, or `prohibited_tables_queried > 0`. |
| `G1-2` | **Period Continuity** | Missing month (`Dec 2026..Dec 2027` = 13) or missing/overlapping week (`W01..W56` = `396` continuous calendar days), or missing `(a)`/`(b)`/`(c)` fields. |
| `G1-3` | **Probability Band Sanity** | Any band outside `[0, 100]`, inverted range (`low > high`), or missing numeric band on required weekly/monthly rows. |
| `G1-4` | **Overlay & Gap Disclosure** | Any requested system omitted without an explicit `CoverageInventory` entry, or missing disclosure when `L4` / `annual.tajaka[year+1]` / `yearLord` / `Kalachakra L2` is absent. |
| `G1-5` | **Withholding Compliance** | Any active use of withheld `Shadbala` totals/ratios/ranks, `Moola`, `Sudasa`, or `Kalachakra L2` inside scoring or prose (allowed *only* inside the explicit withholding disclosure block). |
| `G1-6` | **Redaction & Register Purity** | Regex match for internal engine identifiers (`/\b(radha|pyjhora|jhora|aiastra_radha)\b/i`) anywhere in output prose; plus fatalism ban (`guaranteed`, `certainly`, `no risk`). |
| `G1-7` | **Read-Only & Blind Isolation** | Static audit confirms extractor uses only allowed Prisma delegates (`findUnique`/`findMany`/`count`), zero write delegates, zero forbidden tables, zero forbidden repo paths, and zero LLM SDK calls inside extractors. |

---

## 2. Live Gaps & Technical Defects Discovered (Engineering Review Register)

Running all four techniques strictly from live stored DB rows exposed **8 concrete gaps**. Fixing these directly improves reading accuracy, coverage, and determinism:

| # | Severity | Defect / Gap Discovered Live | Exact DB / Code Evidence | Impact on Readings | Recommended Fix Owner |
|---|---|---|---|---|---|
| **GAP-1** | **High** | **`kundli_digest` `VP2026.D1` corrupts `tajakaYogas` & `muntha.house`** | `kundli_digest` (`section='annual'`, `key='VP2026.D1'`) marks all 20 `tajakaYogas` as `present: false`, strips planet pairs, and sets `muntha.house = null`, while raw `kundli_data` `annual.tajaka[year=2026]` holds the complete valid objects. | Any board/agent reading `kundli_digest` instead of raw `kundli_data` misses `Kamboola`, `Ithasala`, and `Radda` completely! | Server Digest Builder (`src/reading/digest/build.ts`) |
| **GAP-2** | **High** | **`annual.tajaka[year=2027]` is NOT stored** | `kundli_data` stores `annual.tajaka` only for `current` and `year=2026`; `year=2027` is absent even though `annual.varsha[2027]`, `annual.sahams[2027]`, `annual.mudda[2027]`, and `annual.patyayini[2027]` exist! | Forces Tech 08 (Method 5) to drop `Muntha`, `Varshesha` name, and precomputed Tajaka Yogas for `Sep–Dec 2027`. | Annual Prepull / Engine Export (`digest.annual_set`) |
| **GAP-3** | **High** | **`TP2026` & `TP2027` `yearLord` and `muntha` are `null`** | `kundli_digest` `TP2026.D1` and `TP2027.D1` store `yearLord: null` and `muntha: null` (matches known Gap R1 in `work.reading.oracle.md`). | Prevents weighting the TP *Vaaresha* (weekday/year lord) directly in Rank 4 annual scoring. | Engine Export + Digest Builder |
| **GAP-4** | **Medium** | **Annual `Panchavargiya Bala` & `Pancha Adhikaris` not stored** | Only natal `strength.harsha[]` exists in `kundli_data`; per-year Varsha `Panchavargiya Bala` and the 5 office-bearers are absent. | Limits Method 5 planet ranking to Varsha `cheshta_bala` + dignities + natal reference. | Engine Export (`annual.tajaka` payload) |
| **GAP-5** | **Medium** | **`L4` (Sookshma) dasha horizon ends `2027-11-30`** | All five multi-level dashas (`Chaturaseethi`, `Vimshottari`, `Narayana`, `Kaala`, `Yogini`) store `L4` only for `2026-09-01..2027-11-30`, leaving `W53–W56` (`Dec 2027`) at `L3` only. | Reduces micro-timing precision in the final 4 weeks of a 13-month weekly reading. | Dasha Horizon Config (`deep_to` window = `today + 15m` minimum) |
| **GAP-6** | **Medium** | **`step='day'` transit overlays leave `double_transit` empty (`[]`)** | `kundli_transit_overlays` (`step='day'`) returns `double_transit: []`; Double Transit windows exist only in `step='month'` overlays and `transit_snapshots`. | Forces every weekly extractor to run an extra join across `step='month'` + `transit_snapshots` to avoid missing `Double Transit [4,6,10]`. | Transit Overlay Builder (`src/reading/transits/`) |
| **GAP-7** | **Medium** | **Saham formula parities need engine verification** | Stored `annual.sahams[2026/2027]` shows `Rajya === Pithri` (classical shared formula), `Vyaapaara === Sathru` (`=== Samartha` in 2026), and `Karyasiddhi` degree-in-sign `=== Saturn + 30°` in both years. | Requires manual caveat flagging in Tech 08 until audited against golden desktop printouts. | Engine Audit (`scripts/audit/`) |
| **GAP-8** | **Low–Med** | **Stale `SKILL.md` §7.1 calibration row for Sumit** | `.agents/skills/multi-school-jyotish-reading/SKILL.md` §7.1 lists `shodashottari` from an older `research-a.json` export, whereas live `dasha.applicable` returns `chathuraaseethi_sama` (`applies: true`) and `shodashottari` (`checked: false, applies: null`). | Could mislead an agent that reads `SKILL.md` instead of live `dasha.applicable`. | Docs Hygiene (update `SKILL.md` §7.1 when authorized) |

---

## 3. Cross-Method Reconciliation & Proposed Future `career.ensemble_arbiter`

Comparing the blind outputs of **Techniques 06/07 (7-System Multi-Dasha)** and **Technique 08 (Method 5 Tajaka Varshaphala)** on the exact same `kundli_id` revealed a hugely instructive pattern:

| Window (`2027`) | Tech 06/07 (7-System Multi-Dasha) | Tech 08 (Method 5 Tajaka) | Why They Agreed or Diverged |
|---|---|---|---|
| **`Jan–Mar 2027`** | Low Promotion (`15–25%`), Defensive/Trap (`Ju Rx` in `8H`, `Feb` eclipses, `Me Rx`, `Mar` `Ju-Su-Ke`) | **`#1 Blocked-Deal Trap`** (`Jan 13–31` `Sun` triple trap; `Mar 2–24` `Mudda Ma × Pat Mo Radda`) | **HIGH AGREEMENT (100%).** Tajaka adds exact *deal-cancellation* mechanics on top of the 7-system macro drag. |
| **`May 17 – Jun 9, 2027`** | Moderate (`25–35%` Promo / `40–55%` Job Change) — cautious due to `Sa` crossing `BB` (`Jun 3`) & `Ju` still in `8H` | **`#1 VP2026 Summit` (`60–70%` Promo / `75–85%` External Move)** — exact `Mudda Ju × Pat Ju` + clean `Moon–Ju Kamboola` + `Ve` on `Karya Siddhi` | **EXPLAINABLE DIVERGENCE.** Multi-dasha sees macro pressure (`Ju` in `8H`, `Sa` on `BB`); Tajaka sees a **narrow, clean tactical closing window** inside a tough macro half-year! |
| **`Aug 2 – Aug 22, 2027`** | Hardest Trap (`W36–W38`: Total Solar Eclipse `8H` + `Sa Rx` + Lunar Eclipse) | Hardest Summer Trap (`W36–W38`: Eclipses + `Moon–Saturn Radda`) | **HIGH AGREEMENT (100%).** Both methods independently flag `Aug 2–22` as Do-Not-Sign. |
| **`Sep 2027`** | **#1 Peak Job-Change Window (`70–82%`)** (`Su-Me` + `Narayana Gemini` + `TP2027`) | Reset (`Ke` `Sep 6–26`) -> Ramp (`Sep 26–Oct 6` `Ve/Ve × Pat Sa/Ju-Su`) | **TIMING OFFSET (~2 weeks).** `TP2027` starts `Sep 1` and `Narayana` shifts `Sep 6`, while `VP2027` opens with a 20-day `Mudda Ketu` reset (`Sep 6–26`) before `Mudda Venus` surges! |
| **`Nov 15 – Dec 12, 2027`** | **Peak Promotion (`60–70%`) & Strong Switch (`65–75%`)** (`Ju` enters `10H Virgo`, Double Transit `[4,6,10]`, `TP2027 Me`) | **`#1 Full-Year Climax` (`70–80%` Promo / `75–85%` Switch)** (`Mudda Ve/Su × Pat Mo` + `Double Transit [4,6,10]`) | **HIGH AGREEMENT (100%).** Highest-confidence convergence window of the entire 13-month horizon! |

> **Future Enhancement (`career.ensemble_arbiter`):** Once Techniques `05`–`08` are codified, a lightweight Stage 4.5 **Ensemble Arbiter** can combine `07` (7-System Weekly) + `08` (Method 5 Tajaka) side-by-side: tagging windows where both agree as **`Tier S — Unanimous Consensus`** (e.g., `Nov 15–Dec 12` Peak; `Mar 2–24` & `Aug 2–22` Hard Hold) and explaining exact tactical vs. structural divergences (e.g., `May 17–Jun 9` tactical closing window inside H1 consolidation).

---

## 4. Presentation-Agnostic Canonical Output Contract (Future UI / Media Hooks)

Rather than coupling astrological computation to prose or Markdown, Stage 5 emits a **strictly typed JSON contract** (`CareerReadingCanonicalOutput`). Any future presentation renderer consumes this exact schema without touching astrological logic:

```typescript
export interface CareerReadingCanonicalOutput {
  meta: {
    schema_version: 'career_blind.v1';
    technique_id:
      | 'career.blind_retrospective_charter'
      | 'career.monthly_7system_forecast'
      | 'career.weekly_56week_tactical'
      | 'career.method5_tajaka_varshaphala';
    kundli_id: string;
    as_of_date: string;
    horizon: { from: string; to: string };
    mode: 'blind' | 'calibrated';
    age_years: number;
    d9_maturity_active: boolean;
  };
  coverage_and_withholding: {
    systems_used: Array<{ system: string; rank: number; weight: number; stored_levels: string[] }>;
    missing_or_partial: Array<{ system: string; detail: string; estimated: false }>;
    withheld_systems: string[];
  };
  natal_architecture_ref: {
    cached_artifact_id: string;
    headline_archetype: string;
    mode_of_earnings: 'salaried_executive' | 'advisory_partner' | 'independent_equity' | 'hybrid';
    counterparty_tracks: Array<{ id: string; label: string; evidence_keys: string[] }>;
    avastha_highlights: Array<{ planet: string; effective_multiplier: number; sun_proximity: string }>;
  };
  headline_verdicts: {
    promotion: { overall_band: [number, number]; peak_windows: DateRangeBand[]; summary: string };
    job_change: { overall_band: [number, number]; peak_windows: DateRangeBand[]; summary: string };
    job_search_calendar: {
      outreach_interview_windows: DateRangeBand[];
      offer_negotiate_join_windows: DateRangeBand[];
      hold_do_not_sign_windows: DateRangeBand[];
    };
  };
  time_buckets: Array<{
    bucket_id: string; // e.g. '2027-09' or 'W41' or 'RETRO-04'
    from: string;
    to: string;
    active_clocks: Record<string, string>;
    key_sky_events: string[];
    promotion_pct: [number, number];
    job_change_pct: [number, number];
    trap_risk_level: 'low' | 'moderate' | 'high' | 'critical';
    action_mode: 'outreach_interview' | 'offer_sign_join' | 'hold_caution' | 'prep_audit';
    confirming_family_count: number;
    evidence_keys: string[];
    rationale: string;
  }>;
  inflection_case_files: Array<{
    cluster_id: string;
    from: string;
    to: string;
    archetype: 'peak_breakout' | 'blocked_deal_radda' | 'eclipse_trap' | 'retrospective_hit_test' | 'hurricane_evacuation';
    narrative: string;
    counter_moves: string[];
    evidence_keys: string[];
  }>;
  behavioral_playbook: {
    sattvic: string[];
    rajasic: string[];
    mediocre: string[];
    baseline_floor: string[];
  };
  qa_attestation: {
    gate1_passed: boolean;
    gate2_passed: boolean;
    empirical_discrepancies: 0;
  };
}
```

### Downstream Presentation Renderers Unlocked by This Contract
1. **Interactive Web Calendar UI:** Maps `time_buckets[].action_mode` directly onto color-coded weeks (`Green = Offer/Sign`, `Blue = Outreach/Interview`, `Amber = Prep`, `Red = Hold/Radda Trap`) with expandable `evidence_keys` drawer.
2. **Timeline / Infographic Illustration:** Plots `promotion_pct` vs. `job_change_pct` dual curves across `W01–W56` with annotated vertical callouts for `inflection_case_files` (e.g., `Chaturaseethi Su-Me`, `Aug 2 Eclipse`, `Nov 26 Double Transit`).
3. **Short-Form Video Storyboard:** Auto-scripts a 90-second executive brief from `headline_verdicts` + top 3 `inflection_case_files` + `behavioral_playbook.sattvic` (zero jargon register via `BANNED_RE`).
4. **Long-Form DOCX / PDF Dossier:** Renders the Markdown report via `scripts/md-to-docx.py` for executive review and offline archiving.
