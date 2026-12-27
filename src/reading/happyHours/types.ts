/**
 * Types for Enhanced Happy Hours (WP1 + AI Muhurta Copilot).
 * Types first (`AGENTS.md` §3): shared across `tools.ts`, `timingPack.ts`, `forYourDay.ts`, `beginnings.ts`,
 * `verifier.ts`, `copilot.ts`, and `luckyRoutes.ts`. Nothing astrological is derived here.
 */
import type { Span } from '../luckyTimes/rules.js';

export type BirthTimeCertainty = 'exact' | 'approximate' | 'unknown';

export type BeginningOutcome = 'pending' | 'well' | 'not_as_hoped' | 'skipped' | 'opt_out';

export interface DashaSummary {
  /** Running Vimshottari Mahadasha and Antardasha lords (e.g. ["Jupiter", "Mercury"]). */
  lords: string[];
  /** Human-readable line: "Guru Mahadasha · Budha Antardasha" (never overrides rules.ts). */
  line: string;
}

export interface ForYourDayItem {
  act: string;
  label: string;
  /** Provenance: why this act appears ("You planned this", "In your Sankalpa", "From your profile", "You chose this focus"). */
  reason: string;
  /** True if this item came from a remembered beginning dated today. */
  planned?: { id: string; from: number; to: number; windowName: string };
  /** Clear window(s) for this act today, strictly cut by restraints(). */
  windows: Array<{ name: string; from: number; to: number }>;
  /** Rahu Kaal or top restraint caution for today. */
  caution: string | null;
  /** True when the day holds at least one clear window for this act. */
  clear: boolean;
}

export interface ForYourDayBlock {
  items: ForYourDayItem[];
  /** True when zero facts exist and the person has not dismissed the week-focus prompt (Wireframe 11). */
  askFocus: boolean;
  /** When today is closed to beginnings, calm guidance on what suits the day instead. */
  closedNote: string | null;
}

export interface PendingFollowUp {
  id: string;
  act: string;
  actLabel: string;
  date: string;
  windowName: string;
  from: number;
  to: number;
  /** e.g. "On Sunday you signed an agreement in Abhijit Muhurta. How did it go?" */
  prompt: string;
}

export interface RememberOffer {
  act: string;
  actLabel: string;
  date: string;
  from: number;
  to: number;
  windowName: string;
}

export interface MuhurtaCardRow {
  label: string;
  detail?: string | null;
  date?: string | null;
  from?: number | null;
  to?: number | null;
  timeText: string;
  shubh: boolean | null;
}

/** One focused visual card attached to an answer (Wireframe 10). Never free-form layout. */
export interface MuhurtaCard {
  kind: 'timing' | 'limb' | 'day' | 'shortlist';
  title: string;
  subtitle?: string | null;
  rows: MuhurtaCardRow[];
}

export interface WhyRuleItem {
  name: string;
  detail: string;
  source: string;
}

export interface QuotaNotice {
  uses: 0 | 1;
  remaining: number | null;
  limit: number | null;
  line: string | null;
}

export type AskTier = 'policy' | 'deterministic' | 'ai';

export interface PersonalTimingPack {
  version: string;
  placeLabel: string;
  tzName: string;
  today: string;
  daysCovered: number;
  /** Stable PII-free prefix (>= 1,024 tokens) placed in parts[0] for Gemini prefix caching. */
  stablePrefix: string;
  prefixHash: string;
  estimatedPrefixTokens: number;
  declinedTopics: string[];
  factsSummary: string[];
  pastOutcomesSummary: string[];
}

export interface ToolCallSpec {
  tool: 'get_day' | 'get_month' | 'check_time' | 'find_times' | 'explain_rules';
  args: Record<string, unknown>;
}

export interface ToolCallRecord {
  tool: ToolCallSpec['tool'];
  args: Record<string, unknown>;
  /** Exact clock strings and dates returned by this tool (used by Hard Temporal & Restraint Verifier). */
  allowedClocks: string[];
  allowedDates: string[];
  result: unknown;
}

export interface CopilotRawResponse {
  mode: 'tool_request' | 'answer';
  toolCalls?: ToolCallSpec[];
  say?: string;
  card?: MuhurtaCard | null;
  why?: WhyRuleItem[];
  ask?: { question: string; chips: string[] } | null;
  show?: { view: 'aaj' | 'panchang' | 'muhurta' | 'masa' | 'bhava'; date?: string } | null;
  rememberOffer?: RememberOffer | null;
}

export interface CopilotVerificationResult {
  ok: boolean;
  violations: string[];
  sanitized?: {
    say: string;
    card: MuhurtaCard | null;
    why: WhyRuleItem[];
    ask?: { question: string; chips: string[] };
    show?: { view: 'aaj' | 'panchang' | 'muhurta' | 'masa' | 'bhava'; date?: string };
    rememberOffer?: RememberOffer | null;
  };
}

export interface TimeCheckOutput {
  date: string;
  minute: number;
  atText: string;
  actId: string | null;
  doing: string;
  verdict: 'clear' | 'neutral' | 'restraint';
  activeRestraints: Array<{ kind: string; name: string; order: number; from: number; to: number; line: string; source: string }>;
  dayLongRestraints: Array<{ kind: string; name: string; order: number; line: string; source: string }>;
  runningFavour: { name: string; kind: string; from: number; to: number } | null;
  nearestBetter: { date: string; name: string; from: number; to: number } | null;
  fixedTimeGuidance: string | null;
  say: string;
  card: MuhurtaCard;
  why: WhyRuleItem[];
  rememberOffer: RememberOffer | null;
  allowedClocks: string[];
  allowedDates: string[];
}

export interface FindTimesOutput {
  from: string;
  to: string;
  actId: string | null;
  doing: string;
  matches: Array<{ date: string; name: string; from: number; to: number; rahuKaal: Span | null }>;
  say: string;
  card: MuhurtaCard;
  why: WhyRuleItem[];
  rememberOffer: RememberOffer | null;
  allowedClocks: string[];
  allowedDates: string[];
}

/** Registered IDs in src/agents/registry.ts and src/techniques/catalog.ts. */
export const HAPPY_HOURS_COPILOT_AGENT = 'happy_hours.copilot';
export const HAPPY_HOURS_COPILOT_TECHNIQUE = 'lucky.ai_copilot';
export const HAPPY_HOURS_PACK_TECHNIQUE = 'lucky.personal_pack';
export const HAPPY_HOURS_TOOLS_TECHNIQUE = 'lucky.muhurta_tools';
export const HAPPY_HOURS_COPILOT_PROMPT = 'happyHours/copilot';

/** Gemini OpenAPI-subset responseSchema enforcing structured JSON output from happy_hours.copilot. */
export const COPILOT_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  required: ['mode'],
  properties: {
    mode: { type: 'STRING', enum: ['tool_request', 'answer'] },
    toolCalls: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['tool'],
        properties: {
          tool: { type: 'STRING', enum: ['get_day', 'get_month', 'check_time', 'find_times', 'explain_rules'] },
          date: { type: 'STRING' },
          from: { type: 'STRING' },
          to: { type: 'STRING' },
          days: { type: 'INTEGER' },
          act: { type: 'STRING' },
          minute: { type: 'INTEGER' },
          windowKey: { type: 'STRING' },
        },
      },
    },
    say: { type: 'STRING' },
    card: {
      type: 'OBJECT',
      required: ['kind', 'title', 'rows'],
      properties: {
        kind: { type: 'STRING', enum: ['timing', 'limb', 'day', 'shortlist'] },
        title: { type: 'STRING' },
        subtitle: { type: 'STRING' },
        rows: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            required: ['label', 'timeText'],
            properties: {
              label: { type: 'STRING' },
              detail: { type: 'STRING' },
              date: { type: 'STRING' },
              from: { type: 'INTEGER' },
              to: { type: 'INTEGER' },
              timeText: { type: 'STRING' },
              shubh: { type: 'BOOLEAN', nullable: true },
            },
          },
        },
      },
    },
    why: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['name', 'detail', 'source'],
        properties: {
          name: { type: 'STRING' },
          detail: { type: 'STRING' },
          source: { type: 'STRING' },
        },
      },
    },
    ask: {
      type: 'OBJECT',
      required: ['question', 'chips'],
      properties: {
        question: { type: 'STRING' },
        chips: { type: 'ARRAY', items: { type: 'STRING' } },
      },
    },
    show: {
      type: 'OBJECT',
      required: ['view'],
      properties: {
        view: { type: 'STRING', enum: ['aaj', 'panchang', 'muhurta', 'masa', 'bhava'] },
        date: { type: 'STRING' },
      },
    },
    rememberOffer: {
      type: 'OBJECT',
      required: ['act', 'actLabel', 'date', 'from', 'to', 'windowName'],
      properties: {
        act: { type: 'STRING' },
        actLabel: { type: 'STRING' },
        date: { type: 'STRING' },
        from: { type: 'INTEGER' },
        to: { type: 'INTEGER' },
        windowName: { type: 'STRING' },
      },
    },
  },
};
