/**
 * Pure secondary clarification context formatter shared by Single, Graph (specialists + synth),
 * and Oracle (non-natal readers + brief). Kept in its own leaf module so there is no import cycle
 * between `nodes/specialists.ts`, `oracle/runReader.ts`, and `oracle/brief.ts`.
 */
import type { Intent } from '../types.js';

export function formatClarifiedContext(intent: Pick<Intent, 'clarified' | 'horizon'>, question: string): string | null {
  const c = intent.clarified;
  if (!c) return null;
  const rows: string[] = [];
  const note = c.userClarificationNote?.trim();
  if (note && note.toLowerCase() !== question.trim().toLowerCase()) {
    rows.push(`- User added context: "${note}"`);
  }
  for (const t of c.turns) {
    if (t.answer?.trim()) rows.push(`- Clarified ${t.criterion}: ${t.answer.trim()}`);
  }
  const assumedEntries = Object.entries(c.assumed ?? {});
  if (assumedEntries.length) {
    rows.push(`- Assumed defaults (not explicitly confirmed): ${assumedEntries.map(([k, v]) => `${k}=${v}`).join('; ')}`);
  }
  if (!rows.length) return null;
  return [
    'ADDITIONAL CONTEXT CLARIFIED BY USER (SECONDARY — USE TO FOCUS TIMEFRAME, ANGLE & PERSON; NEVER REPLACE THE ORIGINAL QUESTION):',
    ...rows,
  ].join('\n');
}
