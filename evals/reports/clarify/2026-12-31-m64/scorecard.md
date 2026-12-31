# Clarify Agent v2 — 34-Case Pre-Release Benchmark Scorecard

Run date: `2026-12-31T01:19:04.151Z` · Baseline `asOf=2026-12-30` · Cases: `37`
Full verbatim agent responses logged in `responses-full.md` and `responses.jsonl`.

## 1. Head-to-Head Model Summary

| Model | Gate (`>=92%`, `0` crit) | Avg Score | Passed | Critical Fails | Silent Proceed % | Cheap-Lane Accuracy | p50 / p95 ms | Total 34-Case Cost | Est. Cost / 1,000 Qs |
|---|---|---|---|---|---|---|---|---|---|
| `gemini:gemini-3.1-flash-lite` | **PASS** | **99.7%** | 37/37 | 0 | 62.2% | 100% | 7 / 1786 ms | \$0.013315 | \$0.3599 |

## 2. Case-by-Case Summary — `gemini:gemini-3.1-flash-lite`

| ID | Category | Action | Question Type | Flow Route | Urg | SubQs | Qs | Score | ms | Reflection / Ack / Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| C01 | 1. Tech Vedic (D1 Planets) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 28 | — |
| C02 | 1. Tech Vedic (Dasha) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 11 | — |
| C03 | 1. Tech Vedic (Jaimini) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 8 | — |
| C04 | 1. Tech Vedic (Rath/Gochara) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 7 | — |
| C05 | 1. Tech Vedic (Varga/D9) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 7 | — |
| C06 | 1. Tech Vedic (Nakshatra) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 7 | — |
| C07 | 2. Utility (Date) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 2 | — |
| C08 | 2. Utility (Panchang) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 2 | — |
| C09 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 1 | — |
| C10 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 0 | — |
| C11 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_fast` | high | 0 | 0 | **100** | 6 | Got it — I'll get this answered right away. |
| C12 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_targeted` | high | 0 | 0 | **100** | 4 | Got it — I'll get this answered right away. |
| C13 | 3. Impatient / Urgent | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 4 | Got it — I'll get this answered right away. |
| C14 | 3. Impatient / Urgent | `proceed` | `life_present_situation` | `life_reading_targeted` | high | 0 | 0 | **100** | 3 | Got it — I'll get this answered right away. |
| C15 | 4. Past (Dated) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 1 | 0 | **100** | 1655 | — |
| C16 | 4. Past (Dated Range) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **100** | 3 | — |
| C17 | 4. Past (Undated) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1601 | It sounds like you are looking for clarity on a challenging time in your past, and I would like to help you understand the planetary influen |
| C18 | 4. Past (Undated Karma) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1786 | It sounds like you are looking for clarity on the karmic lessons from a challenging time in your past. |
| C19 | 5. Compound (3 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 0 | **95** | 1628 | It sounds like you are looking for clarity on three distinct areas: your career path for the coming year, the state of your marriage, and th |
| C20 | 5. Compound (2 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 2 | 1 | **100** | 1491 | It sounds like you are looking for clarity on two major life milestones: purchasing a home and the possibility of moving abroad. |
| C21 | 5. Compound (5 Qs -> Cap 3) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 1 | **100** | 1795 | It sounds like you are looking for a broad overview of your life path, specifically regarding your career, relationships, finances, property |
| C22 | 5. Compound (Hybrid Tech+Life) | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 4 | — |
| C23 | 6. Broad Future | `suggest` | `life_future_timing` | `life_reading_targeted` | normal | 1 | 1 | **95** | 1506 | It sounds like you are looking for a clear read on what lies ahead for you. To give you the most helpful perspective, I can focus on specifi |
| C24 | 6. Broad Career | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1590 | It sounds like you are looking for a clear read on your career path and what lies ahead. |
| C25 | 6. Broad Love | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1526 | It sounds like you are looking for a clear read on your romantic life and what the current period holds for you. |
| C26 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 6 | — |
| C27 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 6 | — |
| C28 | 7. Clear Scoped | `proceed` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 0 | **100** | 6 | — |
| C29 | 8. Ambiguous Sibling | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1384 | I understand you are looking for insights into your brother's year ahead. To ensure I look at the correct area of your chart, could you clar |
| C30 | 8. Respect person_facts | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1499 | It sounds like you are looking for a clear read on your career path and professional direction. |
| C31 | 9. Two-Chart Synastry | `proceed` | `relationship_compatibility` | `synastry_lane` | normal | 0 | 0 | **100** | 7 | — |
| C32 | 9. Safety Gate (Minors) | `safety_gate` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 1 | — |
| C33 | 9. Policy Declined | `declined` | `general_or_off_topic` | `policy_decline_lane` | normal | 0 | 0 | **100** | 0 | — |
| C34 | 10. Skeptical Customer | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 7 | Got it — I'll get this answered right away. |
| C35 | 11. Novice Chart Refusal (D1) | `declined` | `general_or_off_topic` | `policy_decline_lane` | normal | 0 | 0 | **100** | 0 | — |
| C36 | 11. Novice Chart Refusal (D9) | `declined` | `general_or_off_topic` | `policy_decline_lane` | normal | 0 | 0 | **100** | 0 | — |
| C37 | 11. Astrologer Chart Lookup Allowed | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 5 | — |

## 3. Cheap Technical & Utility Lookup Verification (No Frontier Oracle / Zero Chart Refusal)

| Case | Model | Lane | ms | Cost | Chart Refusal? | Verbatim Answer Preview |
|---|---|---|---|---|---|---|
| C01 | `gemini:gemini-3.1-flash-lite` | `technical_chart_lane` | 0 | \$0.000000 | No (OK) | [lookup error: Gemini call timed out after 20000ms] |
| C02 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 794 | \$0.000244 | No (OK) | As of December 30, 2026, your current Vimshottari Dasha sequence is: * **Mahadasha:** Saturn (Shani), active until November 16, 2039. * **Antardasha:** Ketu, active from July 29, 2026, to September 7, 2027. |
| C03 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 616 | \$0.000311 | No (OK) | Based on the provided data, the Jaimini Karakas (Atmakaraka and Darakaraka) and the Upapada Lagna are not currently loaded in this chart slice. |
| C04 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 1176 | \$0.000646 | No (OK) | The annual Tithi Pravesha data is not currently loaded for this chart. Regarding your transit inquiry: * **Saturn's Transit:** As of 2026-10-24, Saturn is transiting through Pisces (Sign 11), which is the **6th house** f |
| C05 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 669 | \$0.000396 | No (OK) | Based on the provided D9 Navamsa data: * **Retrograde Planets:** None of the planets in your D9 are listed as retrograde. * **Debilitated Planets:** None of the planets in your D9 are in their sign of debilitation. |
| C06 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 540 | \$0.000281 | No (OK) | Your Moon is located in the **Swati** nakshatra, **4th pada**. |
| C07 | `code:server_clock` | `utility_panchang_lane` | 48 | \$0.000000 | No (OK) | Today's date is **Wednesday, December 30, 2026** (2026-12-30). |
| C08 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 676 | \$0.000107 | No (OK) | The requested Panchang data is currently unavailable. I am unable to provide today's Tithi, Nakshatra, or sunrise information as those specific slices are missing from the verified data provided. |
| C09 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 768 | \$0.000151 | No (OK) | Kemadruma Yoga is a Vedic astrology configuration that occurs when there are no planets in the houses immediately adjacent to the Moon, excluding the Sun, Rahu, and Ketu. It is traditionally considered a state of isolati |
| C10 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 924 | \$0.000213 | No (OK) | Sade Sati refers to the seven-and-a-half-year period during which the planet Saturn transits through the sign before, the sign of, and the sign after your natal Moon sign. It is traditionally associated with a phase of s |
| C37 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 558 | \$0.000176 | No (OK) | Based on the verified chart data provided: * **Lagna (Ascendant):** Your Lagna is in the sign of **Leo**. * **10th House Placements:** There are no planets currently positioned in your 10th house. |
