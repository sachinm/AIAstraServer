import type { FormatId, Horizon, QuestionType, SubjectId } from './packs/frames.js';
import type { ClassifierResult } from './buckets/classifier.js';

/** The bucket-first classification attached to every intent (src/reading/buckets). */
export type IntentClassification = Pick<ClassifierResult, 'bucket' | 'subBucket' | 'alsoBuckets' | 'confidence' | 'slots' | 'missing' | 'template' | 'policy' | 'unanswerable' | 'questionKind' | 'source' | 'ms'>;

export type SafetyFlag = 'ok' | 'medical' | 'legal' | 'self_harm' | 'minor';

/** Output of the intake node (docs/reading-engine/04-agent-graph.md §3). */
export interface Intent {
  subjects: Array<{ id: SubjectId; weight: number }>;
  horizon: Horizon;
  questionType: QuestionType;
  format: FormatId;
  focusPoints: string[];
  /** Canonical planet codes (Su Mo Ma Me Ju Ve Sa Ra Ke) the user named */
  mentionsPlanets: string[];
  confidence: number;
  clarifyText: string;
  followUps: string[];
  safety: SafetyFlag;
  /** Bucket, slots found and missing, template and policy flags (set by intake) */
  classification?: IntentClassification;
  /** Other parts of the question, answered one after another once this one is done (focused readings only) */
  nextSubjects?: SubjectId[];
  /**
   * Where the person lives now (as typed, plus the browser's IANA timezone), from `user_current_location`. Only for
   * stating timing in local terms in the tail (`CURRENT LOCATION: <place> (<tz>)`, see currentLocationLine in
   * src/services/userLocation.ts); no astrological computation reads it.
   */
  currentLocation?: { place: string; tz: string | null };
  /**
   * Where the question is asked, when the client sent its location (`lat`, `lon`, `tz` on ask-stream / confirm-stream),
   * rounded to two decimals; `tz` is the UTC offset in hours. The prashna is cast here (castPrashna in
   * src/reading/chartData/prashna.ts); absent -> the birth place (docs/reading-engine/27 §7).
   */
  questionPlace?: { lat: number; lon: number; tz: number };
  /**
   * Set from a confirmed clarify state (doc 28 §5): whether the question is `prashna_eligible` (yes/no, "should I",
   * "will X happen", "now"; never a declined or role-gated topic), and the confirmation moment the prashna is cast for.
   */
  prashna?: { eligible: boolean; askedAt: string; source: 'rules' | 'model' };
  /** What the clarifier learned, passed on to the Oracle (docs/reading-engine/39 §4.1), and the clarify run that holds prewarmed findings. */
  clarified?: ClarifiedContext;
}

export interface ClarifiedContext {
  runId?: string;
  /** The user's exact initial prompt before any clarification or chip enrichment (always primary). */
  originalQuestion?: string;
  /** Optional free-text detail or clarification note added by the user (secondary; never replaces originalQuestion). */
  userClarificationNote?: string | null;
  /** True when the user clicked "Ignore & ask now" / skipped clarification. */
  dismissed?: boolean;
  turns: Array<{ criterion: string; question: string; answer: string }>;
  assumed: Record<string, string>;
  exactQuery: string | null;
  /** what the person really wants to know (docs/reading-engine/33 §4.2), inferred by rules */
  realWant?: { id: string; line: string; sensitive: string | null } | null;
}

export interface Usage {
  node: string;
  model: string;
  promptTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  ms: number;
  /**
   * false when the provider's usage had no thought count (Gemini `usageMetadata.thoughtsTokenCount` absent): then
   * `thoughtTokens` is 0 for the cost arithmetic but means "not reported", not "did not think". Undefined: not known.
   */
  thoughtTokensReported?: boolean;
}

export interface ReadingEvent {
  type: 'intent' | 'stage' | 'token' | 'windows' | 'info' | 'next' | 'validation' | 'addendum';
  [k: string]: unknown;
}
export type ReadingEmitter = (event: ReadingEvent) => void;
