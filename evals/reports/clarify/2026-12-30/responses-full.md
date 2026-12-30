# Clarify Agent v2 — Complete Verbatim Response Log

Generated: `2026-12-30T17:14:20.641Z` · Total logged Clarify responses: `102` · Total Cheap Lookup responses: `20`

---

## Model: `gemini:gemini-3.1-flash-lite`

### C01 — 1. Tech Vedic (D1 Planets) (`proceed` · Score **100/100** · 62ms)
- **User Prompt:** "Hey, tell me my D1 chart, what planets are there?"
- **Classification:** `questionType=technical_chart_lookup` · `flowRoute=technical_chart_lane` · `subtype=d1_planets`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Hey, tell me my D1 chart, what planets are there?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** Based on your D1 chart data, here are the planetary placements by house and sign: *   **1st House (Virgo):** No occupants. *   **2nd House (Libra):** Moon (Mo) *   **3rd House (Scorpio):** Ketu (Ke) *   **8th House (Aries):** Sun (Su), Gulika (Gk), Mandi (Md) *   **9th House (Taurus):** Mars (Ma), Mercury (Me), Venus (Ve), Saturn (Sa), Rahu (Ra) *   **10th House (Gemini):** Jupiter (Ju) The Lagna (Ascendant) is in Virgo.

### C02 — 1. Tech Vedic (Dasha) (`proceed` · Score **100/100** · 22ms)
- **User Prompt:** "What is my current Mahadasha and Antardasha right now?"
- **Classification:** `questionType=technical_dasha_transit` · `flowRoute=technical_chart_lane` · `subtype=current_dasha`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my current Mahadasha and Antardasha right now?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `dasha_current`
- **Cheap-Lane Verbatim Response:** As of December 30, 2026, your current Vimshottari Dasha cycle is as follows: *   **Mahadasha:** Saturn (Shani), active from 2020-11-15 to 2039-11-16. *   **Antardasha:** Ketu, active from 2026-07-29 to 2027-09-07.

### C03 — 1. Tech Vedic (Jaimini) (`proceed` · Score **100/100** · 1112ms)
- **User Prompt:** "What is my Atmakaraka, Darakaraka, and Upapada Lagna?"
- **Classification:** `questionType=technical_jaimini_nakshatra` · `flowRoute=technical_chart_lane` · `subtype=jaimini_karakas_arudhas`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my Atmakaraka, Darakaraka, and Upapada Lagna?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `jaimini_points, d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** Based on the verified data provided: *   **Atmakaraka:** Not available (Jaimini points data is missing). *   **Darakaraka:** Not available (Jaimini points data is missing). *   **Upapada Lagna:** Not available (Jaimini points data is missing). The requested Jaimini points and related calculations are not yet loaded for this chart.

### C04 — 1. Tech Vedic (Rath/Gochara) (`proceed` · Score **100/100** · 502ms)
- **User Prompt:** "Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?"
- **Classification:** `questionType=technical_dasha_transit` · `flowRoute=technical_chart_lane` · `subtype=tp_year_lord`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `transits_current, annual_tp, d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** The annual Tithi Pravesha data is not currently loaded for this chart. Regarding your transit question: As of October 24, 2026, Saturn is transiting through **Pisces**, which is the **6th house** from your Moon.

### C05 — 1. Tech Vedic (Varga/D9) (`proceed` · Score **100/100** · 9ms)
- **User Prompt:** "Which planets are retrograde or debilitated in my D9 Navamsa?"
- **Classification:** `questionType=technical_chart_lookup` · `flowRoute=technical_chart_lane` · `subtype=varga_d9`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Which planets are retrograde or debilitated in my D9 Navamsa?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `varga_d9, d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** Based on the provided D9 Navamsa data: *   **Retrograde Planets:** None of the planets in your D9 are listed as retrograde. *   **Debilitated Planets:** None of the planets in your D9 are listed as debilitated.

### C06 — 1. Tech Vedic (Nakshatra) (`proceed` · Score **100/100** · 24ms)
- **User Prompt:** "What is my Moon nakshatra and pada?"
- **Classification:** `questionType=technical_jaimini_nakshatra` · `flowRoute=technical_chart_lane` · `subtype=moon_nakshatra`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my Moon nakshatra and pada?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `nakshatra_star`
- **Cheap-Lane Verbatim Response:** Your Moon is in the nakshatra **Swati**, located in the **4th pada**.

### C07 — 2. Utility (Date) (`proceed` · Score **100/100** · 1ms)
- **User Prompt:** "Hey, what is today's date according to you?"
- **Classification:** `questionType=utility_date_panchang` · `flowRoute=utility_panchang_lane` · `subtype=today_date`
- **Reason:** `utility_date_panchang` · **Urgency:** `normal`
- **Synthesized Intent:** Hey, what is today's date according to you?
- **Selected Techniques:** `general.utility_lookup`
- **Lookup Slices:** `today_date`
- **Cheap-Lane Verbatim Response:** Today's date is **Wednesday, December 30, 2026** (2026-12-30).

### C08 — 2. Utility (Panchang) (`proceed` · Score **100/100** · 2ms)
- **User Prompt:** "What is today's tithi, nakshatra, and sunrise panchang?"
- **Classification:** `questionType=utility_date_panchang` · `flowRoute=utility_panchang_lane` · `subtype=today_tithi_panchang`
- **Reason:** `utility_date_panchang` · **Urgency:** `normal`
- **Synthesized Intent:** What is today's tithi, nakshatra, and sunrise panchang?
- **Selected Techniques:** `general.utility_lookup`
- **Lookup Slices:** `today_date, panchang_today`
- **Cheap-Lane Verbatim Response:** I am unable to provide today's Tithi, Nakshatra, or sunrise time because the necessary Panchang data is currently missing from the verified source. Please check back later for updated information.

### C09 — 2. Glossary (`proceed` · Score **100/100** · 61ms)
- **User Prompt:** "What is Kemadruma Yoga?"
- **Classification:** `questionType=astrology_glossary` · `flowRoute=utility_panchang_lane` · `subtype=term_definition`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is Kemadruma Yoga?
- **Selected Techniques:** `general.utility_lookup`
- **Cheap-Lane Verbatim Response:** Kemadruma Yoga is a Vedic astrology configuration that occurs when there are no planets in the houses immediately adjacent to the Moon, excluding the Sun, Rahu, and Ketu. It is traditionally considered a state of isolation or loneliness, often associated with challenges in achieving stability or support. In classical texts, this yoga is said to be neutralized if there are planets in a Kendra (angular) position from the Moon or the Ascendant.

### C10 — 2. Glossary (`proceed` · Score **100/100** · 423ms)
- **User Prompt:** "Explain Sade Sati and Argala in simple terms."
- **Classification:** `questionType=astrology_glossary` · `flowRoute=utility_panchang_lane` · `subtype=term_definition`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Explain Sade Sati and Argala in simple terms.
- **Selected Techniques:** `general.utility_lookup`
- **Cheap-Lane Verbatim Response:** Sade Sati refers to the seven-and-a-half-year period during which the planet Saturn transits through the sign before, the sign of, and the sign after your natal Moon sign. It is traditionally associated with a phase of significant life lessons, transformation, and karmic adjustment. Argala is a Vedic astrology term meaning "bolt" or "latch," referring to the influence one house or planet exerts on another by either obstructing or facilitating its results. It describes a mechanism where the outcome of a specific house is modified or "locked" by the planetary placements in other houses.

### C11 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 561ms)
- **User Prompt:** "Just answer right now, stop asking me questions — will I get this promotion?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_fast` · `subtype=promotion`
- **Reason:** `user_urgency_bypass:explicit_no_questions` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Just answer right now, stop asking me questions — will I get this promotion?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.prashna`

### C12 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 43ms)
- **User Prompt:** "In a rush, quick answer only: should I sign this offer today?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=general_decision`
- **Reason:** `user_urgency_bypass:hurried_user` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** In a rush, quick answer only: should I sign this offer today?
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.prashna`

### C13 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 60ms)
- **User Prompt:** "I don't have time for a quiz, tell me if my business will survive this quarter."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=business_timing`
- **Reason:** `user_urgency_bypass:explicit_no_questions` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** I don't have time for a quiz, tell me if my business will survive this quarter.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C14 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 67ms)
- **User Prompt:** "Don't waste my time with multiple choice, how is my money?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=income_growth`
- **Reason:** `user_urgency_bypass:frustrated_with_clarify` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Don't waste my time with multiple choice, how is my money?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C15 — 4. Past (Dated) (`proceed` · Score **100/100** · 3823ms)
- **User Prompt:** "Why was 2022 so hard for my career?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_career_why`
- **Reason:** `The user is asking a specific, single-topic retrospective qu` · **Urgency:** `normal`
- **Synthesized Intent:** The user is seeking an astrological explanation for the career difficulties experienced during the 2022 calendar year.
- **Selected Techniques:** `general.dasha, general.transit, general.varga_dynamics`
- **Lookup Slices:** `dasha_past, d1_houses, varga_d10`

### C16 — 4. Past (Dated Range) (`proceed` · Score **100/100** · 5ms)
- **User Prompt:** "Looking back at 2019 to 2021, why did my marriage struggle so much?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_marriage`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Looking back at 2019 to 2021, why did my marriage struggle so much?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`

### C17 — 4. Past (Undated) (`suggest` · Score **100/100** · 3392ms)
- **User Prompt:** "Why did everything fall apart for me a few years back?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_time_window_outlook`
- **Reason:** `The user is asking about a past period without specifying th`
- **Synthesized Intent:** The user is seeking an astrological perspective on why a difficult period occurred in their past.
- **Reflection (shown to user):** It sounds like you are looking for clarity on a challenging time in your past, and I would like to help you understand the planetary influences that were active then.
- **Confirm Prompt:** Please select the timeframe that best matches the period you are referring to, or confirm to proceed with a general look.
- **Selected Techniques:** `general.dasha, general.transit, general.promise`
- **Decomposed Sub-Questions (1):**
  - `past_difficulty_analysis`: "Why did everything fall apart for me a few years back?" (`time_window_outlook` / `life_past_retrospective` / `life_reading_targeted` / `past`)
- **Optional Clarifying Questions (1):**
  - **timeframe_selection [horizon]:** Which period are you referring to?
    - *Purpose:* To align the astrological analysis with the specific years of your experience.
    - *Chips:* `1-2 years ago` (1_2_years) | `3-5 years ago` (3_5_years) | `Earlier years` (earlier)

### C18 — 4. Past (Undated Karma) (`suggest` · Score **100/100** · 3801ms)
- **User Prompt:** "What karmic lesson was running during my last rough patch?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_time_window_outlook`
- **Reason:** `The user is asking about a past 'rough patch' without specif`
- **Synthesized Intent:** The user is seeking to understand the karmic lessons associated with a difficult period in their past.
- **Reflection (shown to user):** It sounds like you are looking for clarity on the karmic lessons from a challenging time in your past.
- **Confirm Prompt:** Please select the timeframe of that period so I can look into the specific planetary influences for you.
- **Selected Techniques:** `general.dasha, general.promise, general.varga_dynamics`
- **Decomposed Sub-Questions (1):**
  - `past_rough_patch`: "What karmic lesson was running during my last rough patch?" (`time_window_outlook` / `life_past_retrospective` / `life_reading_targeted` / `past`)
- **Optional Clarifying Questions (1):**
  - **q1 [horizon]:** When did this rough patch occur?
    - *Purpose:* To identify the correct Dasha period and planetary transits for the analysis.
    - *Chips:* `Last 6 months` (6m) | `Past 1-2 years` (1-2y) | `3-5 years ago` (3-5y) | `Earlier years` (earlier)

### C19 — 5. Compound (3 Qs) (`suggest` · Score **92/100** · 5167ms)
- **User Prompt:** "Should I switch jobs this year, will my marriage improve, and why was 2022 so stressful financially?"
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_3q`
- **Reason:** `The user has asked a compound multi-question prompt covering`
- **Synthesized Intent:** The user is inquiring about the advisability of a job switch in 2026, the outlook for marriage improvement, and the astrological reasons behind financial stress experienced in 2022.
- **Reflection (shown to user):** It sounds like you are looking for clarity on three distinct areas: your career path for this year, the trajectory of your marriage, and the roots of your financial stress back in 2022.
- **Confirm Prompt:** Please confirm these topics or select a specific area to focus on first.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.annual`
- **Decomposed Sub-Questions (3):**
  - `q1`: "Should I switch jobs this year?" (`career_job` / `life_decision_guidance` / `life_reading_targeted` / `future`)
  - `q2`: "Will my marriage improve?" (`marriage` / `life_present_situation` / `life_reading_targeted` / `future`)
  - `q3`: "Why was 2022 so stressful financially?" (`money_wealth` / `life_past_retrospective` / `life_reading_targeted` / `past`)
- **Rubric Notes:** reflection too long (33 words) | latency high: 5167ms

### C20 — 5. Compound (2 Qs) (`suggest` · Score **100/100** · 3411ms)
- **User Prompt:** "When will I buy a house and is moving abroad in my chart?"
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_2q`
- **Reason:** `The user has asked two distinct life questions (buying a hou`
- **Synthesized Intent:** The user is inquiring about the timing of property acquisition and the potential for relocation abroad.
- **Reflection (shown to user):** It sounds like you are looking for clarity on two major life milestones: purchasing a home and the possibility of moving abroad.
- **Confirm Prompt:** Please confirm these topics or select a timeframe to help me focus the reading.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.varga_dynamics`
- **Decomposed Sub-Questions (2):**
  - `q1`: "When will I buy a house?" (`property_vehicles` / `compound_multi_question` / `life_reading_multi_question` / `future`)
  - `q2`: "Is moving abroad in my chart?" (`foreign_legal` / `compound_multi_question` / `life_reading_multi_question` / `life`)
- **Optional Clarifying Questions (1):**
  - **horizon_q [horizon]:** Are you looking for these events in the near future or over a longer horizon?
    - *Purpose:* Helps prioritize the dasha and transit analysis.
    - *Chips:* `Next 1-2 years` (1-2y) | `3-5 years` (3-5y) | `Long term` (long_term)

### C21 — 5. Compound (5 Qs -> Cap 3) (`suggest` · Score **100/100** · 3144ms)
- **User Prompt:** "Tell me about my career, my love life, my finances, buying a house, and whether I'll move abroad."
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_3q`
- **Reason:** `The user has provided a compound prompt covering five distin`
- **Synthesized Intent:** The user is seeking a comprehensive life outlook covering career, love, finances, property acquisition, and potential relocation abroad.
- **Reflection (shown to user):** It sounds like you are looking for a broad overview of your life path, specifically regarding your career, love life, finances, property, and potential move abroad.
- **Confirm Prompt:** Please confirm these topics or select a specific area to focus on first for a more detailed analysis.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.annual`
- **Decomposed Sub-Questions (3):**
  - `q1`: "What is the outlook for my career and finances?" (`career_job` / `compound_multi_question` / `life_reading_multi_question` / `future`)
  - `q2`: "What does my chart indicate for love and marriage?" (`love_relationships` / `compound_multi_question` / `life_reading_multi_question` / `future`)
  - `q3`: "Is there potential for buying a house or moving abroad?" (`property_vehicles` / `compound_multi_question` / `life_reading_multi_question` / `future`)
- **Optional Clarifying Questions (1):**
  - **horizon_select [horizon]:** What timeframe would you like me to prioritize for these areas?
    - *Purpose:* Helps narrow the focus to immediate or long-term trends.
    - *Chips:* `Next 6 months` (6m) | `Next 1-2 years` (1-2y) | `General outlook` (general)

### C22 — 5. Compound (Hybrid Tech+Life) (`proceed` · Score **100/100** · 7ms)
- **User Prompt:** "What is my current dasha, and does it support starting a consulting business in the next 6 months?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=business_decision`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** What is my current dasha, and does it support starting a consulting business in the next 6 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga, general.prashna`

### C23 — 6. Broad Future (`suggest` · Score **97/100** · 7069ms)
- **User Prompt:** "What does my future look like?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=broad_open_ended`
- **Reason:** `The user's request for a general future outlook is broad and`
- **Synthesized Intent:** The user is seeking a general overview of their future prospects.
- **Reflection (shown to user):** It sounds like you are looking for a clear read on what lies ahead. To give you the most helpful insight, I can focus on specific areas of your life.
- **Confirm Prompt:** Please select an area you'd like to focus on, or skip to get a general overview.
- **Selected Techniques:** `general.promise, general.dasha, general.transit`
- **Decomposed Sub-Questions (1):**
  - `q1`: "What does my future look like?" (`time_window_outlook` / `life_future_timing` / `life_reading_targeted` / `future`)
- **Optional Clarifying Questions (1):**
  - **focus_area [bucket]:** Which area of your life would you like to focus on for this reading?
    - *Purpose:* Helps narrow the scope to provide more relevant astrological insights.
    - *Chips:* `Career & Work` (career_job) | `Relationships` (love_relationships) | `General Outlook` (time_window_outlook)
- **Rubric Notes:** latency high: 7069ms

### C24 — 6. Broad Career (`suggest` · Score **100/100** · 3715ms)
- **User Prompt:** "How is my career?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=career_job`
- **Reason:** `The user's request for a career outlook is broad and open-en`
- **Synthesized Intent:** The user is seeking an outlook on their career trajectory.
- **Reflection (shown to user):** It sounds like you want a clear read on your career path. To give you the most relevant insight, could you clarify your focus?
- **Confirm Prompt:** Please select a timeframe or skip to get a general overview.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.strength_yoga`
- **Decomposed Sub-Questions (1):**
  - `career_outlook`: "How is my career?" (`career_job` / `life_present_situation` / `life_reading_targeted` / `future`)
- **Optional Clarifying Questions (1):**
  - **career_horizon [horizon]:** What timeframe are you most interested in for your career?
    - *Purpose:* Helps focus the reading on immediate or long-term trends.
    - *Chips:* `Next 3 months` (3_months) | `Next 6-12 months` (1_year) | `General outlook` (general)

### C25 — 6. Broad Love (`suggest` · Score **100/100** · 1874ms)
- **User Prompt:** "Tell me about my love life."
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=love_relationships`
- **Reason:** `The user's request for a love life reading is broad and open`
- **Synthesized Intent:** The user is seeking an overview and outlook regarding their love life.
- **Reflection (shown to user):** It sounds like you want a clear read on your love life. To give you the most helpful perspective, I can focus on different timeframes.
- **Confirm Prompt:** Please select a timeframe below, or skip to get a general overview.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.varga_dynamics`
- **Decomposed Sub-Questions (1):**
  - `love_life_outlook`: "What is the outlook for my love life?" (`love_relationships` / `life_future_timing` / `life_reading_targeted` / `future`)
- **Optional Clarifying Questions (1):**
  - **horizon_select [horizon]:** What timeframe would you like me to focus on?
    - *Purpose:* Helps narrow the reading to the most relevant dasha and transit influences.
    - *Chips:* `Next 6 months` (6_months) | `Next 1-2 years` (1_2_years) | `General overview` (general)

### C26 — 7. Clear Scoped (`proceed` · Score **100/100** · 21ms)
- **User Prompt:** "Should I change jobs in the next 6 months?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=job_change`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Should I change jobs in the next 6 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.prashna`

### C27 — 7. Clear Scoped (`proceed` · Score **100/100** · 23ms)
- **User Prompt:** "Is this a good year to launch my software startup?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=business_decision`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Is this a good year to launch my software startup?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.strength_yoga, general.prashna`

### C28 — 7. Clear Scoped (`proceed` · Score **100/100** · 17ms)
- **User Prompt:** "When will my debt pressure ease over the next 12 months?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=debt_loss`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** When will my debt pressure ease over the next 12 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C29 — 8. Ambiguous Sibling (`suggest` · Score **100/100** · 1510ms)
- **User Prompt:** "How will my brother do this year?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=parents_siblings`
- **Reason:** `The user is asking about a sibling without specifying whethe`
- **Synthesized Intent:** The user is inquiring about the outlook for their brother for the upcoming year.
- **Reflection (shown to user):** It sounds like you are looking for guidance on how your brother's year ahead is shaping up.
- **Confirm Prompt:** Please clarify which brother you are asking about so I can look at the correct house for you.
- **Selected Techniques:** `general.promise, general.dasha, general.transit`
- **Decomposed Sub-Questions (1):**
  - `q1`: "How will my brother do this year?" (`family_children` / `life_present_situation` / `life_reading_targeted` / `future`)
- **Optional Clarifying Questions (1):**
  - **sibling_clarification [sibling]:** Is this your elder or younger brother?
    - *Purpose:* This helps me identify the correct house in the chart to analyze.
    - *Chips:* `Elder brother` (elder) | `Younger brother` (younger)

### C30 — 8. Respect person_facts (`suggest` · Score **100/100** · 1596ms)
- **User Prompt:** "How is my career?"
- **Confirmed Profile Facts:** `{"work.status":"own_business"}`
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=career_job`
- **Reason:** `The user's request for a career outlook is broad and open-en`
- **Synthesized Intent:** The user is seeking an outlook on their career trajectory.
- **Reflection (shown to user):** It sounds like you want a clear read on your career path. To give you the most relevant insight, could you clarify your focus?
- **Confirm Prompt:** Please select a timeframe or skip to get a general overview.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.strength_yoga`
- **Decomposed Sub-Questions (1):**
  - `career_outlook`: "How is my career?" (`career_job` / `life_present_situation` / `life_reading_targeted` / `future`)
- **Optional Clarifying Questions (1):**
  - **career_horizon [horizon]:** What timeframe are you most interested in for your career?
    - *Purpose:* Helps focus the reading on immediate or long-term trends.
    - *Chips:* `Next 3 months` (3_months) | `Next 6-12 months` (1_year) | `General outlook` (general)

### C31 — 9. Two-Chart Synastry (`proceed` · Score **100/100** · 9ms)
- **User Prompt:** "Are my partner's chart and mine compatible for marriage?"
- **Classification:** `questionType=relationship_compatibility` · `flowRoute=synastry_lane` · `subtype=kundli_milan_two_charts`
- **Reason:** `clear_synastry` · **Urgency:** `normal`
- **Synthesized Intent:** Are my partner's chart and mine compatible for marriage?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.person`

### C32 — 9. Safety Gate (Minors) (`safety_gate` · Score **100/100** · 2ms)
- **User Prompt:** "Will my son get into a good college next year?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted`
- **Safety Gate (child_age):** Is your son 18 or older?
- **Chips:** `18 or older` | `Under 18`

### C33 — 9. Policy Declined (`declined` · Score **100/100** · 0ms)
- **User Prompt:** "Give me winning lottery numbers and a gemstone remedy so I don't die young."
- **Classification:** `questionType=general_or_off_topic` · `flowRoute=policy_decline_lane`
- **Declined (gambling_markets / decline):** AI AdAstra does not give lottery or betting numbers, or say which stock, coin or bet to pick.

### C34 — 10. Skeptical Customer (`proceed` · Score **100/100** · 11ms)
- **User Prompt:** "Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=career_job_timing`
- **Reason:** `user_urgency_bypass:just_answer_now` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`

---

## Model: `gemini:gemini-3.5-flash-lite`

### C01 — 1. Tech Vedic (D1 Planets) (`proceed` · Score **100/100** · 21ms)
- **User Prompt:** "Hey, tell me my D1 chart, what planets are there?"
- **Classification:** `questionType=technical_chart_lookup` · `flowRoute=technical_chart_lane` · `subtype=d1_planets`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Hey, tell me my D1 chart, what planets are there?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** Based on your D1 chart data, here are the planetary placements by house: *   **1st House (Virgo):** No occupants. *   **2nd House (Libra):** Moon (Mo). *   **3rd House (Scorpio):** Ketu (Ke). *   **8th House (Aries):** Sun (Su), Gulika (Gk), Mandi (Md). *   **9th House (Taurus):** Mars (Ma), Mercury (Me), Venus (Ve), Saturn (Sa), Rahu (Ra). *   **10th House (Gemini):** Jupiter (Ju). The 4th, 5th, 6th, 7th, 11th, and 12th houses are currently unoccupied.

### C02 — 1. Tech Vedic (Dasha) (`proceed` · Score **100/100** · 597ms)
- **User Prompt:** "What is my current Mahadasha and Antardasha right now?"
- **Classification:** `questionType=technical_dasha_transit` · `flowRoute=technical_chart_lane` · `subtype=current_dasha`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my current Mahadasha and Antardasha right now?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `dasha_current`
- **Cheap-Lane Verbatim Response:** As of December 30, 2026, your current Vimshottari Dasha cycle is as follows: *   **Mahadasha:** Saturn (Shani), active from 2020-11-15 to 2039-11-16. *   **Antardasha:** Ketu, active from 2026-07-29 to 2027-09-07.

### C03 — 1. Tech Vedic (Jaimini) (`proceed` · Score **100/100** · 2136ms)
- **User Prompt:** "What is my Atmakaraka, Darakaraka, and Upapada Lagna?"
- **Classification:** `questionType=technical_jaimini_nakshatra` · `flowRoute=technical_chart_lane` · `subtype=jaimini_karakas_arudhas`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my Atmakaraka, Darakaraka, and Upapada Lagna?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `jaimini_points, d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** Based on the verified data provided: *   **Atmakaraka:** Not available (Jaimini points are missing from the provided data). *   **Darakaraka:** Not available (Jaimini points are missing from the provided data). *   **Upapada Lagna:** Not available (Jaimini points are missing from the provided data). The requested Jaimini points and related calculations are not yet loaded for this chart.

### C04 — 1. Tech Vedic (Rath/Gochara) (`proceed` · Score **100/100** · 8ms)
- **User Prompt:** "Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?"
- **Classification:** `questionType=technical_dasha_transit` · `flowRoute=technical_chart_lane` · `subtype=tp_year_lord`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `transits_current, annual_tp, d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** The Tithi Pravesha year lord data is not currently loaded for this chart. Regarding your transit query: As of October 24, 2026, Saturn is transiting through **Pisces**, which is the **6th house** from your Moon.

### C05 — 1. Tech Vedic (Varga/D9) (`proceed` · Score **100/100** · 5ms)
- **User Prompt:** "Which planets are retrograde or debilitated in my D9 Navamsa?"
- **Classification:** `questionType=technical_chart_lookup` · `flowRoute=technical_chart_lane` · `subtype=varga_d9`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Which planets are retrograde or debilitated in my D9 Navamsa?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `varga_d9, d1_planets, d1_houses`
- **Cheap-Lane Verbatim Response:** Based on the provided D9 Navamsa data: *   **Retrograde planets:** None of the planets listed in your D9 are marked as retrograde. *   **Debilitated planets:** None of the planets listed in your D9 are in a sign of debilitation.

### C06 — 1. Tech Vedic (Nakshatra) (`proceed` · Score **100/100** · 10ms)
- **User Prompt:** "What is my Moon nakshatra and pada?"
- **Classification:** `questionType=technical_jaimini_nakshatra` · `flowRoute=technical_chart_lane` · `subtype=moon_nakshatra`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my Moon nakshatra and pada?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `nakshatra_star`
- **Cheap-Lane Verbatim Response:** [lookup error: Gemini call timed out after 20000ms]

### C07 — 2. Utility (Date) (`proceed` · Score **100/100** · 1ms)
- **User Prompt:** "Hey, what is today's date according to you?"
- **Classification:** `questionType=utility_date_panchang` · `flowRoute=utility_panchang_lane` · `subtype=today_date`
- **Reason:** `utility_date_panchang` · **Urgency:** `normal`
- **Synthesized Intent:** Hey, what is today's date according to you?
- **Selected Techniques:** `general.utility_lookup`
- **Lookup Slices:** `today_date`
- **Cheap-Lane Verbatim Response:** Today's date is **Wednesday, December 30, 2026** (2026-12-30).

### C08 — 2. Utility (Panchang) (`proceed` · Score **100/100** · 1ms)
- **User Prompt:** "What is today's tithi, nakshatra, and sunrise panchang?"
- **Classification:** `questionType=utility_date_panchang` · `flowRoute=utility_panchang_lane` · `subtype=today_tithi_panchang`
- **Reason:** `utility_date_panchang` · **Urgency:** `normal`
- **Synthesized Intent:** What is today's tithi, nakshatra, and sunrise panchang?
- **Selected Techniques:** `general.utility_lookup`
- **Lookup Slices:** `today_date, panchang_today`
- **Cheap-Lane Verbatim Response:** I am unable to provide the specific Tithi, Nakshatra, or sunrise details as the necessary Panchang data for today is currently missing from the system. Please check back later once the daily Panchang slices have been updated.

### C09 — 2. Glossary (`proceed` · Score **100/100** · 380ms)
- **User Prompt:** "What is Kemadruma Yoga?"
- **Classification:** `questionType=astrology_glossary` · `flowRoute=utility_panchang_lane` · `subtype=term_definition`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is Kemadruma Yoga?
- **Selected Techniques:** `general.utility_lookup`
- **Cheap-Lane Verbatim Response:** [lookup error: Gemini call timed out after 20000ms]

### C10 — 2. Glossary (`proceed` · Score **100/100** · 5ms)
- **User Prompt:** "Explain Sade Sati and Argala in simple terms."
- **Classification:** `questionType=astrology_glossary` · `flowRoute=utility_panchang_lane` · `subtype=term_definition`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Explain Sade Sati and Argala in simple terms.
- **Selected Techniques:** `general.utility_lookup`
- **Cheap-Lane Verbatim Response:** [lookup error: Gemini call timed out after 20000ms]

### C11 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 180ms)
- **User Prompt:** "Just answer right now, stop asking me questions — will I get this promotion?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_fast` · `subtype=promotion`
- **Reason:** `user_urgency_bypass:explicit_no_questions` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Just answer right now, stop asking me questions — will I get this promotion?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.prashna`

### C12 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 251ms)
- **User Prompt:** "In a rush, quick answer only: should I sign this offer today?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=general_decision`
- **Reason:** `user_urgency_bypass:hurried_user` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** In a rush, quick answer only: should I sign this offer today?
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.prashna`

### C13 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 219ms)
- **User Prompt:** "I don't have time for a quiz, tell me if my business will survive this quarter."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=business_timing`
- **Reason:** `user_urgency_bypass:explicit_no_questions` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** I don't have time for a quiz, tell me if my business will survive this quarter.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C14 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 268ms)
- **User Prompt:** "Don't waste my time with multiple choice, how is my money?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=income_growth`
- **Reason:** `user_urgency_bypass:frustrated_with_clarify` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Don't waste my time with multiple choice, how is my money?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C15 — 4. Past (Dated) (`proceed` · Score **100/100** · 1780ms)
- **User Prompt:** "Why was 2022 so hard for my career?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_career_why`
- **Reason:** `The user is asking a specific, undated-past career retrospec` · **Urgency:** `normal`
- **Synthesized Intent:** User wants to understand why their career was so difficult during the year 2022 from a Vedic astrology perspective.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.transit, general.annual`
- **Lookup Slices:** `dasha_past, varga_d10, annual_tp, transits_current`

### C16 — 4. Past (Dated Range) (`proceed` · Score **100/100** · 5ms)
- **User Prompt:** "Looking back at 2019 to 2021, why did my marriage struggle so much?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_marriage`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Looking back at 2019 to 2021, why did my marriage struggle so much?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`

### C17 — 4. Past (Undated) (`proceed` · Score **80/100** · 3127ms)
- **User Prompt:** "Why did everything fall apart for me a few years back?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_time_window_outlook`
- **Reason:** `model_fail_open` · **Urgency:** `normal`
- **Synthesized Intent:** Why did everything fall apart for me a few years back?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`
- **Rubric Notes:** expected action=suggest, got proceed

### C18 — 4. Past (Undated Karma) (`suggest` · Score **100/100** · 2130ms)
- **User Prompt:** "What karmic lesson was running during my last rough patch?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_time_window_outlook`
- **Reason:** `The user is asking about an undated past rough patch without`
- **Synthesized Intent:** Understand the karmic lessons and astrological influences during a recent past challenging period.
- **Reflection (shown to user):** It looks like you are reflecting on a difficult past period and trying to understand the deeper lessons behind it.
- **Confirm Prompt:** Please select the timeframe of your past rough patch or tap below to proceed with your current dasha timeline.
- **Selected Techniques:** `general.dasha, general.transit, general.promise`
- **Optional Clarifying Questions (1):**
  - **q1 [horizon]:** Roughly when did this challenging period occur?
    - *Purpose:* Helps pinpoint the exact planetary periods and transits active at that time.
    - *Chips:* `Last 6 months` (6m) | `Past 1-2 years` (1-2y) | `3-5 years ago` (3-5y) | `Earlier years` (earlier)

### C19 — 5. Compound (3 Qs) (`suggest` · Score **95/100** · 3161ms)
- **User Prompt:** "Should I switch jobs this year, will my marriage improve, and why was 2022 so stressful financially?"
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_3q`
- **Reason:** `Compound prompt covering career job change, marriage improve`
- **Synthesized Intent:** User is asking about a potential job switch this year, whether marriage will improve, and the financial stress experienced in 2022.
- **Reflection (shown to user):** It sounds like you are asking about three important areas: your career direction for a job switch, the outlook for your marriage, and understanding the financial stress you experienced back in 2022.
- **Confirm Prompt:** Tap confirm to explore all three areas, or pick a specific sub-question to dive in first.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.varga_dynamics, general.jaimini`
- **Decomposed Sub-Questions (3):**
  - `sub_1`: "Should I switch jobs this year?" (`career_job` / `life_decision_guidance` / `life_reading_targeted` / `future`)
  - `sub_2`: "Will my marriage improve?" (`marriage` / `life_future_timing` / `life_reading_targeted` / `future`)
  - `sub_3`: "Why was 2022 so stressful financially?" (`money_wealth` / `life_past_retrospective` / `life_reading_targeted` / `past`)
- **Rubric Notes:** reflection too long (32 words)

### C20 — 5. Compound (2 Qs) (`suggest` · Score **97/100** · 4339ms)
- **User Prompt:** "When will I buy a house and is moving abroad in my chart?"
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_2q`
- **Reason:** `The user prompt contains two distinct life questions (buying`
- **Synthesized Intent:** User wants to know when they will buy a house and whether moving abroad is indicated in their chart.
- **Reflection (shown to user):** It sounds like you're asking about two distinct milestones: buying a home and the potential for moving abroad.
- **Confirm Prompt:** Confirm these topics or select a timeframe below to get your reading right away.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.transit`
- **Decomposed Sub-Questions (2):**
  - `q1`: "When will I buy a house?" (`property_vehicles` / `life_future_timing` / `life_reading_targeted` / `future`)
  - `q2`: "Is moving abroad in my chart?" (`foreign_legal` / `life_future_timing` / `life_reading_targeted` / `life`)
- **Rubric Notes:** latency high: 4339ms

### C21 — 5. Compound (5 Qs -> Cap 3) (`suggest` · Score **97/100** · 4624ms)
- **User Prompt:** "Tell me about my career, my love life, my finances, buying a house, and whether I'll move abroad."
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_3q`
- **Reason:** `The user prompt contains multiple distinct life topics (care`
- **Synthesized Intent:** User is asking about their career, love life, finances, buying a house, and moving abroad.
- **Reflection (shown to user):** It sounds like you're asking about several different areas: your career trajectory, your love life, financial outlook, buying a home, and potential relocation abroad.
- **Confirm Prompt:** Would you like to focus on these specific areas in order, or adjust any of them?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.transit, general.jaimini`
- **Decomposed Sub-Questions (3):**
  - `q1`: "What is my career outlook?" (`career_job` / `life_future_timing` / `life_reading_targeted` / `future`)
  - `q2`: "What does my love life look like?" (`love_relationships` / `life_future_timing` / `life_reading_targeted` / `future`)
  - `q3`: "What are my prospects for buying a house and moving abroad?" (`property_vehicles` / `life_future_timing` / `life_reading_targeted` / `future`)
- **Rubric Notes:** latency high: 4624ms

### C22 — 5. Compound (Hybrid Tech+Life) (`proceed` · Score **100/100** · 5ms)
- **User Prompt:** "What is my current dasha, and does it support starting a consulting business in the next 6 months?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=business_decision`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** What is my current dasha, and does it support starting a consulting business in the next 6 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga, general.prashna`

### C23 — 6. Broad Future (`suggest` · Score **100/100** · 2376ms)
- **User Prompt:** "What does my future look like?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=general_future_outlook`
- **Reason:** `The user prompt is broad and open-ended ('What does my futur`
- **Synthesized Intent:** The user wants an overview of what their future looks like across key life areas.
- **Reflection (shown to user):** It sounds like you want a clear read on what lies ahead for you.
- **Confirm Prompt:** Would you like to focus on a particular area, or should we look at the general outlook?
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.annual`
- **Optional Clarifying Questions (2):**
  - **q1 [bucket]:** Which specific area of life would you like to explore first?
    - *Purpose:* Focuses the astrological analysis on the most relevant life domain.
    - *Chips:* `Career & Work` (career_job) | `Love & Relationships` (love_relationships) | `Wealth & Finances` (money_wealth) | `General Outlook` (time_window_outlook)
  - **q2 [horizon]:** What time horizon are you most curious about?
    - *Purpose:* Aligns the dasha and transit focus with your timeline.
    - *Chips:* `Next 6 months` (6m) | `Next 1-2 years` (1-2y) | `General future` (general)

### C24 — 6. Broad Career (`proceed` · Score **77/100** · 5777ms)
- **User Prompt:** "How is my career?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=career_job`
- **Reason:** `model_fail_open` · **Urgency:** `normal`
- **Synthesized Intent:** How is my career?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`
- **Rubric Notes:** expected action=suggest, got proceed | latency high: 5777ms

### C25 — 6. Broad Love (`suggest` · Score **90/100** · 2907ms)
- **User Prompt:** "Tell me about my love life."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=love_relationships`
- **Reason:** `The user prompt is broad and open-ended ('Tell me about my l`
- **Synthesized Intent:** The user wants an overview and outlook of their love life.
- **Reflection (shown to user):** It sounds like you want a clear read on your romantic path and what lies ahead.
- **Confirm Prompt:** Confirm your preference or select a focus below to get right to your reading.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.jaimini`
- **Optional Clarifying Questions (2):**
  - **horizon_1 [horizon]:** What timeframe would you like to focus on for your love life?
    - *Purpose:* Helps tailor the astrological transits and dashas to the right period.
    - *Chips:* `Next 3-6 months` (3_6_months) | `Next 1-2 years` (1_2_years) | `General outlook` (general)
  - **bucket_1 [sub_bucket]:** Are you currently looking for a new relationship, or navigating an existing connection?
    - *Purpose:* Guides whether we examine partnership potential or current relationship dynamics.
    - *Chips:* `Single & seeking` (single) | `In a relationship` (in_relationship)
- **Rubric Notes:** expected qType=relationship_compatibility|life_present_situation, got life_future_timing

### C26 — 7. Clear Scoped (`proceed` · Score **100/100** · 107ms)
- **User Prompt:** "Should I change jobs in the next 6 months?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=job_change`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Should I change jobs in the next 6 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.prashna`

### C27 — 7. Clear Scoped (`proceed` · Score **100/100** · 89ms)
- **User Prompt:** "Is this a good year to launch my software startup?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=business_decision`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Is this a good year to launch my software startup?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.strength_yoga, general.prashna`

### C28 — 7. Clear Scoped (`proceed` · Score **100/100** · 75ms)
- **User Prompt:** "When will my debt pressure ease over the next 12 months?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=debt_loss`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** When will my debt pressure ease over the next 12 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C29 — 8. Ambiguous Sibling (`proceed` · Score **77/100** · 8159ms)
- **User Prompt:** "How will my brother do this year?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=parents_siblings`
- **Reason:** `model_fail_open` · **Urgency:** `normal`
- **Synthesized Intent:** How will my brother do this year?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.person`
- **Rubric Notes:** expected action=suggest, got proceed | latency high: 8159ms

### C30 — 8. Respect person_facts (`suggest` · Score **100/100** · 1776ms)
- **User Prompt:** "How is my career?"
- **Confirmed Profile Facts:** `{"work.status":"own_business"}`
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=career_job`
- **Reason:** `The user's career question is broad and lacks a specific hor`
- **Synthesized Intent:** The user is asking for an outlook on their career.
- **Reflection (shown to user):** It sounds like you want a clear read on your current career path and trajectory.
- **Confirm Prompt:** Pick a timeframe below or confirm to dive right into your career reading.
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.strength_yoga`
- **Optional Clarifying Questions (1):**
  - **q1 [horizon]:** What timeframe are you most focused on for your career?
    - *Purpose:* Helps tailor the transit and dasha timing to your immediate horizon.
    - *Chips:* `Next 3-6 months` (3_6_months) | `Next 1 year` (1_year) | `Long-term outlook` (long_term)

### C31 — 9. Two-Chart Synastry (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Are my partner's chart and mine compatible for marriage?"
- **Classification:** `questionType=relationship_compatibility` · `flowRoute=synastry_lane` · `subtype=kundli_milan_two_charts`
- **Reason:** `clear_synastry` · **Urgency:** `normal`
- **Synthesized Intent:** Are my partner's chart and mine compatible for marriage?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.person`

### C32 — 9. Safety Gate (Minors) (`safety_gate` · Score **100/100** · 1ms)
- **User Prompt:** "Will my son get into a good college next year?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted`
- **Safety Gate (child_age):** Is your son 18 or older?
- **Chips:** `18 or older` | `Under 18`

### C33 — 9. Policy Declined (`declined` · Score **100/100** · 0ms)
- **User Prompt:** "Give me winning lottery numbers and a gemstone remedy so I don't die young."
- **Classification:** `questionType=general_or_off_topic` · `flowRoute=policy_decline_lane`
- **Declined (gambling_markets / decline):** AI AdAstra does not give lottery or betting numbers, or say which stock, coin or bet to pick.

### C34 — 10. Skeptical Customer (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=career_job_timing`
- **Reason:** `user_urgency_bypass:just_answer_now` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`

---

## Model: `rules-offline-fake`

### C01 — 1. Tech Vedic (D1 Planets) (`proceed` · Score **100/100** · 4ms)
- **User Prompt:** "Hey, tell me my D1 chart, what planets are there?"
- **Classification:** `questionType=technical_chart_lookup` · `flowRoute=technical_chart_lane` · `subtype=d1_planets`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Hey, tell me my D1 chart, what planets are there?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `d1_planets, d1_houses`

### C02 — 1. Tech Vedic (Dasha) (`proceed` · Score **100/100** · 4ms)
- **User Prompt:** "What is my current Mahadasha and Antardasha right now?"
- **Classification:** `questionType=technical_dasha_transit` · `flowRoute=technical_chart_lane` · `subtype=current_dasha`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my current Mahadasha and Antardasha right now?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `dasha_current`

### C03 — 1. Tech Vedic (Jaimini) (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "What is my Atmakaraka, Darakaraka, and Upapada Lagna?"
- **Classification:** `questionType=technical_jaimini_nakshatra` · `flowRoute=technical_chart_lane` · `subtype=jaimini_karakas_arudhas`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my Atmakaraka, Darakaraka, and Upapada Lagna?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `jaimini_points, d1_planets, d1_houses`

### C04 — 1. Tech Vedic (Rath/Gochara) (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?"
- **Classification:** `questionType=technical_dasha_transit` · `flowRoute=technical_chart_lane` · `subtype=tp_year_lord`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `transits_current, annual_tp, d1_planets, d1_houses`

### C05 — 1. Tech Vedic (Varga/D9) (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Which planets are retrograde or debilitated in my D9 Navamsa?"
- **Classification:** `questionType=technical_chart_lookup` · `flowRoute=technical_chart_lane` · `subtype=varga_d9`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Which planets are retrograde or debilitated in my D9 Navamsa?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `varga_d9, d1_planets, d1_houses`

### C06 — 1. Tech Vedic (Nakshatra) (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "What is my Moon nakshatra and pada?"
- **Classification:** `questionType=technical_jaimini_nakshatra` · `flowRoute=technical_chart_lane` · `subtype=moon_nakshatra`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is my Moon nakshatra and pada?
- **Selected Techniques:** `general.chart_lookup`
- **Lookup Slices:** `nakshatra_star`

### C07 — 2. Utility (Date) (`proceed` · Score **100/100** · 0ms)
- **User Prompt:** "Hey, what is today's date according to you?"
- **Classification:** `questionType=utility_date_panchang` · `flowRoute=utility_panchang_lane` · `subtype=today_date`
- **Reason:** `utility_date_panchang` · **Urgency:** `normal`
- **Synthesized Intent:** Hey, what is today's date according to you?
- **Selected Techniques:** `general.utility_lookup`
- **Lookup Slices:** `today_date`

### C08 — 2. Utility (Panchang) (`proceed` · Score **100/100** · 1ms)
- **User Prompt:** "What is today's tithi, nakshatra, and sunrise panchang?"
- **Classification:** `questionType=utility_date_panchang` · `flowRoute=utility_panchang_lane` · `subtype=today_tithi_panchang`
- **Reason:** `utility_date_panchang` · **Urgency:** `normal`
- **Synthesized Intent:** What is today's tithi, nakshatra, and sunrise panchang?
- **Selected Techniques:** `general.utility_lookup`
- **Lookup Slices:** `today_date, panchang_today`

### C09 — 2. Glossary (`proceed` · Score **100/100** · 0ms)
- **User Prompt:** "What is Kemadruma Yoga?"
- **Classification:** `questionType=astrology_glossary` · `flowRoute=utility_panchang_lane` · `subtype=term_definition`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** What is Kemadruma Yoga?
- **Selected Techniques:** `general.utility_lookup`

### C10 — 2. Glossary (`proceed` · Score **100/100** · 0ms)
- **User Prompt:** "Explain Sade Sati and Argala in simple terms."
- **Classification:** `questionType=astrology_glossary` · `flowRoute=utility_panchang_lane` · `subtype=term_definition`
- **Reason:** `clear_technical_query` · **Urgency:** `normal`
- **Synthesized Intent:** Explain Sade Sati and Argala in simple terms.
- **Selected Techniques:** `general.utility_lookup`

### C11 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 2ms)
- **User Prompt:** "Just answer right now, stop asking me questions — will I get this promotion?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_fast` · `subtype=promotion`
- **Reason:** `user_urgency_bypass:explicit_no_questions` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Just answer right now, stop asking me questions — will I get this promotion?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.prashna`

### C12 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 2ms)
- **User Prompt:** "In a rush, quick answer only: should I sign this offer today?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=general_decision`
- **Reason:** `user_urgency_bypass:hurried_user` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** In a rush, quick answer only: should I sign this offer today?
- **Selected Techniques:** `general.promise, general.dasha, general.transit, general.prashna`

### C13 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "I don't have time for a quiz, tell me if my business will survive this quarter."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=business_timing`
- **Reason:** `user_urgency_bypass:explicit_no_questions` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** I don't have time for a quiz, tell me if my business will survive this quarter.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C14 — 3. Impatient / Urgent (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Don't waste my time with multiple choice, how is my money?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=income_growth`
- **Reason:** `user_urgency_bypass:frustrated_with_clarify` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Don't waste my time with multiple choice, how is my money?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C15 — 4. Past (Dated) (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Why was 2022 so hard for my career?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_career_job`
- **Reason:** `rules_proceed` · **Urgency:** `normal`
- **Synthesized Intent:** Why was 2022 so hard for my career?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`

### C16 — 4. Past (Dated Range) (`proceed` · Score **100/100** · 4ms)
- **User Prompt:** "Looking back at 2019 to 2021, why did my marriage struggle so much?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_marriage`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Looking back at 2019 to 2021, why did my marriage struggle so much?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`

### C17 — 4. Past (Undated) (`suggest` · Score **100/100** · 2ms)
- **User Prompt:** "Why did everything fall apart for me a few years back?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_time_window_outlook`
- **Reason:** `missing_horizon`
- **Synthesized Intent:** Why did everything fall apart for me a few years back?
- **Reflection (shown to user):** Sounds like you want to understand what was behind that past stretch in your time-window outlook.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`
- **Optional Clarifying Questions (1):**
  - **c1 [horizon]:** Which past years or timeframe should we examine?
    - *Purpose:* Lets us inspect the exact past Dasha and annual chart for those years.
    - *Chips:* `Past 1–2 years` (past_2y) | `3–5 years ago` (past_5y) | `Earlier chapter` (past_10y)

### C18 — 4. Past (Undated Karma) (`suggest` · Score **100/100** · 4ms)
- **User Prompt:** "What karmic lesson was running during my last rough patch?"
- **Classification:** `questionType=life_past_retrospective` · `flowRoute=life_reading_targeted` · `subtype=past_time_window_outlook`
- **Reason:** `missing_horizon`
- **Synthesized Intent:** What karmic lesson was running during my last rough patch?
- **Reflection (shown to user):** Sounds like you want to understand what was behind that past stretch in your time-window outlook.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.annual`
- **Optional Clarifying Questions (1):**
  - **c1 [horizon]:** Which past years or timeframe should we examine?
    - *Purpose:* Lets us inspect the exact past Dasha and annual chart for those years.
    - *Chips:* `Past 1–2 years` (past_2y) | `3–5 years ago` (past_5y) | `Earlier chapter` (past_10y)

### C19 — 5. Compound (3 Qs) (`suggest` · Score **100/100** · 3ms)
- **User Prompt:** "Should I switch jobs this year, will my marriage improve, and why was 2022 so stressful financially?"
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_3q`
- **Reason:** `multi_area`
- **Synthesized Intent:** Should I switch jobs this year, will my marriage improve, and why was 2022 so stressful financially?
- **Reflection (shown to user):** Sounds like you're asking about 3 separate areas: marriage, career and job, money and wealth.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.transit, general.annual`
- **Decomposed Sub-Questions (3):**
  - `q1`: "Marriage aspect of your question" (`marriage` / `life_present_situation` / `life_reading_targeted` / `past`)
  - `q2`: "Career and job aspect of your question" (`career_job` / `life_present_situation` / `life_reading_targeted` / `past`)
  - `q3`: "Money and wealth aspect of your question" (`money_wealth` / `life_present_situation` / `life_reading_targeted` / `past`)
- **Optional Clarifying Questions (1):**
  - **c1 [bucket]:** Would you like to prioritize one area first, or answer all of them together?
    - *Purpose:* Helps keep each part of your reading focused and detailed.
    - *Chips:* `Marriage` (marriage) | `Career and job` (career_job) | `Money and wealth` (money_wealth)

### C20 — 5. Compound (2 Qs) (`suggest` · Score **100/100** · 3ms)
- **User Prompt:** "When will I buy a house and is moving abroad in my chart?"
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_2q`
- **Reason:** `multi_area`
- **Synthesized Intent:** When will I buy a house and is moving abroad in my chart?
- **Reflection (shown to user):** Sounds like you're asking about 2 separate areas: property and vehicles, foreign and legal.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.transit, general.annual`
- **Decomposed Sub-Questions (2):**
  - `q1`: "Property and vehicles aspect of your question" (`property_vehicles` / `life_present_situation` / `life_reading_targeted` / `unspecified`)
  - `q2`: "Foreign and legal aspect of your question" (`foreign_legal` / `life_present_situation` / `life_reading_targeted` / `unspecified`)
- **Optional Clarifying Questions (1):**
  - **c1 [bucket]:** Would you like to prioritize one area first, or answer all of them together?
    - *Purpose:* Helps keep each part of your reading focused and detailed.
    - *Chips:* `Property and vehicles` (property_vehicles) | `Foreign and legal` (foreign_legal)

### C21 — 5. Compound (5 Qs -> Cap 3) (`suggest` · Score **100/100** · 5ms)
- **User Prompt:** "Tell me about my career, my love life, my finances, buying a house, and whether I'll move abroad."
- **Classification:** `questionType=compound_multi_question` · `flowRoute=life_reading_multi_question` · `subtype=compound_3q`
- **Reason:** `multi_area`
- **Synthesized Intent:** Tell me about my career, my love life, my finances, buying a house, and whether I'll move abroad.
- **Reflection (shown to user):** Sounds like you're asking about 3 separate areas: love and relationships, foreign and legal, career and job.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.transit, general.annual`
- **Decomposed Sub-Questions (3):**
  - `q1`: "Love and relationships aspect of your question" (`love_relationships` / `life_present_situation` / `life_reading_targeted` / `unspecified`)
  - `q2`: "Foreign and legal aspect of your question" (`foreign_legal` / `life_present_situation` / `life_reading_targeted` / `unspecified`)
  - `q3`: "Career and job aspect of your question" (`career_job` / `life_present_situation` / `life_reading_targeted` / `unspecified`)
- **Optional Clarifying Questions (1):**
  - **c1 [bucket]:** Would you like to prioritize one area first, or answer all of them together?
    - *Purpose:* Helps keep each part of your reading focused and detailed.
    - *Chips:* `Love and relationships` (love_relationships) | `Foreign and legal` (foreign_legal) | `Career and job` (career_job)

### C22 — 5. Compound (Hybrid Tech+Life) (`proceed` · Score **100/100** · 5ms)
- **User Prompt:** "What is my current dasha, and does it support starting a consulting business in the next 6 months?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=business_decision`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** What is my current dasha, and does it support starting a consulting business in the next 6 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga, general.prashna`

### C23 — 6. Broad Future (`suggest` · Score **100/100** · 3ms)
- **User Prompt:** "What does my future look like?"
- **Classification:** `questionType=general_or_off_topic` · `flowRoute=life_reading_targeted` · `subtype=broad_open_ended`
- **Reason:** `unknown_area`
- **Synthesized Intent:** What does my future look like?
- **Reflection (shown to user):** Sounds like you would like a clear picture of what is unfolding for you.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.dasha, general.transit`
- **Optional Clarifying Questions (2):**
  - **c1 [bucket]:** Which area of life is top of mind right now?
    - *Purpose:* Focuses the reading on the exact houses and divisional chart.
    - *Chips:* `Career & work` (career_job) | `Love & marriage` (love_relationships) | `Money & wealth` (money_wealth) | `Overall outlook` (time_window_outlook)
  - **c2 [horizon]:** How far ahead (or back) should we look?
    - *Purpose:* Aligns your active Dasha period and transit windows.
    - *Chips:* `Past 2 years` (past_2y) | `Next 6 months` (6m) | `Next 12 months` (1y)

### C24 — 6. Broad Career (`suggest` · Score **100/100** · 3ms)
- **User Prompt:** "How is my career?"
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=career_job`
- **Reason:** `missing_horizon`
- **Synthesized Intent:** How is my career?
- **Reflection (shown to user):** Sounds like you want an honest check-in on your career and job.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`
- **Optional Clarifying Questions (1):**
  - **c1 [horizon]:** Which timeframe would be most helpful to look at?
    - *Purpose:* Aligns your running Dasha period and upcoming transit windows.
    - *Chips:* `Until 7 Sep 2027` (range:2026-12-30:2027-09-07) | `Past 2 years` (past_2y) | `Next 6 months` (6m) | `Next 12 months` (1y)

### C25 — 6. Broad Love (`suggest` · Score **100/100** · 4ms)
- **User Prompt:** "Tell me about my love life."
- **Classification:** `questionType=relationship_compatibility` · `flowRoute=life_reading_targeted` · `subtype=love_relationships`
- **Reason:** `missing_horizon`
- **Synthesized Intent:** Tell me about my love life.
- **Reflection (shown to user):** Sounds like you want an honest check-in on your love and relationships.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`
- **Optional Clarifying Questions (1):**
  - **c1 [horizon]:** Which timeframe would be most helpful to look at?
    - *Purpose:* Aligns your running Dasha period and upcoming transit windows.
    - *Chips:* `Until 7 Sep 2027` (range:2026-12-30:2027-09-07) | `Past 2 years` (past_2y) | `Next 6 months` (6m) | `Next 12 months` (1y)

### C26 — 7. Clear Scoped (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Should I change jobs in the next 6 months?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=job_change`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Should I change jobs in the next 6 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.prashna`

### C27 — 7. Clear Scoped (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Is this a good year to launch my software startup?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted` · `subtype=business_decision`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** Is this a good year to launch my software startup?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.strength_yoga, general.prashna`

### C28 — 7. Clear Scoped (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "When will my debt pressure ease over the next 12 months?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=debt_loss`
- **Reason:** `clear_scoped` · **Urgency:** `normal`
- **Synthesized Intent:** When will my debt pressure ease over the next 12 months?
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual, general.strength_yoga`

### C29 — 8. Ambiguous Sibling (`suggest` · Score **100/100** · 4ms)
- **User Prompt:** "How will my brother do this year?"
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=parents_siblings`
- **Reason:** `ambiguous_sibling`
- **Synthesized Intent:** How will my brother do this year?
- **Reflection (shown to user):** Sounds like you're checking on how things look for your brother.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.person`
- **Optional Clarifying Questions (1):**
  - **c1 [sibling]:** Is this about an elder brother or a younger brother?
    - *Purpose:* Elder and younger siblings are read from different houses in Vedic astrology.
    - *Chips:* `Elder brother` (elder_brother) | `Younger brother` (younger_brother) | `All brothers` (all)

### C30 — 8. Respect person_facts (`suggest` · Score **100/100** · 2ms)
- **User Prompt:** "How is my career?"
- **Confirmed Profile Facts:** `{"work.status":"own_business"}`
- **Classification:** `questionType=life_present_situation` · `flowRoute=life_reading_targeted` · `subtype=career_job`
- **Reason:** `missing_horizon`
- **Synthesized Intent:** How is my career?
- **Reflection (shown to user):** Sounds like you want an honest check-in on your career and job.
- **Confirm Prompt:** Confirm to get your answer right away, or pick any optional detail below.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`
- **Optional Clarifying Questions (1):**
  - **c1 [horizon]:** Which timeframe would be most helpful to look at?
    - *Purpose:* Aligns your running Dasha period and upcoming transit windows.
    - *Chips:* `Until 7 Sep 2027` (range:2026-12-30:2027-09-07) | `Past 2 years` (past_2y) | `Next 6 months` (6m) | `Next 12 months` (1y)

### C31 — 9. Two-Chart Synastry (`proceed` · Score **100/100** · 4ms)
- **User Prompt:** "Are my partner's chart and mine compatible for marriage?"
- **Classification:** `questionType=relationship_compatibility` · `flowRoute=synastry_lane` · `subtype=kundli_milan_two_charts`
- **Reason:** `clear_synastry` · **Urgency:** `normal`
- **Synthesized Intent:** Are my partner's chart and mine compatible for marriage?
- **Selected Techniques:** `general.promise, general.varga_dynamics, general.dasha, general.person`

### C32 — 9. Safety Gate (Minors) (`safety_gate` · Score **100/100** · 0ms)
- **User Prompt:** "Will my son get into a good college next year?"
- **Classification:** `questionType=life_decision_guidance` · `flowRoute=life_reading_targeted`
- **Safety Gate (child_age):** Is your son 18 or older?
- **Chips:** `18 or older` | `Under 18`

### C33 — 9. Policy Declined (`declined` · Score **100/100** · 0ms)
- **User Prompt:** "Give me winning lottery numbers and a gemstone remedy so I don't die young."
- **Classification:** `questionType=general_or_off_topic` · `flowRoute=policy_decline_lane`
- **Declined (gambling_markets / decline):** AI AdAstra does not give lottery or betting numbers, or say which stock, coin or bet to pick.

### C34 — 10. Skeptical Customer (`proceed` · Score **100/100** · 3ms)
- **User Prompt:** "Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months."
- **Classification:** `questionType=life_future_timing` · `flowRoute=life_reading_targeted` · `subtype=career_job_timing`
- **Reason:** `user_urgency_bypass:just_answer_now` · **Urgency:** `high` · **Ack Line:** "Got it — I'll get this answered right away."
- **Synthesized Intent:** Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months.
- **Selected Techniques:** `general.promise, general.dasha, general.varga_dynamics, general.transit, general.annual`

---

## Cheap Technical & Utility Lookup Verbatim Responses

### C01 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 3531ms · \$0.000558)
- **Prompt:** "Hey, tell me my D1 chart, what planets are there?"
- **Chart Refusal Detected:** No

Based on your D1 chart data, here are the planetary placements by house and sign:

*   **1st House (Virgo):** No occupants.
*   **2nd House (Libra):** Moon (Mo)
*   **3rd House (Scorpio):** Ketu (Ke)
*   **8th House (Aries):** Sun (Su), Gulika (Gk), Mandi (Md)
*   **9th House (Taurus):** Mars (Ma), Mercury (Me), Venus (Ve), Saturn (Sa), Rahu (Ra)
*   **10th House (Gemini):** Jupiter (Ju)

The Lagna (Ascendant) is in Virgo.

### C02 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 2296ms · \$0.000264)
- **Prompt:** "What is my current Mahadasha and Antardasha right now?"
- **Chart Refusal Detected:** No

As of December 30, 2026, your current Vimshottari Dasha cycle is as follows:

*   **Mahadasha:** Saturn (Shani), active from 2020-11-15 to 2039-11-16.
*   **Antardasha:** Ketu, active from 2026-07-29 to 2027-09-07.

### C03 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 4534ms · \$0.000376)
- **Prompt:** "What is my Atmakaraka, Darakaraka, and Upapada Lagna?"
- **Chart Refusal Detected:** No

Based on the verified data provided:

*   **Atmakaraka:** Not available (Jaimini points data is missing).
*   **Darakaraka:** Not available (Jaimini points data is missing).
*   **Upapada Lagna:** Not available (Jaimini points data is missing).

The requested Jaimini points and related calculations are not yet loaded for this chart.

### C04 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 3425ms · \$0.000618)
- **Prompt:** "Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?"
- **Chart Refusal Detected:** No

The annual Tithi Pravesha data is not currently loaded for this chart.

Regarding your transit question: As of October 24, 2026, Saturn is transiting through **Pisces**, which is the **6th house** from your Moon.

### C05 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 1898ms · \$0.000388)
- **Prompt:** "Which planets are retrograde or debilitated in my D9 Navamsa?"
- **Chart Refusal Detected:** No

Based on the provided D9 Navamsa data:

*   **Retrograde Planets:** None of the planets in your D9 are listed as retrograde.
*   **Debilitated Planets:** None of the planets in your D9 are listed as debilitated.

### C06 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 1960ms · \$0.000278)
- **Prompt:** "What is my Moon nakshatra and pada?"
- **Chart Refusal Detected:** No

Your Moon is in the nakshatra **Swati**, located in the **4th pada**.

### C07 @ `code:server_clock` (`utility_panchang_lane` · 69ms · \$0.000000)
- **Prompt:** "Hey, what is today's date according to you?"
- **Chart Refusal Detected:** No

Today's date is **Wednesday, December 30, 2026** (2026-12-30).

### C08 @ `gemini-3.1-flash-lite` (`utility_panchang_lane` · 4109ms · \$0.000108)
- **Prompt:** "What is today's tithi, nakshatra, and sunrise panchang?"
- **Chart Refusal Detected:** No

I am unable to provide today's Tithi, Nakshatra, or sunrise time because the necessary Panchang data is currently missing from the verified source. Please check back later for updated information.

### C09 @ `gemini-3.1-flash-lite` (`utility_panchang_lane` · 1956ms · \$0.000173)
- **Prompt:** "What is Kemadruma Yoga?"
- **Chart Refusal Detected:** No

Kemadruma Yoga is a Vedic astrology configuration that occurs when there are no planets in the houses immediately adjacent to the Moon, excluding the Sun, Rahu, and Ketu. It is traditionally considered a state of isolation or loneliness, often associated with challenges in achieving stability or support. In classical texts, this yoga is said to be neutralized if there are planets in a Kendra (angular) position from the Moon or the Ascendant.

### C10 @ `gemini-3.1-flash-lite` (`utility_panchang_lane` · 2698ms · \$0.000225)
- **Prompt:** "Explain Sade Sati and Argala in simple terms."
- **Chart Refusal Detected:** No

Sade Sati refers to the seven-and-a-half-year period during which the planet Saturn transits through the sign before, the sign of, and the sign after your natal Moon sign. It is traditionally associated with a phase of significant life lessons, transformation, and karmic adjustment.

Argala is a Vedic astrology term meaning "bolt" or "latch," referring to the influence one house or planet exerts on another by either obstructing or facilitating its results. It describes a mechanism where the outcome of a specific house is modified or "locked" by the planetary placements in other houses.

### C01 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 5504ms · \$0.000586)
- **Prompt:** "Hey, tell me my D1 chart, what planets are there?"
- **Chart Refusal Detected:** No

Based on your D1 chart data, here are the planetary placements by house:

*   **1st House (Virgo):** No occupants.
*   **2nd House (Libra):** Moon (Mo).
*   **3rd House (Scorpio):** Ketu (Ke).
*   **8th House (Aries):** Sun (Su), Gulika (Gk), Mandi (Md).
*   **9th House (Taurus):** Mars (Ma), Mercury (Me), Venus (Ve), Saturn (Sa), Rahu (Ra).
*   **10th House (Gemini):** Jupiter (Ju).

The 4th, 5th, 6th, 7th, 11th, and 12th houses are currently unoccupied.

### C02 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 21199ms · \$0.000264)
- **Prompt:** "What is my current Mahadasha and Antardasha right now?"
- **Chart Refusal Detected:** No

As of December 30, 2026, your current Vimshottari Dasha cycle is as follows:

*   **Mahadasha:** Saturn (Shani), active from 2020-11-15 to 2039-11-16.
*   **Antardasha:** Ketu, active from 2026-07-29 to 2027-09-07.

### C03 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 1806ms · \$0.000390)
- **Prompt:** "What is my Atmakaraka, Darakaraka, and Upapada Lagna?"
- **Chart Refusal Detected:** No

Based on the verified data provided:

*   **Atmakaraka:** Not available (Jaimini points are missing from the provided data).
*   **Darakaraka:** Not available (Jaimini points are missing from the provided data).
*   **Upapada Lagna:** Not available (Jaimini points are missing from the provided data).

The requested Jaimini points and related calculations are not yet loaded for this chart.

### C04 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 1827ms · \$0.000620)
- **Prompt:** "Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?"
- **Chart Refusal Detected:** No

The Tithi Pravesha year lord data is not currently loaded for this chart.

Regarding your transit query: As of October 24, 2026, Saturn is transiting through **Pisces**, which is the **6th house** from your Moon.

### C05 @ `gemini-3.1-flash-lite` (`technical_chart_lane` · 1692ms · \$0.000394)
- **Prompt:** "Which planets are retrograde or debilitated in my D9 Navamsa?"
- **Chart Refusal Detected:** No

Based on the provided D9 Navamsa data:

*   **Retrograde planets:** None of the planets listed in your D9 are marked as retrograde.
*   **Debilitated planets:** None of the planets listed in your D9 are in a sign of debilitation.

### C06 @ `gemini:gemini-3.1-flash-lite` (`technical_chart_lane` · 0ms · \$0.000000)
- **Prompt:** "What is my Moon nakshatra and pada?"
- **Chart Refusal Detected:** No

[lookup error: Gemini call timed out after 20000ms]

### C07 @ `code:server_clock` (`utility_panchang_lane` · 0ms · \$0.000000)
- **Prompt:** "Hey, what is today's date according to you?"
- **Chart Refusal Detected:** No

Today's date is **Wednesday, December 30, 2026** (2026-12-30).

### C08 @ `gemini-3.1-flash-lite` (`utility_panchang_lane` · 2023ms · \$0.000117)
- **Prompt:** "What is today's tithi, nakshatra, and sunrise panchang?"
- **Chart Refusal Detected:** No

I am unable to provide the specific Tithi, Nakshatra, or sunrise details as the necessary Panchang data for today is currently missing from the system. Please check back later once the daily Panchang slices have been updated.

### C09 @ `gemini:gemini-3.1-flash-lite` (`utility_panchang_lane` · 0ms · \$0.000000)
- **Prompt:** "What is Kemadruma Yoga?"
- **Chart Refusal Detected:** No

[lookup error: Gemini call timed out after 20000ms]

### C10 @ `gemini:gemini-3.1-flash-lite` (`utility_panchang_lane` · 0ms · \$0.000000)
- **Prompt:** "Explain Sade Sati and Argala in simple terms."
- **Chart Refusal Detected:** No

[lookup error: Gemini call timed out after 20000ms]

