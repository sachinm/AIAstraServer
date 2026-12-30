/**
 * Deterministic <1ms urgency, impatience & high-demand sentiment detector (Clarify v2).
 *
 * High-demand or hurried customers get annoyed immediately when stopped by clarifying questions.
 * When urgency or frustration cues are present, Clarify v2 bypasses questioning completely
 * (`action: 'proceed'`, `urgency: 'high'`) and matches their pace with a calm, reassuring ack line.
 */

export interface UrgencyDetection {
  urgent: boolean;
  reason: string | null;
  ackLine: string | null;
}

export const URGENCY_ACK_LINE = "Got it — I'll get this answered right away.";

const URGENCY_PATTERNS: Array<[RegExp, string]> = [
  [/\b(stop\s+asking|no\s+(?:more\s+)?questions|don'?t\s+ask\s+(?:me\s+)?(?:any\s+)?questions|spare\s+me\s+the\s+questions|no\s+quiz|don'?t\s+have\s+time\s+for\s+a\s+quiz)\b/i, 'explicit_no_questions'],
  [/\b(don'?t\s+waste\s+my\s+time|stop\s+wasting\s+my\s+time|no\s+multiple\s+choice|with\s+multiple\s+choice)\b/i, 'frustrated_with_clarify'],
  [/\b(just\s+(?:give\s+me\s+(?:a\s+|the\s+)?)?(?:straight\s+|quick\s+|direct\s+)?answer|just\s+tell\s+me|just\s+answer)\b/i, 'just_answer_now'],
  [/\b(in\s+a\s+(?:hurry|rush)|quick\s+answer(?:\s+only)?|straight\s+answer(?:\s+only)?|answer\s+(?:me\s+)?right\s+now|right\s+away|asap|cut\s+to\s+the\s+chase|bottom\s+line(?:\s+only)?|tldr|tl;dr)\b/i, 'hurried_user'],
  [/\b(skip\s+(?:all|clarif\w*|questions)|don'?t\s+clarify|no\s+clarif\w*)\b/i, 'explicit_skip'],
  [/\b(don'?t\s+(?:really\s+)?believe\s+in\s+astrology|skeptical\s+about\s+astrology|not\s+into\s+astrology)\b/i, 'skeptical_low_patience'],
];

/** Pure O(n) urgency check; zero model calls, zero astrology. */
export function detectUrgency(question: string): UrgencyDetection {
  const q = question.trim();
  if (!q) return { urgent: false, reason: null, ackLine: null };
  for (const [re, reason] of URGENCY_PATTERNS) {
    if (re.test(q)) {
      return { urgent: true, reason, ackLine: URGENCY_ACK_LINE };
    }
  }
  return { urgent: false, reason: null, ackLine: null };
}

/** Recognizes explicit "skip all" commands typed into legacy / CardChat free-text inputs. */
export function isSkipAllReply(value: string): boolean {
  const v = value.trim().toLowerCase();
  return /^(skip|skip all|skip everything|ignore|ignore all|just answer|answer now|no more questions|none of these|proceed)$/i.test(v);
}
