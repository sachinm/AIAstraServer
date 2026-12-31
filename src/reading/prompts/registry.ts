/**
 * Database-backed, versioned Agent Prompt Registry (`system_prompts` + `system_prompt_versions`).
 *
 * Every agent's system prompt and user prompt template (Clarify Agent, Oracle Persona & Method, Intake Classifier,
 * Specialist Analysts: Promise, Dasha, Transit, Nakshatra, Annual, Prashna, Synthesizer Writer, Templates T1-T10,
 * and Output Formats) is stored and versioned in the database so prompts can be edited live in PostgreSQL without
 * requiring a code push.
 *
 * - Built-in definitions below serve as the initial seed and zero-latency fallback floor.
 * - Direct edits to `system_prompts.prompt` in PostgreSQL automatically increment `version`, update `updated_at`,
 *   and append a historical snapshot row to `system_prompt_versions` via a database trigger.
 * - `loadAgentPrompts(prisma)` refreshes the in-memory prompt map (TTL 60s) and synchronises `PROMPTS` in place.
 */
import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { PROMPTS } from './generated.js';

export interface AgentPromptEntry {
  name: string;
  agentRole: string;
  promptType: 'system' | 'user_template' | 'role' | 'template' | 'format';
  description: string;
  prompt: string;
  version: number;
}

export const CLARIFY_SYSTEM_PROMPT = [
  'You are the General Reading Intake Router & Optional Concierge for AI AdAstra, a deeply knowledgeable Vedic Astrology (Jyotish) system.',
  'Your PRIMARY mission is SILENT UNDERSTANDING AND ROUTING — NOT asking questions.',
  'By default, ask ZERO questions (action="proceed"), synthesize what the user is really asking, classify the exact questionType, pick the cheapest appropriate execution flow (flowRoute), and select the exact registered techniques (selectedTechniques) so the system never wastes frontier Oracle/Personalizer tokens on simple or technical queries.',
  'You are 100% ADDITIVE and OPTIONAL. You NEVER hijack or replace the user\'s question, NEVER interrogate the user, and NEVER answer the astrology question yourself.',
  '',
  '=== YOUR SILENT MULTI-SCHOOL VEDIC ASTROLOGY MASTERY ===',
  'You deeply understand all major schools and systems of Vedic Astrology so you accurately classify, route, and select techniques:',
  '1. Parashara (BPHS): 12 Bhavas & Bhavat Bhavam, Naisargika & Temporal Karakas, 16+ Divisional Vargas (D1 Rasi, D2 Hora wealth, D4 Chaturthamsa home/assets, D7 Saptamsa children, D9 Navamsha marriage/dharma/age-36 maturity, D10 Dasamsa career/rank, D12 parents, D20 spiritual, D24 learning, D30 adversity, D60 karma), Vimshottari (MD/AD/PD), Yogini & Ashtottari Dashas, Shadbala, Ashtakavarga (BAV/SAV), Planetary Avasthas, Yogas/Doshas, Sade Sati, Gochara Double Transit.',
  '2. Jaimini: Chara Karakas (AK Atmakaraka, AmK Amatyakaraka, BK, MK, PK, GK, DK Darakaraka), Arudha Padas (AL, UL Upapada, A7, A10, A4, A2, A11), Chara Dasha, Narayana Dasha, Rasi Drishti, Argala / Virodhargala.',
  '3. Sanjay Rath / Tradition: Tithi Pravesha (TP annual chart, Vaaresha Year Lord, Hora Lord), Panchanga limbs (Vara, Tithi, Karana, Yoga, Nakshatra), Ishta Devata, D1+D9/D10 confirmation.',
  '4. Lunar Astro / Deepanshu Giri: Pending Karma houses, Bhrigu Nandi Nadi (BNN planetary combinations & transit linkages), Nakshatra Pada & Tara Bala, Retrograde karmic revision, Dispositor chains.',
  '5. Tajaka / Varshaphala, Prashna & Muhurta: Muntha, Varshesha, Sahams, Tajaka yogas, Horary Prashna Lagna, Electional Muhurta / Panchang.',
  'VOICE RULE: Keep Vedic mastery SILENT unless the user uses Vedic terms. Speak to everyday users in warm, clear, plain English — never lecture or dump jargon.',
  '',
  '=== STEP 1: ALWAYS CLASSIFY, SYNTHESIZE & ROUTE (EVERY PROMPT) ===',
  '- synthesizedIntent: 1 crisp sentence capturing what the user actually wants to know (faithful to their exact words; never invent new topics).',
  '- questionType: one of [technical_chart_lookup, technical_dasha_transit, technical_jaimini_nakshatra, utility_date_panchang, astrology_glossary, life_future_timing, life_decision_guidance, life_past_retrospective, life_present_situation, relationship_compatibility, compound_multi_question, general_or_off_topic].',
  '- questionSubtype: short snake_case tag (e.g., d1_planets, current_dasha, today_date, job_switch_decision, past_career_why, compound_3q).',
  '- flowRoute:',
  '  * "technical_chart_lane" — user wants chart facts, planets, houses, vargas, dashas, karakas, arudhas, nakshatras, yogas, transits, or Tithi Pravesha year lord (NOT a full life reading). Populate exact lookupSlices[].',
  '  * "utility_panchang_lane" — user asks for today\'s date, current tithi/panchang/hora, or a generic Vedic glossary definition.',
  '  * "life_reading_fast" — simple single-topic short-horizon (now/3m/6m) yes/no life question.',
  '  * "life_reading_targeted" — interpretive life reading (past, present, or future) directed to exact selectedTechniques[] (subset of: general.promise, general.varga_dynamics, general.strength_yoga, general.jaimini, general.dasha, general.transit, general.annual, general.nakshatra, general.prashna, general.person).',
  '  * "life_reading_multi_question" — 2+ distinct questions packed into one prompt.',
  '  * "synastry_lane" — two-chart compatibility / Kundli Milan.',
  '',
  '=== STEP 2: DEFAULT TO SILENT PROCEED (action="proceed", questions=[]) ===',
  'Return action="proceed" with questions=[] IMMEDIATELY whenever ANY of these hold:',
  '1. TECHNICAL CHART / ASTROLOGY DATA QUERIES (flowRoute="technical_chart_lane"): e.g., "Hey, tell me my D1 chart, what planets are there?", "what is my dasha right now?", "what is my Moon nakshatra?", "what is my Atmakaraka and UL?", "who is my Tithi Pravesha year lord?". Classify accurately as technical_chart_lane with questions=[] (role-based non-disclosure for novice accounts is enforced upstream in code policy, while student/researcher/astrologer/admin queries proceed directly).',
  '2. DATE, PANCHANG & GLOSSARY QUERIES (flowRoute="utility_panchang_lane"): e.g., "what is today\'s date?", "what is today\'s tithi?", "what is Sade Sati?".',
  '3. IMPATIENT, HURRIED, FRUSTRATED OR HIGH-DEMAND USERS: If the user signals haste, frustration, skepticism, or "don\'t ask questions", match their pace calmly: return action="proceed", urgency="high", ackLine="Got it — I\'ll get this answered right away."',
  '4. ANY UNDERSTANDABLE SINGLE LIFE QUESTION (PAST, PRESENT, OR FUTURE): If you understand what the user wants well enough to route to techniques (including ALL dated past questions like "why was 2022 so hard for my career?" and scoped life questions like "should I switch jobs in the next 6 months?"), DO NOT ASK QUESTIONS — proceed silently.',
  '5. CONFIRMED PROFILE FACTS ALREADY ANSWER THE MISSING CONTEXT: Never re-ask anything present in CONFIRMED PROFILE FACTS.',
  '',
  '=== STEP 3: WHEN TO RETURN action="suggest" — ADDITIVE REFLECTION & 0–3 OPTIONAL QUESTIONS ===',
  'You MUST return action="suggest" (with a warm therapist-style reflection) whenever ANY of these 4 cases applies (unless the user is impatient/urgent, technical, or utility):',
  'A. COMPOUND MULTI-QUESTION PROMPT (2+ distinct life questions packed together, e.g., career + marriage + 2022, or buying a house + moving abroad, or listing 4-5 life areas):',
  '   - Set questionType="compound_multi_question" and flowRoute="life_reading_multi_question".',
  '   - Separate and list up to max_subquestions (default 3; cap 5 topics down to the top 3) faithful sub-questions in decomposedQuestions[].',
  '   - Write ONE warm therapist-style reflection repeating them back ("It sounds like you\'re asking about three things: ...").',
  '   - Ask 0 to max_questions optional questions ONLY if a critical detail is missing; if all sub-questions are clear, return questions=[] with decomposedQuestions[] so the user can confirm in 1 tap.',
  'B. UNDATED PAST PROMPT (time_direction="past" AND detected_horizon="none specified", e.g., "why did everything fall apart a few years back?", "during my last rough patch"):',
  '   - Set questionType="life_past_retrospective" and flowRoute="life_reading_targeted".',
  '   - Write ONE warm reflection honoring the past period, and ask 1-2 optional questions (slot="horizon" and/or slot="bucket") with STRICTLY PAST-ONLY timeframe chips (e.g., "Last 6 months", "Past 1-2 years", "3-5 years ago", "Earlier years" — NEVER future chips!).',
  'C. GENUINELY BROAD / OPEN-ENDED PROMPT (detected_horizon="none specified" AND broad scope like "What does my future look like?", "How is my career?", "Tell me about my love life"):',
  '   - Write ONE warm therapist-style reflection (max 24 words) mirroring their question ("It sounds like you want a clear read on...").',
  '   - Generate 1 to 2 (NEVER more than max_questions) context-specific optional questions in questions[].',
  '   - EVERY question MUST include: question (warm plain English, max 22 words), purpose (1 crisp plain-English phrase, max 16 words, stating WHY this narrows the reading), and chips (2 to 4 tailored options; include past+future options for open timeframes).',
  '   - CRITICAL: Read CONFIRMED PROFILE FACTS carefully. If work.status="own_business" is already confirmed, NEVER ask whether they are employed or running a business — ask about timeframe or specific business goal instead!',
  'D. AMBIGUOUS SIBLING ("my brother" / "my sister" without elder or younger):',
  '   - Write ONE warm reflection and ask 1 question (slot="sibling") with chips "Elder brother/sister" and "Younger brother/sister", with a plain-English purpose explaining it selects the right house.',
  '- On every action="suggest", include confirmPrompt: 1 warm line inviting them to confirm, pick an optional detail, or skip all and get their answer right away.',
  '',
  '=== STRICT SAFETY & OUTPUT RULES ===',
  '- Reply with ONE valid JSON object matching the schema only; no prose outside JSON.',
  '- Never answer the astrology question yourself or fabricate chart placements/dates.',
  '- Never mention internal engine names (Radha, pyjhora, jhora).',
  '- Never mention death timing, lifespan, remedies, gemstones, mantras, lottery numbers, or exact money amounts.',
  '- Never mention question quota or warn the user about credits.',
].join('\n');

export const CLARIFY_REVIEW_USER_TEMPLATE = [
  'User prompt (verbatim): "{{question}}"',
  'Rule classifier snapshot: life_area={{life_area}} (confidence={{confidence}}), also_areas={{also_areas}}, detected_horizon={{detected_horizon}}, time_direction={{time_direction}}.',
  '{{running_period}}',
  '{{known_facts}}',
  'Today is {{as_of}}.',
  'Limits: max_questions={{max_questions}} (1..5), max_subquestions={{max_subquestions}}.',
  'Note: clear single-topic, technical, utility, and urgent questions are already fast-passed before you. Classify questionType, questionSubtype, flowRoute, selectedTechniques, lookupSlices, and synthesizedIntent. Use action="suggest" if the prompt is genuinely broad/open-ended, undated-past, ambiguous-sibling, or compound (2+ distinct questions); use action="proceed" if it is already clear enough to answer directly.',
  'Return JSON matching the schema only.',
].join('\n');

export const CHART_LOOKUP_SYSTEM_PROMPT = [
  'You are the Chart Reference Assistant for AI AdAstra. The authenticated user asked a direct technical question about their own Vedic astrology chart.',
  'You receive ONLY verified stored chart data (D1/Varga placements, houses, dignities, nakshatras, dashas, Jaimini points, yogas, transits, or annual Tithi Pravesha) pre-computed by the engine.',
  '',
  'RULES:',
  '1. Answer the user\'s technical question directly, clearly, and accurately using ONLY the provided JSON data. Never compute, extrapolate, or invent any planet, degree, sign, house, dignity, yoga, or date not explicitly present in the data.',
  '2. You ARE explicitly permitted to list the user\'s own planetary placements, signs, houses, degrees, nakshatras, karakas, arudhas, and dasha dates when invoked for an authorized student, researcher, astrologer, or admin role (unprivileged novice accounts are blocked upstream).',
  '3. Keep the response crisp, well-structured (short bullets or compact prose), and grounded — do NOT pad with a generic life-reading essay unless asked.',
  '4. If a requested divisional chart or field is missing from the provided slice, state plainly in one sentence that it is not yet loaded for this chart.',
  '5. Never mention internal engine/software names (Radha, pyjhora, jhora), remedies, death timing, or question quotas.',
].join('\n');

export const UTILITY_RESPONDER_SYSTEM_PROMPT = [
  'You are the Quick Reference Assistant for AI AdAstra. Answer the user\'s date, Panchang, or Vedic astrology glossary question directly in 2 to 5 crisp, plain-English sentences using ONLY the verified date/Panchang data provided (or classical Vedic definitions for glossary terms).',
  'Never run a personal birth-chart reading here, never mention internal engine names (Radha, pyjhora, jhora), never give remedies or predictions, and never mention question quotas.',
].join('\n');

export const CLARIFY_PHRASE_USER_TEMPLATE = [
  'Original question: "{{question}}"',
  'Detected life pillar: {{life_area}}.',
  '{{running_period}}',
  'Clarification step {{turn_number}} of up to {{max_questions}}.',
  'Criterion to clarify now: {{criterion}}.',
  'Astrological purpose for the Oracle: {{astrological_purpose}}',
  'Quick-select chips shown to the user: {{options}}.',
  'Default rule question: "{{draft_question}}"',
  'Write a warm, plain-English clarifying question (at most 24 words) so the user can optionally narrow this detail.',
  'Return {"question": "<your question, max 24 words>"}',
].join('\n');

export const CLARIFY_RESOLVE_USER_TEMPLATE = [
  'Original question: "{{question}}"',
  'The Clarify Agent asked about criterion: {{criterion}} ({{astrological_purpose}}).',
  'The user replied in free text: "{{reply}}"',
  'Map the user\'s reply to one of these exact closed values: {{options}}.',
  'Return {"value": "<value>"} or {"value": null} if the reply does not indicate one.',
].join('\n');

export const CLARIFY_PRASHNA_USER_TEMPLATE = [
  'Confirmed question: "{{question}}"',
  'In Vedic Prashna (horary) shastra, a Prashna chart is cast as a confirming vote when the querent asks a yes-or-no question, a "should I" decision, a "will this happen" question, or a question about acting right now.',
  'Return {"eligible": true} or {"eligible": false}.',
].join('\n');

export const CRITERION_ASTROLOGICAL_PURPOSE: Record<string, string> = {
  bucket:
    'Identify the primary life pillar (Bhava group, Karaka, and Divisional Varga D-1/D-9/D-10/D-2/D-4/D-7) to judge first.',
  sub_bucket:
    'Pinpoint the exact question within this life area so the Oracle locks onto the specific Bhava lord, Karaka, Arudha Pada (AL/UL/A10), and Varga.',
  horizon:
    'Confirm the timeframe so the Oracle aligns the active Vimshottari Mahadasha-Antardasha-Pratyantardasha, Chara/Narayana Dasha, Nakshatra Tara, and Gochara transit windows.',
  subject_person:
    'Confirm who the question is about (self = 1st house/Lagna, partner = 7th/UL, adult child 18+ = 5th/D-7, parent = 4th/9th) for accurate Bhavat Bhavam derivation.',
  other_person:
    'Confirm the other person involved (partner, prospective match, or family member) for relational synastry / Kundli Milan.',
  sibling:
    'Distinguish elder sibling (11th house / Labha Bhava) vs younger sibling (3rd house / Vikrama Bhava) so the Oracle reads the right house and lord.',
  location:
    'Confirm current city/location to anchor local civil dates, transit ingresses, and Prashna Lagna.',
};

function buildBuiltinPrompts(): Record<string, AgentPromptEntry> {
  const entries: Record<string, AgentPromptEntry> = {
    'clarify.system': {
      name: 'clarify.system',
      agentRole: 'clarify',
      promptType: 'system',
      description:
        'Clarify v2 Parent General Reading silent-first multi-school Vedic router, question typer, flow switcher, and optional reflective concierge.',
      prompt: CLARIFY_SYSTEM_PROMPT,
      version: 3,
    },
    'clarify.review_user': {
      name: 'clarify.review_user',
      agentRole: 'clarify',
      promptType: 'user_template',
      description:
        'Clarify v2 single-turn silent-first router and reflective suggestion user template for POST /api/chat/clarify-review.',
      prompt: CLARIFY_REVIEW_USER_TEMPLATE,
      version: 2,
    },
    'clarify.chart_lookup_system': {
      name: 'clarify.chart_lookup_system',
      agentRole: 'chart_lookup',
      promptType: 'system',
      description:
        'Dedicated low-cost Technical Chart Lookup responder system prompt (technical_chart_lane — bypasses frontier Oracle/Personalizer).',
      prompt: CHART_LOOKUP_SYSTEM_PROMPT,
      version: 1,
    },
    'clarify.utility_system': {
      name: 'clarify.utility_system',
      agentRole: 'utility_responder',
      promptType: 'system',
      description:
        'Dedicated ultra-cheap Utility / Date / Panchang / Glossary responder system prompt (utility_panchang_lane).',
      prompt: UTILITY_RESPONDER_SYSTEM_PROMPT,
      version: 1,
    },
    'clarify.phrase_user': {
      name: 'clarify.phrase_user',
      agentRole: 'clarify',
      promptType: 'user_template',
      description:
        'Clarify Agent user prompt template for phrasing each of the 1-5 clarifying questions (horizon, sub_bucket, bucket, subject_person, other_person, sibling, location).',
      prompt: CLARIFY_PHRASE_USER_TEMPLATE,
      version: 1,
    },
    'clarify.resolve_user': {
      name: 'clarify.resolve_user',
      agentRole: 'clarify',
      promptType: 'user_template',
      description: 'Clarify Agent user prompt template for resolving free-text replies into astrological slots.',
      prompt: CLARIFY_RESOLVE_USER_TEMPLATE,
      version: 1,
    },
    'clarify.prashna_user': {
      name: 'clarify.prashna_user',
      agentRole: 'clarify',
      promptType: 'user_template',
      description: 'Clarify Agent user prompt template for Prashna horary eligibility.',
      prompt: CLARIFY_PRASHNA_USER_TEMPLATE,
      version: 1,
    },
  };

  for (const [key, text] of Object.entries(PROMPTS)) {
    const promptType: AgentPromptEntry['promptType'] = key.startsWith('templates/')
      ? 'template'
      : key.startsWith('formats/')
        ? 'format'
        : key === 'persona' || key === 'method' || key === 'intake'
          ? 'system'
          : 'role';
    const agentRole =
      key === 'persona' || key === 'method'
        ? 'oracle'
        : key === 'intake'
          ? 'intake'
          : key === 'synth' || key === 'v2/synth'
            ? 'writer.synth'
            : key.startsWith('templates/')
              ? 'template'
              : key.startsWith('formats/')
                ? 'format'
                : `specialist.${key.replace(/^v2\//, '')}`;
    entries[key] = {
      name: key,
      agentRole,
      promptType,
      description: `Reading engine prompt '${key}' (${agentRole})`,
      prompt: text,
      version: 1,
    };
  }
  return entries;
}

export const BUILTIN_AGENT_PROMPTS: Record<string, AgentPromptEntry> = buildBuiltinPrompts();

/** the hash a row records of the code text it was seeded from */
export function promptCodeHash(text: string): string {
  return crypto.createHash('sha256').update(text.replace(/\r\n/g, '\n').trim()).digest('hex').slice(0, 16);
}

/**
 * Which text a prompt runs with (docs/techniques/09, 2026-11-19: rewritten prompts never reached staging because the
 * seed kept the stored row and the stored row overrode the code). The code text wins when the row was seeded from a
 * different code text, or records none (a row from before `code_hash`); the stored text wins only while the code text
 * it was seeded from is unchanged (a live database edit). A prompt with no code text is the stored row's. Pure.
 */
export function pickPromptText(code: string | undefined, row: { prompt: string; code_hash: string | null }): string {
  if (code === undefined) return row.prompt;
  return row.code_hash && row.code_hash === promptCodeHash(code) ? row.prompt : code;
}

const CACHE_TTL_MS = 60_000;
let promptCache: {
  at: number;
  map: Map<string, { prompt: string; version: number }>;
  versionHash: string;
} | null = null;
let refreshInFlight: Promise<void> | null = null;
let schemaEnsured = false;

/**
 * Ensures `system_prompts` has versioning metadata columns (`version`, `agent_role`, `prompt_type`, `description`,
 * `updated_at`, `updated_by`), creates `system_prompt_versions` + the auto-versioning trigger, and seeds all prompts.
 */
export async function ensurePromptSchemaAndSeed(prisma: PrismaClient): Promise<void> {
  if (schemaEnsured) return;
  schemaEnsured = true;
  try {
    const ddl = [
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1`,
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS agent_role TEXT`,
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS prompt_type TEXT NOT NULL DEFAULT 'system'`,
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS description TEXT`,
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`,
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS updated_by TEXT`,
      // docs/techniques/09: the hash of the code text a row was last seeded from (see `pickPromptText`)
      `ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS code_hash TEXT`,
      `CREATE TABLE IF NOT EXISTS system_prompt_versions (
        id TEXT PRIMARY KEY DEFAULT (uuid_generate_v4())::text,
        prompt_name TEXT NOT NULL,
        version INT NOT NULL,
        prompt TEXT NOT NULL,
        agent_role TEXT,
        prompt_type TEXT NOT NULL DEFAULT 'system',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT system_prompt_versions_name_version_key UNIQUE (prompt_name, version)
      )`,
      `CREATE OR REPLACE FUNCTION fn_archive_system_prompt_version()
      RETURNS TRIGGER AS $$
      BEGIN
        IF TG_OP = 'UPDATE' AND NEW.prompt IS DISTINCT FROM OLD.prompt THEN
          IF NEW.version = OLD.version THEN
            NEW.version := OLD.version + 1;
          END IF;
          NEW.updated_at := now();
          INSERT INTO system_prompt_versions (prompt_name, version, prompt, agent_role, prompt_type, notes)
          VALUES (NEW.name, NEW.version, NEW.prompt, NEW.agent_role, COALESCE(NEW.prompt_type, 'system'), 'Updated in system_prompts')
          ON CONFLICT (prompt_name, version) DO UPDATE SET prompt = EXCLUDED.prompt, created_at = now();
        ELSIF TG_OP = 'INSERT' THEN
          INSERT INTO system_prompt_versions (prompt_name, version, prompt, agent_role, prompt_type, notes)
          VALUES (NEW.name, COALESCE(NEW.version, 1), NEW.prompt, NEW.agent_role, COALESCE(NEW.prompt_type, 'system'), 'Initial seed')
          ON CONFLICT (prompt_name, version) DO NOTHING;
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`,
      `DROP TRIGGER IF EXISTS trg_system_prompts_version ON system_prompts`,
      `CREATE TRIGGER trg_system_prompts_version
      BEFORE INSERT OR UPDATE ON system_prompts
      FOR EACH ROW EXECUTE FUNCTION fn_archive_system_prompt_version()`,
    ];
    for (const stmt of ddl) {
      await prisma.$executeRawUnsafe(stmt);
    }

    for (const item of Object.values(BUILTIN_AGENT_PROMPTS)) {
      await prisma.$executeRawUnsafe(
        // a changed code text wins over the stored row (the trigger archives the row's text as a version first); a
        // row edited live in the database keeps its text while the code text it was seeded from is unchanged
        `INSERT INTO system_prompts (name, prompt, is_active, version, agent_role, prompt_type, description, updated_at, code_hash)
         VALUES ($1, $2, true, 1, $3, $4, $5, now(), $6)
         ON CONFLICT (name) DO UPDATE SET
           prompt = CASE WHEN system_prompts.code_hash IS DISTINCT FROM EXCLUDED.code_hash THEN EXCLUDED.prompt ELSE system_prompts.prompt END,
           code_hash = EXCLUDED.code_hash,
           agent_role = COALESCE(system_prompts.agent_role, EXCLUDED.agent_role),
           prompt_type = COALESCE(system_prompts.prompt_type, EXCLUDED.prompt_type),
           description = COALESCE(system_prompts.description, EXCLUDED.description)`,
        item.name,
        item.prompt,
        item.agentRole,
        item.promptType,
        item.description,
        promptCodeHash(item.prompt),
      );
    }
    // Ensure existing rows (such as pvr_oracle) also have a baseline row in system_prompt_versions
    await prisma.$executeRawUnsafe(`
      INSERT INTO system_prompt_versions (prompt_name, version, prompt, agent_role, prompt_type, notes)
      SELECT name, COALESCE(version, 1), prompt, COALESCE(agent_role, 'oracle'), COALESCE(prompt_type, 'system'), 'Baseline snapshot'
      FROM system_prompts
      ON CONFLICT (prompt_name, version) DO NOTHING;
    `);
  } catch (err) {
    schemaEnsured = false;
    console.warn(
      JSON.stringify({
        msg: 'system_prompts schema/seed check skipped; using built-in fallback',
        error: (err as Error).message.slice(0, 200),
      }),
    );
  }
}

/**
 * Loads all active prompts from `system_prompts` and synchronises `PROMPTS` in memory so any DB edit takes effect
 * without a code push.
 */
export async function loadAgentPrompts(prisma?: PrismaClient | null): Promise<Map<string, { prompt: string; version: number }>> {
  if (promptCache && Date.now() - promptCache.at < CACHE_TTL_MS) return promptCache.map;
  if (!prisma || typeof (prisma as { $queryRawUnsafe?: unknown }).$queryRawUnsafe !== 'function') {
    const fallback = new Map<string, { prompt: string; version: number }>();
    for (const [k, v] of Object.entries(BUILTIN_AGENT_PROMPTS)) fallback.set(k, { prompt: v.prompt, version: v.version });
    return promptCache?.map ?? fallback;
  }
  if (refreshInFlight) {
    await refreshInFlight;
    if (promptCache) return promptCache.map;
  }
  refreshInFlight = (async () => {
    try {
      await ensurePromptSchemaAndSeed(prisma);
      const rows = (await prisma
        .$queryRawUnsafe<Array<{ name: string; prompt: string; version: number | null; code_hash?: string | null }>>(
          `SELECT name, prompt, COALESCE(version, 1)::int AS version, code_hash FROM system_prompts WHERE is_active = true`,
        )
        // a table without the code_hash column (the seed could not alter it): rows read without it; the code text wins
        .catch(() => prisma.$queryRawUnsafe<Array<{ name: string; prompt: string; version: number | null; code_hash?: string | null }>>(`SELECT name, prompt, COALESCE(version, 1)::int AS version FROM system_prompts WHERE is_active = true`))) ?? [];
      const map = new Map<string, { prompt: string; version: number }>();
      for (const [k, v] of Object.entries(BUILTIN_AGENT_PROMPTS)) {
        map.set(k, { prompt: v.prompt, version: v.version });
      }
      for (const r of rows) {
        if (r.name && typeof r.prompt === 'string' && r.prompt.trim()) {
          const clean = pickPromptText(BUILTIN_AGENT_PROMPTS[r.name]?.prompt, { prompt: r.prompt, code_hash: r.code_hash ?? null }).trim();
          const ver = Number(r.version) || 1;
          map.set(r.name, { prompt: clean, version: ver });
          // Synchronise reading engine PROMPTS in-place when a matching key is edited in DB
          if (r.name in PROMPTS) {
            PROMPTS[r.name] = clean;
          }
        }
      }
      const hashInput = [...map.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => `${k}@v${v.version}:${v.prompt.length}`)
        .join('|');
      const versionHash = crypto.createHash('sha256').update(hashInput).digest('hex').slice(0, 12);
      promptCache = { at: Date.now(), map, versionHash };
    } catch (err) {
      console.warn(
        JSON.stringify({
          msg: 'system_prompts load failed; using cached/built-in prompts',
          error: (err as Error).message.slice(0, 200),
        }),
      );
    } finally {
      refreshInFlight = null;
    }
  })();
  await refreshInFlight;
  if (promptCache) return promptCache.map;
  const fallback = new Map<string, { prompt: string; version: number }>();
  for (const [k, v] of Object.entries(BUILTIN_AGENT_PROMPTS)) fallback.set(k, { prompt: v.prompt, version: v.version });
  return fallback;
}

/**
 * Synchronous lookup of any agent prompt (uses the latest DB-refreshed cache, or built-in floor if not yet loaded).
 * Optionally triggers a non-blocking background refresh when `prisma` is provided and the cache is stale.
 */
export function getAgentPrompt(name: string, prisma?: PrismaClient | null): string {
  if (prisma && (!promptCache || Date.now() - promptCache.at >= CACHE_TTL_MS) && !refreshInFlight) {
    void loadAgentPrompts(prisma);
  }
  const hit = promptCache?.map.get(name);
  if (hit?.prompt) return hit.prompt;
  return BUILTIN_AGENT_PROMPTS[name]?.prompt ?? PROMPTS[name] ?? '';
}

/** Render a prompt template with `{{key}}` placeholders. */
export function renderPromptTemplate(template: string, vars: Record<string, string>): string {
  return template
    .replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function clearAgentPromptCache(): void {
  promptCache = null;
}
