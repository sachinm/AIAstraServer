# 02 — Astrological Systems: Discovery, Per-Person Selection & Weightage Models

> **Role in Suite:** Answers four foundational design questions:
> 1. **What Vedic Astrology systems are used — and where did we already know which ones to use?**
> 2. **How does the software dynamically suggest the right systems for ANY specific person?**
> 3. **What is the ideal system stack and exact numeric weightage?**
> 4. **How do weights shift between Internal Promotion, External Job Change, and Method 5 Tajaka?**

---

## 1. Where Did We Know Which Systems to Use? (Provenance Chain)

Our system selection was **not** improvised by the LLM during chat. It came from four converging, codified sources in the repository + live database:

1. **Four-School Synthesis & 5-Rank Forensic Hierarchy (`.agents/skills/multi-school-jyotish-reading/SKILL.md`):**
   - Mandates combining **Parashara** (Bhava lords, Vargas, Yogas, Ashtakavarga, 5 Avasthas, Vimshottari + Conditional Dashas), **Jaimini** (Chara Karakas `AK`/`AmK`, Rasi Drishti, Argala, Narayana/Chara Rasi Dashas), **Pt. Sanjay Rath / Puri Tradition** (`AL`, `A10`, `A11`, `D10` Artha vs. Kama Trikona, Annual Tithi Pravesha), and **Lunar Astro / Deepanshu Giri** (Rasi & Nakshatra dispositor chains, Pending Karma houses, `BB`/`K64M`/`K64L`/`KD22`).
   - Enforces the **3-Method Confirmation Rule** and the **Rank 3 Dasha Ownership > Rank 5 Transit Override Law**.
2. **Career Domain Rules (`.claude/skills/career-reading/SKILL.md` & `src/reading/area/career.ts`):**
   - Routes career questions through `D1 + D10` (+ `D9` maturity confirmation past age 36), houses `[10, 6, 1, 2, 11]` (plus `7H/3H/8H/9H/12H` for switching/security), and the multi-family voting model (`Main`, `Conditional`, `Rasi`, `Annual`, `Short Confirmers`, `Slow Transits`, `Jaimini`).
3. **Live Per-Chart Database Applicability Verdict (`kundli_data` `dasha.applicable` & `src/reading/self/clock.ts`):**
   - Rather than hardcoding conditional dashas, we queried `dasha.applicable` for `75b0d618-90b7-4db6-bff8-cc7bb0ed561f`. The engine returned `applies === true` for **exactly one** conditional dasha: **`chathuraaseethi_sama` (Chaturaseethi Sama — 84-yr cycle, triggered because 10th lord Mercury occupies 10th house Virgo)**, while marking 6 others `applies: false` and 2 others `checked: false, applies: null`.
   - *Important Lesson Caught Live:* `SKILL.md` §7.1 had a stale reference note mentioning `shodashottari` from an older JSON export; querying live `dasha.applicable` proved `chathuraaseethi_sama` is the true Rank 1 conditional dasha for Sumit's stored birth chart! **Always trust live `dasha.applicable` over static doc examples.**
4. **Explicit User Overlays & Method Requests:**
   - **Techniques 06 & 07** overlaid the exact 7 systems requested (`Transits`, `Yearly Tithi Pravesh`, `Chaturaseethi Sama`, `Vimshottari`, `Narayana`, `Kaala`/`Kalachakra`, `Yogini`).
   - **Technique 08** centered exclusively on **Method 5** (`Tajaka Varshaphala` `VP2026`/`VP2027` + `Muntha`/`Varshesha` + `Tajaka Yogas` + `36 Sahams` + `Mudda` & `Patyayini` annual dashas + transits on Varsha/Saham degrees).

---

## 2. Dynamic Per-Person System Selector Algorithm (`agent: shared.system_selector`)

Software MUST select the system stack **dynamically per individual** based on chart geometry and stored applicability flags—never hardcoding `Chaturaseethi Sama` for users whose 10th lord is not in the 10th house!

```mermaid
flowchart TD
    START["Load kundli_id: biodata, D1/D9/D10, dasha.applicable, kundli_activation"] --> AGE{"Age >= 36 Years? — D9_MATURITY_AGE_YEARS"}
    AGE -->|"YES"| V_OLD["Varga Gate: Joint D1 + D9 Mutual Confirmation + D10 Primary Career Chart"]
    AGE -->|"NO"| V_YNG["Varga Gate: D1 + D10 Primary; D9 as Emerging Trajectory"]

    V_OLD & V_YNG --> COND{"Query dasha.applicable — Any system with applies === true AND stored periods?"}
    COND -->|"YES — e.g. Chaturaseethi, Dwisaptati, Shatabdika, Ashtottari"| R1_YES["Rank 1 Primary Clock = First Applying Conditional Dasha — Weight 25%"]
    COND -->|"NO — None apply"| R1_NO["Rank 1 Primary Clock = Vimshottari — Absorb Rank 1 weight into Vimshottari 40%"]

    R1_YES & R1_NO --> BASE["Attach Universal Career Spine — Rank 2: Vimshottari + Narayana; Rank 4: TP/VP; Rank 5: Gochara + Double Transit + SAV/BAV"]

    BASE --> CONF["Attach Confirmers Based on Stored Availability — Yogini L1-L3 + Kaala L1-L3 + Kalachakra L1 Macro"]

    CONF --> METHOD{"Which Technique / Method Requested?"}
    METHOD -->|"Tech 05 / 06 / 07 — Multi-System"| OUT_A["Emit Multi-System WeightProfile A — 5-Rank 100-Point Normalized Stack"]
    METHOD -->|"Tech 08 — Method 5 Tajaka"| OUT_B["Emit Tajaka WeightProfile B — Solar Return + Sahams + Mudda/Patyayini + Radda Veto"]
```

### 2.1 Conditional Dasha Eligibility Matrix (Dynamic Per Person)

| Conditional System | Classical Trigger Rule (Evaluated in `dasha.applicable`) | Sumit (`75b0d618`) Verdict | Role When `applies === true` |
|---|---|---|---|
| **Chaturaseethi Sama** (84 yr) | 10th lord occupies 10th house | **`applies: true` (ACTIVE)** | **Rank 1 Career Spine** (especially potent for career questions!) |
| **Dwisaptati Sama** (72 yr) | Lagna lord in 7th house OR 7th lord in Lagna | `applies: false` | Rank 1 Spine (partnerships/public career) |
| **Shatabdika** (100 yr) | Vargottama Lagna | `applies: false` | Rank 1 Spine (longevity/life arc) |
| **Ashtottari** (108 yr) | Rahu in Kendra/Trikona from Lagna lord (or Krishna Paksha daytime / Shukla nighttime) | `applies: false` | Rank 1 Spine |
| **Shodashottari** (116 yr) | Krishna Paksha Lagna in Moon Hora / Shukla Paksha in Sun Hora | `checked: false, applies: null` *(Excluded)* | Only Rank 1 if `checked: true && applies === true` |
| **Dwadashottari** (112 yr) | Lagna in Navamsha of Venus | `applies: false` | Rank 1 Spine |
| **Panchottari** (105 yr) | Cancer Lagna in both D1 and D12 | `applies: false` | Rank 1 Spine |
| **Shattrimshat Sama** (36 yr) | Daytime birth in Sun Hora or nighttime in Moon Hora | `checked: false, applies: null` *(Excluded)* | Only Rank 1 if `checked: true && applies === true` |
| **Shastihayani** (60 yr) | Sun in Lagna | `applies: false` | Rank 1 Spine |

> **Hard Software Rule (`src/reading/self/clock.ts` & `SKILL.md` §7.3):** Only systems with `checked === true && applies === true` AND non-empty `kundli_activation` rows receive `family = 'conditional'` (Rank 1). Unchecked (`applies: null`) or `applies: false` systems MUST NEVER be promoted to Rank 1.

---

## 3. Ideal System Stack & Exact Weightage Models

To eliminate arbitrary scoring across runs, every time bucket (historical window, month, or week) is evaluated by a **deterministic weighted rubric + multiplicative delivery gate + hard veto/override rules**.

### 3.1 Model A — Ideal Multi-System Career Stack (Techniques 05, 06, 07)

| Rank | System / Family | Base Weight (When Conditional Applies) | Fallback Weight (No Conditional Applies) | Primary Analytical Job |
|---|---|---|---|---|
| **Rank 1** | **Applicable Conditional Dasha** *(e.g. Chaturaseethi Sama L1/L2/L3)* | **25%** | *0% (reallocated)* | Chart-specific high-precision trigger clock. |
| **Rank 2a** | **Vimshottari Dasha** *(L1/L2/L3 + L4 where stored)* | **20%** | **35%** | Universal psychological & structural timeline backbone. |
| **Rank 2b** | **Jaimini Narayana Dasha** *(L1/L2/L3 Rasi signs)* | **15%** | **20%** | Concrete environmental/house shifts (`AL`, `A10`, `A11`, `6H`, `10H`). |
| **Rank 3** | **Dasha Lord Structural Gate** *(D1/D9/D10 Ownership + 5-System Avastha Multiplier + 9×9 Fruition + Combustion)* | **Multiplicative Gate (`0.25×` to `1.25×`)** | **Multiplicative Gate (`0.25×` to `1.25×`)** | **Filters raw dasha votes:** Determines *whether* and *how* an active dasha lord can deliver (e.g., `1.00×` Bhadra Mercury vs. `0.05×` combust Moon vs. `6/8 Shadashtaka`). |
| **Rank 4** | **Yearly Return Chart** *(Tithi Pravesha `TP` D1/D10 + `tithi_ashtottari` L1/L2 + Varsha context)* | **15%** | **15%** | 12-month container ceiling: confirms whether *this birthday year* allows breakthrough or forces consolidation. |
| **Rank 5** | **Gochara Transits + Ashtakavarga** *(Slow `Sa/Ju/Ra/Ke`, Double Transit `[4,6,10]`, `SAV/BAV`, Eclipses, Stations, `Me Rx`, `BB/K64M/KD22`)* | **15%** | **18%** | Calendar execution trigger & weekly tactical modulation (exact open/close/hold dates). |
| **Confirmer** | **Short & Karaka Confirmers** *(`Yogini` L1–L3 `6%` + `Kaala` L1–L3 `4%`; `Kalachakra` L1 macro backdrop only)* | **10%** | **12%** | Tie-breaker and momentum confirmer (never overrides Ranks 1–3 solo). |
| **Total** | | **100%** | **100%** | |

#### Mandatory Hard Laws on Model A
1. **3-Method Confirmation Gate:** A window CANNOT be scored **`High / Peak (>= 65%)`** unless **at least 3 independent families** (e.g., Conditional/Vimshottari + Narayana/Annual + Slow Transit/Double Transit) align in the same direction. Two families cap at **`Moderate (45–60%)`**; one family caps at **`Low–Moderate (<= 40%)`**.
2. **Rank 3 Override Law (`SKILL.md` §1.3):** When a Rank 1/2 active dasha lord owns the 10th house and is strong in `D1 + D9 + D10` (e.g., Sumit's `1.00×` Mercury), a simultaneous difficult slow transit (Sade Sati / Ashtama Shani) **does NOT zero out promotion/advancement** — it lowers comfort and adds friction while still allowing advancement (`-10%` to `-15%` drag, never a total block).
3. **Weekly Tactical Veto Modifiers (Tech 07):**
   - **Total Solar / Lunar Eclipse on career or `8H`/`2H`/`AL` axis (±7 days):** `-20%` to `-30%` on *signing/joining* (moves week into `Hold / Caution`), even if structural job-change *pressure* rises.
   - **Mercury Retrograde (`Me Rx`)**: `-15%` to `-25%` on *signing/final offers* (paperwork/comp revision risk), while allowing warm re-engagement with prior contacts.
   - **Slow Planet Exact Station (`Sa`/`Ju` ±5 days) or `BB`/`K64M` exact hit:** `-15%` pause on irreversible ultimatums.

---

### 3.2 Model B — Method 5 Tajaka Varshaphala + Sahams + Mudda/Patyayini Stack (Technique 08)

Method 5 uses a completely distinct **Annual-First Weightage Model** optimized for 12-month deal execution and catching hidden cancellations (`Radda` / `Manahoo` / `Easarapha`).

| Tajaka Layer | Base Weight | Analytical Signal |
|---|---|---|
| **1. Varsha Lagna + Muntha + Varshesha** *(plus `VP.D10` & `cheshta_bala`)* | **25%** | Sets the annual career ceiling and mode (e.g., `VP2026` Muntha in `3H` + exalted Munthesha `Ju` in `7H` = external move; `VP2027` Lagna = Natal `D10` Lagna = direct career identity). |
| **2. Tajaka Yogas (`Ithasala` / `Kamboola` vs. `Radda` / `Manahoo` / `Easarapha`)** | **25%** | Separates clean closable deals (`Moon–Jupiter Kamboola`) from illusory/cancelled deals (`Radda` / `Manahoo`) and already-missed boats (`Easarapha`). |
| **3. Career Sahams (`Karya Siddhi`, `Rajya`, `Karma`, `Artha`, `Yashas`, `Gaurava`, `Asha`, `Vyaapaara`, `Laabha`, `Paradesa`, `Bandhana`)** | **20%** | Pinpoints exact house of fruit (`10H/11H/1H/9H` = promotion/prestige; `7H/10H Paradesa` = external switch; `8H Rajya` or `10H Bandhana` = internal bottleneck / golden handcuffs). |
| **4. Annual Dashas (`Mudda L1/L2` × `Patyayini L1/L2` Convergence)** | **20%** | Dates exact 1-to-3-week execution spikes when **both** Mudda and Patyayini activate the same planet or same career circuit (e.g., `Mudda Ju × Pat Ju` `May 17–29`; `Mudda Ve/Su × Pat Mo` `Nov 1–Dec 12`). |
| **5. Daily Transits Over Varsha/Saham Degrees + Double Transit** | **10%** | Exact weekly trigger dates when `Su/Me/Ve/Ma/Ju` cross active Saham degrees (`±3°`) or `Sa/Ju` station/shift signs. |
| **Hard Veto Modifier: `Radda` / `Manahoo` / `Duhphali Kutta` Active in Mudda × Patyayini** | **`-25%` to `-40%` Veto** | Overrides optimistic surface yogas whenever an active Mudda/Patyayini pair triggers a stored `Radda` or `Manahoo` pair (e.g., `Mudda Ma × Pat Mo` `Mar 2–24` = `#1 Blocked-Deal Trap`). |

---

## 4. Promotion vs. Job-Change Differential Significator Matrix

A critical flaw in naive career techniques is using one generic "career score" for both **internal promotion** and **external job change**. In reality, the same chart period can score **Low (`25%`) for Promotion** and **High (`75%`) for Job Change**! All four techniques apply this split:

| Factor | **(a) Internal Promotion / Title Elevation** | **(b) External Job Change / Role Pivot** | **(c) Outreach/Interview vs. Offer/Signing Split** |
|---|---|---|---|
| **Primary Natal Houses** | `10H` (rank/authority), `9H` (boss/sponsor/grace), `11H` (elevation/gains), `1H` (standing) | `3H` (resignation/outreach/change of seat), `6H` (new service contract), `7H` (new external employer/partner), `8H` (discontinuity/reorg), `12H` (exit old org / MNC) | **Outreach:** `3H`, `6H`, `7H`, `Me` direct, `Ma` strong. **Closing/Signing:** `10H`, `11H`, `2H`, `9H`, zero `Me Rx`, zero eclipse orb. |
| **Primary Arudhas** | `AL` (public image), `A10` (status), `A11` (rewards) | `A10` in `7H` (external career), `A6` (competitive switch), `A8` (turnaround/exit), `A12` | `A10`/`A11` activation favors offer conversion; `A6`/`A3` favors active interviewing. |
| **Divisional Check (`D10`)** | `D10` `10H/10L`, `11H`, `1H`, `9H`, clean `Sun`/`Jupiter`/`Mercury` | `D10` `6H`, `7H`, `3H`, `12H` (`10L` in `12H` = out-of-org / global seat) | `D10` `5H/6H` (domain craft + interviews) vs. `D10` `10H/11H` (title & comp lock-in). |
| **Dasha Geometry (`9×9`)** | `1, 5, 9` (`trikona`) and `4, 7, 10` (`kendra`) from MD without combustion/obstruction | `6/8 Shadashtaka`, `2/12 Dwirdwadasha` (e.g., `Su -> Me` `2nd` from Su, `12th` from Me = shedding old seat for higher pay!), `Dasha Sandhi`, `8L`/`12L` AD | `6/8` & `8H` eclipses create **push/exit pressure** (raises job-change motivation) while **blocking clean signing** until eclipse/Rx clears. |
| **Tajaka Sahams (Method 5)** | `Rajya` (in Kendra/Trikona), `Gaurava`, `Yashas`, `Punya`, `Karya Siddhi` in `1H/10H` | `Paradesa` (in `10H` or `2H`), `Vyaapaara`, `Asha` in `7H`, `Muntha` in `3H`, `Munthesha` in `7H` | `Bandhana` near `10L` = golden handcuffs; `Radda`/`Manahoo` = rescinded/stalled offers (`Hold`). |
