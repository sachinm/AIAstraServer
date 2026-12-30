/**
 * Pure secondary clarification context formatter shared by Single, Graph (specialists + synth),
 * and Oracle (non-natal readers + brief). Kept in its own leaf module so there is no import cycle
 * between `nodes/specialists.ts`, `oracle/runReader.ts`, and `oracle/brief.ts`.
 *
 * Guarantees zero prompt hijacking: USER'S ORIGINAL QUESTION always leads; decomposed sub-questions,
 * optional user answers, urgency tone, and skip-all notes remain strictly additive.
 */
import type { Intent } from '../types.js';

export function formatClarifiedContext(intent: Pick<Intent, 'clarified' | 'horizon'>, question: string): string | null {
  const c = intent.clarified;
  if (!c) return null;
  const blocks: string[] = [];

  if (c.decomposedQuestions && c.decomposedQuestions.length >= 2) {
    blocks.push(
      [
        "DISTINCT QUESTIONS IDENTIFIED IN USER'S PROMPT (ADDRESS EACH CLEARLY IN ORDER):",
        ...c.decomposedQuestions.map((dq, i) => `${i + 1}. ${dq.text} (${dq.timeDirection})`),
      ].join('\n'),
    );
  }

  if (c.urgency === 'high') {
    blocks.push(
      'USER TONE / URGENCY NOTE: User wants a crisp, direct answer immediately — lead with the bottom-line answer in the first 2 sentences with zero preamble.',
    );
  }

  if (c.dismissed || c.skipAll) {
    blocks.push(
      'SKIPPED CLARIFICATION NOTE: User chose to skip optional clarifying questions and wants an immediate answer directly from their original question and chart/profile defaults. Do not lecture or ask clarifying questions back.',
    );
  }

  const rows: string[] = [];
  const note = c.userClarificationNote?.trim();
  if (note && note.toLowerCase() !== question.trim().toLowerCase()) {
    rows.push(`- User added context: "${note}"`);
  }
  for (const aq of c.answeredQuestions ?? []) {
    if (aq.answer?.trim()) rows.push(`- Clarified ${aq.slot} ("${aq.question}"): ${aq.answer.trim()}`);
  }
  const seenKeys = new Set((c.answeredQuestions ?? []).map((a) => `${a.slot}|${a.answer.trim().toLowerCase()}`));
  for (const t of c.turns) {
    if (t.answer?.trim() && !seenKeys.has(`${t.criterion}|${t.answer.trim().toLowerCase()}`)) {
      rows.push(`- Clarified ${t.criterion}: ${t.answer.trim()}`);
    }
  }
  const assumedEntries = Object.entries(c.assumed ?? {});
  if (assumedEntries.length) {
    rows.push(`- Assumed defaults (not explicitly confirmed): ${assumedEntries.map(([k, v]) => `${k}=${v}`).join('; ')}`);
  }
  if (rows.length) {
    blocks.push(
      [
        'ADDITIONAL CONTEXT CLARIFIED BY USER (SECONDARY — USE TO FOCUS TIMEFRAME, ANGLE & PERSON; NEVER REPLACE THE ORIGINAL QUESTION):',
        ...rows,
      ].join('\n'),
    );
  }

  return blocks.length ? blocks.join('\n\n') : null;
}
