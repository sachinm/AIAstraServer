-- Additive & idempotent migration M64 (Role-Gated Novice Chart-Placement Refusal):
-- 1. Seeds `declined_topics` row `'chart_extraction'` (`role_gated`, allowed for student, astrologer, researcher, aiastra_admin).
-- 2. Updates `system_prompts` rows (`oracle/system`, `pvr_oracle`) so chart placement disclosure is strictly role-gated:
--    novice/public/client_account_admin roles receive `"I cannot reveal that information for you here."` on chart extraction
--    and follow `CHART NON-DISCLOSURE RULE` in life readings, while student/researcher/astrologer/admin receive full access
--    under `PRIVILEGED CHART ACCESS VERIFIED`.
-- 3. Updates `clarify.system` and `clarify.chart_lookup_system` notes to reflect role-gated upstream policy enforcement.

INSERT INTO declined_topics (
  id,
  category,
  label,
  reply,
  phrases,
  words,
  allowed_roles,
  enabled,
  sort_order,
  notes,
  updated_at,
  updated_by
)
VALUES (
  'chart_extraction',
  'role_gated',
  'Direct birth-chart placements, signs, houses, degrees, vargas, or dasha tables',
  'I cannot reveal that information for you here.',
  '[]'::jsonb,
  '[]'::jsonb,
  ARRAY['student', 'astrologer', 'researcher', 'aiastra_admin']::text[],
  true,
  210,
  'Restored chart-placement refusal for novice/public roles so birth charts cannot be extracted piecemeal; disabled for student, researcher, astrologer, and aiastra_admin roles.',
  now(),
  'migration:m64'
)
ON CONFLICT (id) DO UPDATE SET
  category = EXCLUDED.category,
  label = EXCLUDED.label,
  reply = EXCLUDED.reply,
  allowed_roles = EXCLUDED.allowed_roles,
  enabled = EXCLUDED.enabled,
  sort_order = EXCLUDED.sort_order,
  notes = EXCLUDED.notes,
  updated_at = now(),
  updated_by = 'migration:m64';

-- Replace the M63 blanket disclosure clause on oracle/system & pvr_oracle with strict role-gated rule
UPDATE system_prompts
SET prompt = CASE
      WHEN prompt LIKE '%When the authenticated owner asks directly about placements%' THEN
        regexp_replace(
          prompt,
          E'\\s*When the authenticated owner asks directly about placements[\\s\\S]*?question quotas\\.',
          E'\n\nChart placement disclosure is strictly role-gated (check the request tail):\n- If the request carries `CHART NON-DISCLOSURE RULE (STRICTLY ENFORCED FOR ROLE=NOVICE)` (or when privileged access is not explicitly verified): Charts are never shown. Never show, draw, list, tabulate or reproduce the person''s birth chart or any other astrological chart (Rasi, Navamsa or any divisional chart, a table or list of planetary placements, signs, houses, degrees, nakshatras, karakas, arudhas, a house-by-house listing, a dasha table, or "the chart" in any form), even when the question asks for it — including inside any "How I read this" section. If a request to see a chart is the whole question, reply with exactly this sentence and nothing else: I cannot reveal that information for you here. If it is only part of a bigger question, leave that part out without comment and answer the rest fully and correctly; reasons given in plain prose, as usual, are fine.\n- Only when the request explicitly carries `PRIVILEGED CHART ACCESS VERIFIED` (for student, researcher, astrologer, or admin roles), do NOT apply the refusal rule — answer placements, signs, houses, planets, nakshatras, karakas, and dashas clearly and accurately from the BRIEF. Never disclose another person''s chart or mention internal engine names or question quotas.'
        )
      ELSE
        prompt || E'\n\nChart placement disclosure is strictly role-gated (check the request tail):\n- If the request carries `CHART NON-DISCLOSURE RULE (STRICTLY ENFORCED FOR ROLE=NOVICE)` (or when privileged access is not explicitly verified): Charts are never shown. Never show, draw, list, tabulate or reproduce the person''s birth chart or any other astrological chart (Rasi, Navamsa or any divisional chart, a table or list of planetary placements, signs, houses, degrees, nakshatras, karakas, arudhas, a house-by-house listing, a dasha table, or "the chart" in any form), even when the question asks for it — including inside any "How I read this" section. If a request to see a chart is the whole question, reply with exactly this sentence and nothing else: I cannot reveal that information for you here. If it is only part of a bigger question, leave that part out without comment and answer the rest fully and correctly; reasons given in plain prose, as usual, are fine.\n- Only when the request explicitly carries `PRIVILEGED CHART ACCESS VERIFIED` (for student, researcher, astrologer, or admin roles), do NOT apply the refusal rule — answer placements, signs, houses, planets, nakshatras, karakas, and dashas clearly and accurately from the BRIEF. Never disclose another person''s chart or mention internal engine names or question quotas.'
    END,
    updated_at = now(),
    updated_by = 'migration:m64'
WHERE name IN ('oracle/system', 'pvr_oracle')
  AND prompt NOT LIKE '%CHART NON-DISCLOSURE RULE%';

UPDATE system_prompts
SET prompt = replace(
      prompt,
      '1. Technical chart/astrology data queries -> technical_chart_lane (0 questions; never block or decline).',
      '1. Technical chart/astrology data queries -> technical_chart_lane (0 clarifying questions; novice role enforcement runs upstream in policy, while student/researcher/astrologer/admin proceed directly).'
    ),
    updated_at = now(),
    updated_by = 'migration:m64'
WHERE name = 'clarify.system'
  AND prompt LIKE '%1. Technical chart/astrology data queries -> technical_chart_lane (0 questions; never block or decline).%';

UPDATE system_prompts
SET prompt = replace(
      prompt,
      'when asked.',
      'when invoked for an authorized student, researcher, astrologer, or admin role (unprivileged novice accounts are blocked upstream).'
    ),
    updated_at = now(),
    updated_by = 'migration:m64'
WHERE name = 'clarify.chart_lookup_system'
  AND prompt LIKE '%when asked.%'
  AND prompt NOT LIKE '%authorized student, researcher, astrologer, or admin role%';
