/**
 * Exported Clarify v2 Input/Output contract types (AGENTS.md: types first, then registration).
 * Shared across Parent General Reading Clarify (`reading.clarify`), Child Card Clarify (`reading.clarify.card`),
 * cheap Technical/Utility lookup flows, routes, and the 34-case benchmark harness.
 */
import type { BucketId } from '../buckets/taxonomy.js';
import type {
  ClarifyFlowRoute,
  ClarifyOutcome,
  LookupSlice,
  QuestionSource,
  QuestionType,
  RoutableChatTechnique,
} from './questionTypes.js';

export type ClarifyUrgency = 'normal' | 'high';
export type ClarifyTimeDirection = 'past' | 'present' | 'future' | 'life' | 'unspecified';
export type ClarifySuggestionSlot = 'horizon' | 'bucket' | 'sub_bucket' | 'subject_person' | 'sibling' | 'context';

export interface ClarifySuggestionChip {
  label: string;
  append: string;
  slot: ClarifySuggestionSlot;
  value: string;
}

export interface DecomposedSubQuestion {
  id: string;
  text: string;
  bucket: BucketId;
  questionType: QuestionType;
  flowRoute: ClarifyFlowRoute;
  timeDirection: ClarifyTimeDirection;
}

export interface ClarifyPurposeQuestion {
  id: string;
  slot: ClarifySuggestionSlot;
  question: string;
  /** Plain-English explanation of WHY this question helps direct the reading. */
  purpose: string;
  chips: ClarifySuggestionChip[];
}

export interface ClarifyRoutingPlan {
  questionType: QuestionType;
  questionSubtype: string;
  flowRoute: ClarifyFlowRoute;
  selectedTechniques: RoutableChatTechnique[];
  lookupSlices: LookupSlice[];
  synthesizedIntent: string;
  urgency: ClarifyUrgency;
  ackLine?: string | null;
  clarifyOutcome: ClarifyOutcome;
  questionSource: QuestionSource;
}

export interface ClarifyModelReviewV2 {
  action: 'proceed' | 'suggest';
  reason: string;
  urgency: ClarifyUrgency;
  ackLine: string;
  synthesizedIntent: string;
  questionType: QuestionType;
  questionSubtype: string;
  flowRoute: ClarifyFlowRoute;
  selectedTechniques: RoutableChatTechnique[];
  lookupSlices: LookupSlice[];
  reflection: string;
  confirmPrompt: string;
  decomposedQuestions: DecomposedSubQuestion[];
  questions: ClarifyPurposeQuestion[];
  /** Backward-compatible summary string (mirrors reflection) & flat chips (from first question). */
  suggestion: string;
  chips: ClarifySuggestionChip[];
  detected: {
    bucket: BucketId;
    timeDirection: ClarifyTimeDirection;
    isTechnicalAstrology: boolean;
  };
}

export interface ClarifyReviewInput {
  userId: string;
  question: string;
  asOf?: string;
  source?: QuestionSource;
}

export interface ClarifyClientContextV2 {
  runId?: string;
  dismissed?: boolean;
  skipAll?: boolean;
  sessionOptOut?: boolean;
  urgency?: ClarifyUrgency;
  questionType?: QuestionType;
  questionSubtype?: string;
  flowRoute?: ClarifyFlowRoute;
  selectedTechniques?: RoutableChatTechnique[];
  lookupSlices?: LookupSlice[];
  synthesizedIntent?: string;
  originalQuestion?: string;
  addedContextText?: string;
  selectedChips?: Array<{ slot: string; label: string; value: string }>;
  decomposedQuestions?: DecomposedSubQuestion[];
  answeredQuestions?: Array<{ id: string; slot: string; question: string; answer: string }>;
  childAge?: 'adult' | 'minor';
}
