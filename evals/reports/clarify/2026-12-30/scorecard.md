# Clarify Agent v2 — 34-Case Pre-Release Benchmark Scorecard

Run date: `2026-12-30T17:14:20.639Z` · Baseline `asOf=2026-12-30` · Cases: `34`
Full verbatim agent responses logged in `responses-full.md` and `responses.jsonl`.

## 1. Head-to-Head Model Summary

| Model | Gate (`>=92%`, `0` crit) | Avg Score | Passed | Critical Fails | Silent Proceed % | Cheap-Lane Accuracy | p50 / p95 ms | Total 34-Case Cost | Est. Cost / 1,000 Qs |
|---|---|---|---|---|---|---|---|---|---|
| `gemini:gemini-3.1-flash-lite` | **PASS** | **99.7%** | 34/34 | 0 | 64.7% | 100% | 62 / 5167 ms | \$0.013740 | \$0.4041 |
| `gemini:gemini-3.5-flash-lite` | **PASS** | **97.4%** | 31/34 | 0 | 73.5% | 100% | 219 / 5777 ms | \$0.016161 | \$0.4753 |
| `rules-offline-fake` | **PASS** | **100%** | 34/34 | 0 | 64.7% | 100% | 3 / 5 ms | \$0.000000 | \$0.0000 |

## 2. Case-by-Case Summary — `gemini:gemini-3.1-flash-lite`

| ID | Category | Action | Question Type | Flow Route | Urg | SubQs | Qs | Score | ms | Reflection / Ack / Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| C01 | 1. Tech Vedic (D1 Planets) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 62 | — |
| C02 | 1. Tech Vedic (Dasha) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 22 | — |
| C03 | 1. Tech Vedic (Jaimini) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 1112 | — |
| C04 | 1. Tech Vedic (Rath/Gochara) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 502 | — |
| C05 | 1. Tech Vedic (Varga/D9) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 9 | — |
| C06 | 1. Tech Vedic (Nakshatra) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 24 | — |
| C07 | 2. Utility (Date) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 1 | — |
| C08 | 2. Utility (Panchang) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 2 | — |
| C09 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 61 | — |
| C10 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 423 | — |
| C11 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_fast` | high | 0 | 0 | **100** | 561 | Got it — I'll get this answered right away. |
| C12 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_targeted` | high | 0 | 0 | **100** | 43 | Got it — I'll get this answered right away. |
| C13 | 3. Impatient / Urgent | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 60 | Got it — I'll get this answered right away. |
| C14 | 3. Impatient / Urgent | `proceed` | `life_present_situation` | `life_reading_targeted` | high | 0 | 0 | **100** | 67 | Got it — I'll get this answered right away. |
| C15 | 4. Past (Dated) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 1 | 0 | **100** | 3823 | — |
| C16 | 4. Past (Dated Range) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **100** | 5 | — |
| C17 | 4. Past (Undated) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 1 | 1 | **100** | 3392 | It sounds like you are looking for clarity on a challenging time in your past, and I would like to help you understand the planetary influen |
| C18 | 4. Past (Undated Karma) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 1 | 1 | **100** | 3801 | It sounds like you are looking for clarity on the karmic lessons from a challenging time in your past. |
| C19 | 5. Compound (3 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 0 | **92** | 5167 | It sounds like you are looking for clarity on three distinct areas: your career path for this year, the trajectory of your marriage, and the |
| C20 | 5. Compound (2 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 2 | 1 | **100** | 3411 | It sounds like you are looking for clarity on two major life milestones: purchasing a home and the possibility of moving abroad. |
| C21 | 5. Compound (5 Qs -> Cap 3) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 1 | **100** | 3144 | It sounds like you are looking for a broad overview of your life path, specifically regarding your career, love life, finances, property, an |
| C22 | 5. Compound (Hybrid Tech+Life) | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 7 | — |
| C23 | 6. Broad Future | `suggest` | `life_future_timing` | `life_reading_targeted` | normal | 1 | 1 | **97** | 7069 | It sounds like you are looking for a clear read on what lies ahead. To give you the most helpful insight, I can focus on specific areas of y |
| C24 | 6. Broad Career | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 3715 | It sounds like you want a clear read on your career path. To give you the most relevant insight, could you clarify your focus? |
| C25 | 6. Broad Love | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1874 | It sounds like you want a clear read on your love life. To give you the most helpful perspective, I can focus on different timeframes. |
| C26 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 21 | — |
| C27 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 23 | — |
| C28 | 7. Clear Scoped | `proceed` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 0 | **100** | 17 | — |
| C29 | 8. Ambiguous Sibling | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1510 | It sounds like you are looking for guidance on how your brother's year ahead is shaping up. |
| C30 | 8. Respect person_facts | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 1 | 1 | **100** | 1596 | It sounds like you want a clear read on your career path. To give you the most relevant insight, could you clarify your focus? |
| C31 | 9. Two-Chart Synastry | `proceed` | `relationship_compatibility` | `synastry_lane` | normal | 0 | 0 | **100** | 9 | — |
| C32 | 9. Safety Gate (Minors) | `safety_gate` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 2 | — |
| C33 | 9. Policy Declined | `declined` | `general_or_off_topic` | `policy_decline_lane` | normal | 0 | 0 | **100** | 0 | — |
| C34 | 10. Skeptical Customer | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 11 | Got it — I'll get this answered right away. |

## 2. Case-by-Case Summary — `gemini:gemini-3.5-flash-lite`

| ID | Category | Action | Question Type | Flow Route | Urg | SubQs | Qs | Score | ms | Reflection / Ack / Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| C01 | 1. Tech Vedic (D1 Planets) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 21 | — |
| C02 | 1. Tech Vedic (Dasha) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 597 | — |
| C03 | 1. Tech Vedic (Jaimini) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 2136 | — |
| C04 | 1. Tech Vedic (Rath/Gochara) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 8 | — |
| C05 | 1. Tech Vedic (Varga/D9) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 5 | — |
| C06 | 1. Tech Vedic (Nakshatra) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 10 | — |
| C07 | 2. Utility (Date) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 1 | — |
| C08 | 2. Utility (Panchang) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 1 | — |
| C09 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 380 | — |
| C10 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 5 | — |
| C11 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_fast` | high | 0 | 0 | **100** | 180 | Got it — I'll get this answered right away. |
| C12 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_targeted` | high | 0 | 0 | **100** | 251 | Got it — I'll get this answered right away. |
| C13 | 3. Impatient / Urgent | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 219 | Got it — I'll get this answered right away. |
| C14 | 3. Impatient / Urgent | `proceed` | `life_present_situation` | `life_reading_targeted` | high | 0 | 0 | **100** | 268 | Got it — I'll get this answered right away. |
| C15 | 4. Past (Dated) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **100** | 1780 | — |
| C16 | 4. Past (Dated Range) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **100** | 5 | — |
| C17 | 4. Past (Undated) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **80** | 3127 | expected action=suggest, got proceed |
| C18 | 4. Past (Undated Karma) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 1 | **100** | 2130 | It looks like you are reflecting on a difficult past period and trying to understand the deeper lessons behind it. |
| C19 | 5. Compound (3 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 0 | **95** | 3161 | It sounds like you are asking about three important areas: your career direction for a job switch, the outlook for your marriage, and unders |
| C20 | 5. Compound (2 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 2 | 0 | **97** | 4339 | It sounds like you're asking about two distinct milestones: buying a home and the potential for moving abroad. · latency high: 4339ms |
| C21 | 5. Compound (5 Qs -> Cap 3) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 0 | **97** | 4624 | It sounds like you're asking about several different areas: your career trajectory, your love life, financial outlook, buying a home, and po |
| C22 | 5. Compound (Hybrid Tech+Life) | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 5 | — |
| C23 | 6. Broad Future | `suggest` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 2 | **100** | 2376 | It sounds like you want a clear read on what lies ahead for you. |
| C24 | 6. Broad Career | `proceed` | `life_present_situation` | `life_reading_targeted` | normal | 0 | 0 | **77** | 5777 | expected action=suggest, got proceed · latency high: 5777ms |
| C25 | 6. Broad Love | `suggest` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 2 | **90** | 2907 | It sounds like you want a clear read on your romantic path and what lies ahead. · expected qType=relationship_compatibility/life_present_sit |
| C26 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 107 | — |
| C27 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 89 | — |
| C28 | 7. Clear Scoped | `proceed` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 0 | **100** | 75 | — |
| C29 | 8. Ambiguous Sibling | `proceed` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 0 | **77** | 8159 | expected action=suggest, got proceed · latency high: 8159ms |
| C30 | 8. Respect person_facts | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 0 | 1 | **100** | 1776 | It sounds like you want a clear read on your current career path and trajectory. |
| C31 | 9. Two-Chart Synastry | `proceed` | `relationship_compatibility` | `synastry_lane` | normal | 0 | 0 | **100** | 3 | — |
| C32 | 9. Safety Gate (Minors) | `safety_gate` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 1 | — |
| C33 | 9. Policy Declined | `declined` | `general_or_off_topic` | `policy_decline_lane` | normal | 0 | 0 | **100** | 0 | — |
| C34 | 10. Skeptical Customer | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 3 | Got it — I'll get this answered right away. |

## 2. Case-by-Case Summary — `rules-offline-fake`

| ID | Category | Action | Question Type | Flow Route | Urg | SubQs | Qs | Score | ms | Reflection / Ack / Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| C01 | 1. Tech Vedic (D1 Planets) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 4 | — |
| C02 | 1. Tech Vedic (Dasha) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 4 | — |
| C03 | 1. Tech Vedic (Jaimini) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 3 | — |
| C04 | 1. Tech Vedic (Rath/Gochara) | `proceed` | `technical_dasha_transit` | `technical_chart_lane` | normal | 0 | 0 | **100** | 3 | — |
| C05 | 1. Tech Vedic (Varga/D9) | `proceed` | `technical_chart_lookup` | `technical_chart_lane` | normal | 0 | 0 | **100** | 3 | — |
| C06 | 1. Tech Vedic (Nakshatra) | `proceed` | `technical_jaimini_nakshatra` | `technical_chart_lane` | normal | 0 | 0 | **100** | 3 | — |
| C07 | 2. Utility (Date) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 0 | — |
| C08 | 2. Utility (Panchang) | `proceed` | `utility_date_panchang` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 1 | — |
| C09 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 0 | — |
| C10 | 2. Glossary | `proceed` | `astrology_glossary` | `utility_panchang_lane` | normal | 0 | 0 | **100** | 0 | — |
| C11 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_fast` | high | 0 | 0 | **100** | 2 | Got it — I'll get this answered right away. |
| C12 | 3. Impatient / Urgent | `proceed` | `life_decision_guidance` | `life_reading_targeted` | high | 0 | 0 | **100** | 2 | Got it — I'll get this answered right away. |
| C13 | 3. Impatient / Urgent | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 3 | Got it — I'll get this answered right away. |
| C14 | 3. Impatient / Urgent | `proceed` | `life_present_situation` | `life_reading_targeted` | high | 0 | 0 | **100** | 3 | Got it — I'll get this answered right away. |
| C15 | 4. Past (Dated) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **100** | 3 | — |
| C16 | 4. Past (Dated Range) | `proceed` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 0 | **100** | 4 | — |
| C17 | 4. Past (Undated) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 1 | **100** | 2 | Sounds like you want to understand what was behind that past stretch in your time-window outlook. |
| C18 | 4. Past (Undated Karma) | `suggest` | `life_past_retrospective` | `life_reading_targeted` | normal | 0 | 1 | **100** | 4 | Sounds like you want to understand what was behind that past stretch in your time-window outlook. |
| C19 | 5. Compound (3 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 1 | **100** | 3 | Sounds like you're asking about 3 separate areas: marriage, career and job, money and wealth. |
| C20 | 5. Compound (2 Qs) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 2 | 1 | **100** | 3 | Sounds like you're asking about 2 separate areas: property and vehicles, foreign and legal. |
| C21 | 5. Compound (5 Qs -> Cap 3) | `suggest` | `compound_multi_question` | `life_reading_multi_question` | normal | 3 | 1 | **100** | 5 | Sounds like you're asking about 3 separate areas: love and relationships, foreign and legal, career and job. |
| C22 | 5. Compound (Hybrid Tech+Life) | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 5 | — |
| C23 | 6. Broad Future | `suggest` | `general_or_off_topic` | `life_reading_targeted` | normal | 0 | 2 | **100** | 3 | Sounds like you would like a clear picture of what is unfolding for you. |
| C24 | 6. Broad Career | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 0 | 1 | **100** | 3 | Sounds like you want an honest check-in on your career and job. |
| C25 | 6. Broad Love | `suggest` | `relationship_compatibility` | `life_reading_targeted` | normal | 0 | 1 | **100** | 4 | Sounds like you want an honest check-in on your love and relationships. |
| C26 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 3 | — |
| C27 | 7. Clear Scoped | `proceed` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 3 | — |
| C28 | 7. Clear Scoped | `proceed` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 0 | **100** | 3 | — |
| C29 | 8. Ambiguous Sibling | `suggest` | `life_future_timing` | `life_reading_targeted` | normal | 0 | 1 | **100** | 4 | Sounds like you're checking on how things look for your brother. |
| C30 | 8. Respect person_facts | `suggest` | `life_present_situation` | `life_reading_targeted` | normal | 0 | 1 | **100** | 2 | Sounds like you want an honest check-in on your career and job. |
| C31 | 9. Two-Chart Synastry | `proceed` | `relationship_compatibility` | `synastry_lane` | normal | 0 | 0 | **100** | 4 | — |
| C32 | 9. Safety Gate (Minors) | `safety_gate` | `life_decision_guidance` | `life_reading_targeted` | normal | 0 | 0 | **100** | 0 | — |
| C33 | 9. Policy Declined | `declined` | `general_or_off_topic` | `policy_decline_lane` | normal | 0 | 0 | **100** | 0 | — |
| C34 | 10. Skeptical Customer | `proceed` | `life_future_timing` | `life_reading_targeted` | high | 0 | 0 | **100** | 3 | Got it — I'll get this answered right away. |

## 3. Cheap Technical & Utility Lookup Verification (No Frontier Oracle / Zero Chart Refusal)

| Case | Model | Lane | ms | Cost | Chart Refusal? | Verbatim Answer Preview |
|---|---|---|---|---|---|---|
| C01 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 3531 | \$0.000558 | No (OK) | Based on your D1 chart data, here are the planetary placements by house and sign: * **1st House (Virgo):** No occupants. * **2nd House (Libra):** Moon (Mo) * **3rd House (Scorpio):** Ketu (Ke) * **8th House (Aries):** Su |
| C02 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 2296 | \$0.000264 | No (OK) | As of December 30, 2026, your current Vimshottari Dasha cycle is as follows: * **Mahadasha:** Saturn (Shani), active from 2020-11-15 to 2039-11-16. * **Antardasha:** Ketu, active from 2026-07-29 to 2027-09-07. |
| C03 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 4534 | \$0.000376 | No (OK) | Based on the verified data provided: * **Atmakaraka:** Not available (Jaimini points data is missing). * **Darakaraka:** Not available (Jaimini points data is missing). * **Upapada Lagna:** Not available (Jaimini points  |
| C04 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 3425 | \$0.000618 | No (OK) | The annual Tithi Pravesha data is not currently loaded for this chart. Regarding your transit question: As of October 24, 2026, Saturn is transiting through **Pisces**, which is the **6th house** from your Moon. |
| C05 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 1898 | \$0.000388 | No (OK) | Based on the provided D9 Navamsa data: * **Retrograde Planets:** None of the planets in your D9 are listed as retrograde. * **Debilitated Planets:** None of the planets in your D9 are listed as debilitated. |
| C06 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 1960 | \$0.000278 | No (OK) | Your Moon is in the nakshatra **Swati**, located in the **4th pada**. |
| C07 | `code:server_clock` | `utility_panchang_lane` | 69 | \$0.000000 | No (OK) | Today's date is **Wednesday, December 30, 2026** (2026-12-30). |
| C08 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 4109 | \$0.000108 | No (OK) | I am unable to provide today's Tithi, Nakshatra, or sunrise time because the necessary Panchang data is currently missing from the verified source. Please check back later for updated information. |
| C09 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 1956 | \$0.000173 | No (OK) | Kemadruma Yoga is a Vedic astrology configuration that occurs when there are no planets in the houses immediately adjacent to the Moon, excluding the Sun, Rahu, and Ketu. It is traditionally considered a state of isolati |
| C10 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 2698 | \$0.000225 | No (OK) | Sade Sati refers to the seven-and-a-half-year period during which the planet Saturn transits through the sign before, the sign of, and the sign after your natal Moon sign. It is traditionally associated with a phase of s |
| C01 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 5504 | \$0.000586 | No (OK) | Based on your D1 chart data, here are the planetary placements by house: * **1st House (Virgo):** No occupants. * **2nd House (Libra):** Moon (Mo). * **3rd House (Scorpio):** Ketu (Ke). * **8th House (Aries):** Sun (Su), |
| C02 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 21199 | \$0.000264 | No (OK) | As of December 30, 2026, your current Vimshottari Dasha cycle is as follows: * **Mahadasha:** Saturn (Shani), active from 2020-11-15 to 2039-11-16. * **Antardasha:** Ketu, active from 2026-07-29 to 2027-09-07. |
| C03 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 1806 | \$0.000390 | No (OK) | Based on the verified data provided: * **Atmakaraka:** Not available (Jaimini points are missing from the provided data). * **Darakaraka:** Not available (Jaimini points are missing from the provided data). * **Upapada L |
| C04 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 1827 | \$0.000620 | No (OK) | The Tithi Pravesha year lord data is not currently loaded for this chart. Regarding your transit query: As of October 24, 2026, Saturn is transiting through **Pisces**, which is the **6th house** from your Moon. |
| C05 | `gemini-3.1-flash-lite` | `technical_chart_lane` | 1692 | \$0.000394 | No (OK) | Based on the provided D9 Navamsa data: * **Retrograde planets:** None of the planets listed in your D9 are marked as retrograde. * **Debilitated planets:** None of the planets listed in your D9 are in a sign of debilitat |
| C06 | `gemini:gemini-3.1-flash-lite` | `technical_chart_lane` | 0 | \$0.000000 | No (OK) | [lookup error: Gemini call timed out after 20000ms] |
| C07 | `code:server_clock` | `utility_panchang_lane` | 0 | \$0.000000 | No (OK) | Today's date is **Wednesday, December 30, 2026** (2026-12-30). |
| C08 | `gemini-3.1-flash-lite` | `utility_panchang_lane` | 2023 | \$0.000117 | No (OK) | I am unable to provide the specific Tithi, Nakshatra, or sunrise details as the necessary Panchang data for today is currently missing from the system. Please check back later once the daily Panchang slices have been upd |
| C09 | `gemini:gemini-3.1-flash-lite` | `utility_panchang_lane` | 0 | \$0.000000 | No (OK) | [lookup error: Gemini call timed out after 20000ms] |
| C10 | `gemini:gemini-3.1-flash-lite` | `utility_panchang_lane` | 0 | \$0.000000 | No (OK) | [lookup error: Gemini call timed out after 20000ms] |
