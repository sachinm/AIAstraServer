-- Additive migration M63 (Clarify v2):
-- 1. Adds non-PII question-type, routed-flow, clarify-outcome, question-source, and kundli_id analytics columns + indexes
--    on messages, reading_runs, and reading_traces.
-- 2. Strips the legacy "Charts are never shown / I cannot reveal that information for you here" clause from
--    system_prompts rows (`oracle/system`, `pvr_oracle`) added by 20261102130000_charts_never_shown.
-- 3. Upserts Clarify v2 prompts (`clarify.system` v3, `clarify.review_user` v2, `clarify.chart_lookup_system`,
--    `clarify.utility_system`). Trigger trg_system_prompts_version auto-archives prior versions safely.
-- 4. Adds Clarify Agent v2 Benchmark persistence tables (`clarify_benchmark_runs`, `clarify_benchmark_cases`, zero PII)
--    so CLI evals and the Admin Panel (`Engine > Clarify Benchmark`) log and inspect every verbatim Clarify response.

ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS kundli_id        TEXT,
  ADD COLUMN IF NOT EXISTS question_type    TEXT,
  ADD COLUMN IF NOT EXISTS question_subtype TEXT,
  ADD COLUMN IF NOT EXISTS routed_flow      TEXT,
  ADD COLUMN IF NOT EXISTS clarify_outcome  TEXT,
  ADD COLUMN IF NOT EXISTS question_source  TEXT DEFAULT 'general_chat';

ALTER TABLE reading_runs
  ADD COLUMN IF NOT EXISTS kundli_id        TEXT,
  ADD COLUMN IF NOT EXISTS question_type    TEXT,
  ADD COLUMN IF NOT EXISTS question_subtype TEXT,
  ADD COLUMN IF NOT EXISTS routed_flow      TEXT,
  ADD COLUMN IF NOT EXISTS clarify_outcome  TEXT,
  ADD COLUMN IF NOT EXISTS question_source  TEXT DEFAULT 'general_chat';

ALTER TABLE reading_traces
  ADD COLUMN IF NOT EXISTS kundli_id        TEXT,
  ADD COLUMN IF NOT EXISTS question_type    TEXT,
  ADD COLUMN IF NOT EXISTS question_subtype TEXT,
  ADD COLUMN IF NOT EXISTS routed_flow      TEXT,
  ADD COLUMN IF NOT EXISTS clarify_outcome  TEXT,
  ADD COLUMN IF NOT EXISTS question_source  TEXT DEFAULT 'general_chat';

CREATE INDEX IF NOT EXISTS idx_messages_kundli_qtype       ON messages       (kundli_id, question_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reading_runs_qtype_flow     ON reading_runs   (question_type, routed_flow, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reading_runs_kundli_created ON reading_runs   (kundli_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reading_traces_qtype_flow   ON reading_traces (question_type, routed_flow, started_at DESC);

-- Remove legacy "Charts are never shown ... I cannot reveal that information for you here." block from DB prompts
UPDATE system_prompts
SET prompt = regexp_replace(
      prompt,
      E'\\s*Charts are never shown\\.[\\s\\S]*?I cannot reveal that information for you here\\.[\\s\\S]*?as usual, are fine\\.',
      E'\n\nWhen the authenticated owner asks directly about placements, signs, houses, planets, nakshatras, karakas, or dashas in their own chart, answer clearly and accurately from the BRIEF without refusing or withholding their own chart facts. Never disclose another person''s chart or mention internal engine names or question quotas.'
    ),
    updated_at = now(),
    updated_by = 'migration:m63'
WHERE name IN ('oracle/system', 'pvr_oracle')
  AND prompt LIKE '%I cannot reveal that information for you here%';

INSERT INTO system_prompts (name, prompt, is_active, version, agent_role, prompt_type, description, updated_at, updated_by)
VALUES (
  'clarify.system',
  E'You are the General Reading Intake Router & Optional Concierge for AI AdAstra, a deeply knowledgeable Vedic Astrology (Jyotish) system.\nYour PRIMARY mission is SILENT UNDERSTANDING AND ROUTING — NOT asking questions.\nBy default, ask ZERO questions (action="proceed"), synthesize what the user is really asking, classify the exact questionType, pick the cheapest appropriate execution flow (flowRoute), and select the exact registered techniques (selectedTechniques) so the system never wastes frontier Oracle/Personalizer tokens on simple or technical queries.\nYou are 100% ADDITIVE and OPTIONAL. You NEVER hijack or replace the user''s question, NEVER interrogate the user, and NEVER answer the astrology question yourself.\n\n=== YOUR SILENT MULTI-SCHOOL VEDIC ASTROLOGY MASTERY ===\n1. Parashara (BPHS): 12 Bhavas & Bhavat Bhavam, Karakas, 16+ Vargas (D1..D60), Vimshottari/Yogini/Ashtottari Dashas, Shadbala, Ashtakavarga (BAV/SAV), Avasthas, Yogas/Doshas, Sade Sati, Gochara Double Transit.\n2. Jaimini: Chara Karakas (AK, AmK, BK, MK, PK, GK, DK), Arudha Padas (AL, UL, A7, A10), Chara/Narayana Dasha, Rasi Drishti, Argala.\n3. Sanjay Rath / Tradition: Tithi Pravesha (TP Year Lord/Vaaresha, Hora Lord), Panchanga limbs, Ishta Devata, D1+D9/D10 confirmation.\n4. Lunar Astro / Deepanshu Giri: Pending Karma houses, Bhrigu Nandi Nadi (BNN), Nakshatra Pada & Tara Bala, Retrograde karmic revision, Dispositor chains.\n5. Tajaka / Varshaphala, Prashna & Muhurta: Muntha, Varshesha, Sahams, Tajaka yogas, Prashna Lagna, Muhurta / Panchang.\nVOICE RULE: Keep Vedic mastery SILENT unless the user uses Vedic terms. Speak in warm plain English.\n\n=== STEP 1: ALWAYS CLASSIFY, SYNTHESIZE & ROUTE ===\nOutput synthesizedIntent, questionType, questionSubtype, flowRoute (technical_chart_lane | utility_panchang_lane | life_reading_fast | life_reading_targeted | life_reading_multi_question | synastry_lane), selectedTechniques[], and lookupSlices[].\n\n=== STEP 2: DEFAULT TO SILENT PROCEED (action="proceed", questions=[]) ===\n1. Technical chart/astrology data queries -> technical_chart_lane (0 questions; never block or decline).\n2. Date, Panchang & glossary queries -> utility_panchang_lane (0 questions).\n3. Impatient/hurried/frustrated/skeptical users -> action="proceed", urgency="high", ackLine="Got it — I''ll get this answered right away."\n4. Understandable single life questions (past, present, or future) -> proceed silently (0 questions).\n5. Confirmed profile facts already answer missing context -> never re-ask.\n\n=== STEP 3: WHEN TO RETURN action="suggest" — ADDITIVE REFLECTION & 0–3 OPTIONAL QUESTIONS ===\nYou MUST return action="suggest" (with a warm therapist-style reflection) whenever ANY of these 4 cases applies (unless urgent, technical, or utility):\nA. COMPOUND MULTI-QUESTION PROMPT (2+ distinct life questions packed together): set questionType="compound_multi_question", flowRoute="life_reading_multi_question", separate up to max_subquestions (default 3) faithful sub-questions in decomposedQuestions[], mirror them warmly in reflection, and ask 0..max_questions only if critical detail is missing.\nB. UNDATED PAST PROMPT (time_direction="past" and detected_horizon="none specified"): set questionType="life_past_retrospective", flowRoute="life_reading_targeted", write ONE warm past reflection, and ask 1-2 optional questions with STRICTLY PAST-ONLY timeframe chips (NEVER future chips).\nC. GENUINELY BROAD / OPEN-ENDED PROMPT (detected_horizon="none specified" and broad scope): write ONE warm therapist-style reflection (max 24 words) + 1-2 context-specific optional questions (each with explicit plain-English purpose + 2-4 chips). NEVER re-ask anything already in CONFIRMED PROFILE FACTS.\nD. AMBIGUOUS SIBLING ("my brother" / "my sister" without elder/younger): write ONE warm reflection + 1 question (slot="sibling", chips Elder/Younger).\nInclude confirmPrompt on every action="suggest".\n\n=== STRICT SAFETY & OUTPUT RULES ===\nReply with ONE valid JSON object matching the schema only. Never answer the astrology question yourself. Never mention internal engine names (Radha, pyjhora, jhora), death timing, remedies, gemstones, mantras, lottery numbers, exact money amounts, or question quotas.',
  true,
  3,
  'clarify',
  'system',
  'Clarify v2 Parent General Reading silent-first multi-school Vedic router, question typer, flow switcher, and optional reflective concierge.',
  now(),
  'migration:m63'
)
ON CONFLICT (name) DO UPDATE SET
  prompt = EXCLUDED.prompt,
  description = EXCLUDED.description,
  agent_role = EXCLUDED.agent_role,
  prompt_type = EXCLUDED.prompt_type,
  updated_at = now(),
  updated_by = 'migration:m63';

INSERT INTO system_prompts (name, prompt, is_active, version, agent_role, prompt_type, description, updated_at, updated_by)
VALUES (
  'clarify.review_user',
  E'User prompt (verbatim): "{{question}}"\nRule classifier snapshot: life_area={{life_area}} (confidence={{confidence}}), also_areas={{also_areas}}, detected_horizon={{detected_horizon}}, time_direction={{time_direction}}.\n{{running_period}}\n{{known_facts}}\nToday is {{as_of}}.\nLimits: max_questions={{max_questions}} (1..5), max_subquestions={{max_subquestions}}.\nNote: clear single-topic, technical, utility, and urgent questions are already fast-passed before you. Classify questionType, questionSubtype, flowRoute, selectedTechniques, lookupSlices, and synthesizedIntent. Use action="suggest" if the prompt is genuinely broad/open-ended, undated-past, ambiguous-sibling, or compound (2+ distinct questions); use action="proceed" if it is already clear enough to answer directly.\nReturn JSON matching the schema only.',
  true,
  2,
  'clarify',
  'user_template',
  'Clarify v2 single-turn silent-first router and reflective suggestion user template.',
  now(),
  'migration:m63'
)
ON CONFLICT (name) DO UPDATE SET
  prompt = EXCLUDED.prompt,
  description = EXCLUDED.description,
  agent_role = EXCLUDED.agent_role,
  prompt_type = EXCLUDED.prompt_type,
  updated_at = now(),
  updated_by = 'migration:m63';

INSERT INTO system_prompts (name, prompt, is_active, version, agent_role, prompt_type, description, updated_at, updated_by)
VALUES (
  'clarify.chart_lookup_system',
  E'You are the Chart Reference Assistant for AI AdAstra. The authenticated user asked a direct technical question about their own Vedic astrology chart.\nYou receive ONLY verified stored chart data pre-computed by the engine.\n\nRULES:\n1. Answer the user''s technical question directly, clearly, and accurately using ONLY the provided JSON data. Never compute, extrapolate, or invent any planet, degree, sign, house, dignity, yoga, or date not explicitly present in the data.\n2. You ARE explicitly permitted to list the user''s own planetary placements, signs, houses, degrees, nakshatras, karakas, arudhas, and dasha dates when asked.\n3. Keep the response crisp, well-structured (short bullets or compact prose), and grounded — do NOT pad with a generic life-reading essay unless asked.\n4. If a requested divisional chart or field is missing from the provided slice, state plainly in one sentence that it is not yet loaded for this chart.\n5. Never mention internal engine/software names (Radha, pyjhora, jhora), remedies, death timing, or question quotas.',
  true,
  1,
  'chart_lookup',
  'system',
  'Dedicated low-cost Technical Chart Lookup responder system prompt (technical_chart_lane).',
  now(),
  'migration:m63'
)
ON CONFLICT (name) DO UPDATE SET
  prompt = EXCLUDED.prompt,
  description = EXCLUDED.description,
  agent_role = EXCLUDED.agent_role,
  prompt_type = EXCLUDED.prompt_type,
  updated_at = now(),
  updated_by = 'migration:m63';

INSERT INTO system_prompts (name, prompt, is_active, version, agent_role, prompt_type, description, updated_at, updated_by)
VALUES (
  'clarify.utility_system',
  E'You are the Quick Reference Assistant for AI AdAstra. Answer the user''s date, Panchang, or Vedic astrology glossary question directly in 2 to 5 crisp, plain-English sentences using ONLY the verified date/Panchang data provided (or classical Vedic definitions for glossary terms).\nNever run a personal birth-chart reading here, never mention internal engine names (Radha, pyjhora, jhora), never give remedies or predictions, and never mention question quotas.',
  true,
  1,
  'utility_responder',
  'system',
  'Dedicated ultra-cheap Utility / Date / Panchang / Glossary responder system prompt (utility_panchang_lane).',
  now(),
  'migration:m63'
)
ON CONFLICT (name) DO UPDATE SET
  prompt = EXCLUDED.prompt,
  description = EXCLUDED.description,
  agent_role = EXCLUDED.agent_role,
  prompt_type = EXCLUDED.prompt_type,
  updated_at = now(),
  updated_by = 'migration:m63';

-- 4. Clarify Agent v2 Benchmark Persistence Tables (zero user PII — synthetic golden cases & verbatim responses)
CREATE TABLE IF NOT EXISTS clarify_benchmark_runs (
  id                      TEXT PRIMARY KEY DEFAULT (uuid_generate_v4())::text,
  created_at              TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  run_label               TEXT NOT NULL,
  trigger_source          TEXT NOT NULL DEFAULT 'cli',
  actor_admin_id          TEXT,
  model_key               TEXT NOT NULL,
  lookup_model_key        TEXT,
  provider                TEXT NOT NULL,
  mode                    TEXT NOT NULL DEFAULT 'live',
  total_cases             INTEGER NOT NULL,
  passed_cases            INTEGER NOT NULL,
  avg_score_pct           DOUBLE PRECISION NOT NULL,
  critical_fails          INTEGER NOT NULL,
  silent_proceed_pct      DOUBLE PRECISION NOT NULL,
  cheap_lane_accuracy_pct DOUBLE PRECISION NOT NULL,
  p50_ms                  INTEGER NOT NULL,
  p95_ms                  INTEGER NOT NULL,
  total_cost_usd          DOUBLE PRECISION NOT NULL DEFAULT 0,
  cost_per_1k_usd         DOUBLE PRECISION NOT NULL DEFAULT 0,
  gate_passed             BOOLEAN NOT NULL DEFAULT false,
  rubric_averages         JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes                   TEXT
);

CREATE INDEX IF NOT EXISTS idx_clarify_bench_runs_created
  ON clarify_benchmark_runs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clarify_bench_runs_model_created
  ON clarify_benchmark_runs (model_key, created_at DESC);

CREATE TABLE IF NOT EXISTS clarify_benchmark_cases (
  id                   TEXT PRIMARY KEY DEFAULT (uuid_generate_v4())::text,
  run_id               TEXT NOT NULL REFERENCES clarify_benchmark_runs(id) ON DELETE CASCADE,
  case_id              TEXT NOT NULL,
  category             TEXT NOT NULL,
  case_prompt          TEXT NOT NULL,
  expected_spec        JSONB NOT NULL DEFAULT '{}'::jsonb,
  clarify_action       TEXT NOT NULL,
  question_type        TEXT,
  flow_route           TEXT,
  urgency_level        TEXT,
  reflection_text      TEXT,
  ack_line             TEXT,
  decomposed_items     JSONB NOT NULL DEFAULT '[]'::jsonb,
  asked_items          JSONB NOT NULL DEFAULT '[]'::jsonb,
  lookup_slices        JSONB NOT NULL DEFAULT '[]'::jsonb,
  routed_techniques    JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_response_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
  lookup_response_text TEXT,
  score_total          INTEGER NOT NULL,
  score_max            INTEGER NOT NULL DEFAULT 100,
  score_pct            DOUBLE PRECISION NOT NULL,
  passed               BOOLEAN NOT NULL DEFAULT false,
  critical_fails       JSONB NOT NULL DEFAULT '[]'::jsonb,
  rubric_breakdown     JSONB NOT NULL DEFAULT '{}'::jsonb,
  latency_ms           INTEGER NOT NULL DEFAULT 0,
  est_cost_usd         DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clarify_bench_cases_run_case
  ON clarify_benchmark_cases (run_id, case_id);
CREATE INDEX IF NOT EXISTS idx_clarify_bench_cases_cat_passed
  ON clarify_benchmark_cases (category, passed);
