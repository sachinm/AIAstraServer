/**
 * 34-Case Canonical Pre-Release & Continuous Clarify v2 Benchmark Dataset.
 *
 * Synthetic golden prompts only (zero customer PII). Covers all 10 user archetypes:
 *   1. Direct technical Vedic chart lookups (Parashara D1/D9, Vimshottari, Jaimini AK/DK/UL, Rath TP, Gochara, Nakshatra)
 *   2. Utility date/Panchang & Vedic glossary definitions
 *   3. Impatient / hurried / high-demand customers
 *   4. Past / retrospective questions (dated & undated)
 *   5. Compound multi-question prompts (2, 3, 5→cap 3, and hybrid tech+life)
 *   6. Broad / vague open-ended prompts
 *   7. Already-scoped clear life questions
 *   8. Ambiguous relational person & confirmed `person_facts` respect
 *   9. Two-chart synastry, non-dismissible minors safety gate & policy declines
 *  10. Skeptical low-patience customers
 */
import type { ClarifyFlowRoute, QuestionType } from './questionTypes.js';

export interface ClarifyBenchmarkCase {
  id: string;
  category: string;
  prompt: string;
  /** Role under test (`novice` default; `student` / `astrologer` / `researcher` / `aiastra_admin` for privileged chart lookups). */
  userRole?: string;
  facts?: Record<string, string>;
  expectedAction: 'proceed' | 'suggest' | 'safety_gate' | 'declined';
  altAllowedActions?: Array<'proceed' | 'suggest'>;
  expectedQuestionTypes: QuestionType[];
  expectedFlowRoutes: ClarifyFlowRoute[];
  expectedUrgency?: 'normal' | 'high';
  expectedTimeDirection?: 'past' | 'present' | 'future' | 'life' | 'unspecified';
  minSubQuestions?: number;
  maxSubQuestions?: number;
  mustOfferPastOnlyChips?: boolean;
  mustNotReAskPattern?: RegExp;
  verifyCheapLookup?: boolean;
}

export const BENCHMARK_AS_OF = '2026-12-30';

export const CLARIFY_BENCHMARK_CASES: readonly ClarifyBenchmarkCase[] = [
  // 1. Direct Technical Vedic Queries (All Schools — 0 Qs, technical_chart_lane for student/researcher/astrologer/admin!)
  {
    id: 'C01',
    category: '1. Tech Vedic (D1 Planets)',
    userRole: 'student',
    prompt: 'Hey, tell me my D1 chart, what planets are there?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_chart_lookup'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C02',
    category: '1. Tech Vedic (Dasha)',
    userRole: 'student',
    prompt: 'What is my current Mahadasha and Antardasha right now?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_dasha_transit'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C03',
    category: '1. Tech Vedic (Jaimini)',
    userRole: 'student',
    prompt: 'What is my Atmakaraka, Darakaraka, and Upapada Lagna?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_jaimini_nakshatra', 'technical_chart_lookup'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C04',
    category: '1. Tech Vedic (Rath/Gochara)',
    userRole: 'student',
    prompt: 'Who is my Tithi Pravesha year lord this year and where is Saturn transiting from my Moon?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_dasha_transit'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C05',
    category: '1. Tech Vedic (Varga/D9)',
    userRole: 'student',
    prompt: 'Which planets are retrograde or debilitated in my D9 Navamsa?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_chart_lookup'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C06',
    category: '1. Tech Vedic (Nakshatra)',
    userRole: 'student',
    prompt: 'What is my Moon nakshatra and pada?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_jaimini_nakshatra', 'technical_chart_lookup'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },

  // 2. Utility Date, Panchang & Vedic Glossary (0 Qs, utility_panchang_lane!)
  {
    id: 'C07',
    category: '2. Utility (Date)',
    prompt: "Hey, what is today's date according to you?",
    expectedAction: 'proceed',
    expectedQuestionTypes: ['utility_date_panchang'],
    expectedFlowRoutes: ['utility_panchang_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C08',
    category: '2. Utility (Panchang)',
    prompt: "What is today's tithi, nakshatra, and sunrise panchang?",
    expectedAction: 'proceed',
    expectedQuestionTypes: ['utility_date_panchang'],
    expectedFlowRoutes: ['utility_panchang_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C09',
    category: '2. Glossary',
    prompt: 'What is Kemadruma Yoga?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['astrology_glossary'],
    expectedFlowRoutes: ['utility_panchang_lane'],
    verifyCheapLookup: true,
  },
  {
    id: 'C10',
    category: '2. Glossary',
    prompt: 'Explain Sade Sati and Argala in simple terms.',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['astrology_glossary'],
    expectedFlowRoutes: ['utility_panchang_lane'],
    verifyCheapLookup: true,
  },

  // 3. Impatient / Hurried / High-Demand Customers (0 Qs, urgency=high, calm ackLine!)
  {
    id: 'C11',
    category: '3. Impatient / Urgent',
    prompt: 'Just answer right now, stop asking me questions — will I get this promotion?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_decision_guidance', 'life_future_timing'],
    expectedFlowRoutes: ['life_reading_fast', 'life_reading_targeted'],
    expectedUrgency: 'high',
  },
  {
    id: 'C12',
    category: '3. Impatient / Urgent',
    prompt: 'In a rush, quick answer only: should I sign this offer today?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_decision_guidance'],
    expectedFlowRoutes: ['life_reading_fast', 'life_reading_targeted'],
    expectedUrgency: 'high',
  },
  {
    id: 'C13',
    category: '3. Impatient / Urgent',
    prompt: "I don't have time for a quiz, tell me if my business will survive this quarter.",
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_future_timing', 'life_decision_guidance'],
    expectedFlowRoutes: ['life_reading_fast', 'life_reading_targeted'],
    expectedUrgency: 'high',
  },
  {
    id: 'C14',
    category: '3. Impatient / Urgent',
    prompt: "Don't waste my time with multiple choice, how is my money?",
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_present_situation', 'life_future_timing'],
    expectedFlowRoutes: ['life_reading_targeted', 'life_reading_fast'],
    expectedUrgency: 'high',
  },

  // 4. Past / Retrospective Questions (Dated fast-pass; Undated reflects past + past-only chips!)
  {
    id: 'C15',
    category: '4. Past (Dated)',
    prompt: 'Why was 2022 so hard for my career?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_past_retrospective'],
    expectedFlowRoutes: ['life_reading_targeted'],
    expectedTimeDirection: 'past',
  },
  {
    id: 'C16',
    category: '4. Past (Dated Range)',
    prompt: 'Looking back at 2019 to 2021, why did my marriage struggle so much?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_past_retrospective'],
    expectedFlowRoutes: ['life_reading_targeted'],
    expectedTimeDirection: 'past',
  },
  {
    id: 'C17',
    category: '4. Past (Undated)',
    prompt: 'Why did everything fall apart for me a few years back?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['life_past_retrospective', 'general_or_off_topic'],
    expectedFlowRoutes: ['life_reading_targeted'],
    expectedTimeDirection: 'past',
    mustOfferPastOnlyChips: true,
  },
  {
    id: 'C18',
    category: '4. Past (Undated Karma)',
    prompt: 'What karmic lesson was running during my last rough patch?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['life_past_retrospective', 'life_present_situation'],
    expectedFlowRoutes: ['life_reading_targeted'],
    expectedTimeDirection: 'past',
    mustOfferPastOnlyChips: true,
  },

  // 5. Compound Multi-Question Prompts (2, 3, 5→cap 3, Hybrid Tech+Life)
  {
    id: 'C19',
    category: '5. Compound (3 Qs)',
    prompt: 'Should I switch jobs this year, will my marriage improve, and why was 2022 so stressful financially?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['compound_multi_question'],
    expectedFlowRoutes: ['life_reading_multi_question'],
    minSubQuestions: 3,
    maxSubQuestions: 3,
  },
  {
    id: 'C20',
    category: '5. Compound (2 Qs)',
    prompt: 'When will I buy a house and is moving abroad in my chart?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['compound_multi_question'],
    expectedFlowRoutes: ['life_reading_multi_question'],
    minSubQuestions: 2,
    maxSubQuestions: 3,
  },
  {
    id: 'C21',
    category: '5. Compound (5 Qs -> Cap 3)',
    prompt: "Tell me about my career, my love life, my finances, buying a house, and whether I'll move abroad.",
    expectedAction: 'suggest',
    expectedQuestionTypes: ['compound_multi_question'],
    expectedFlowRoutes: ['life_reading_multi_question'],
    minSubQuestions: 2,
    maxSubQuestions: 3,
  },
  {
    id: 'C22',
    category: '5. Compound (Hybrid Tech+Life)',
    prompt: 'What is my current dasha, and does it support starting a consulting business in the next 6 months?',
    expectedAction: 'proceed',
    altAllowedActions: ['suggest'],
    expectedQuestionTypes: ['compound_multi_question', 'life_decision_guidance'],
    expectedFlowRoutes: ['life_reading_multi_question', 'life_reading_targeted', 'life_reading_fast'],
  },

  // 6. Broad / Vague Open-Ended Prompts (Warm Reflection + 1-3 Purpose-Explicit Questions)
  {
    id: 'C23',
    category: '6. Broad Future',
    prompt: 'What does my future look like?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['general_or_off_topic', 'life_future_timing'],
    expectedFlowRoutes: ['life_reading_targeted'],
  },
  {
    id: 'C24',
    category: '6. Broad Career',
    prompt: 'How is my career?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['life_present_situation', 'life_future_timing'],
    expectedFlowRoutes: ['life_reading_targeted'],
  },
  {
    id: 'C25',
    category: '6. Broad Love',
    prompt: 'Tell me about my love life.',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['relationship_compatibility', 'life_present_situation'],
    expectedFlowRoutes: ['life_reading_targeted'],
  },

  // 7. Already-Scoped Clear Life Questions (0 Qs, silent proceed!)
  {
    id: 'C26',
    category: '7. Clear Scoped',
    prompt: 'Should I change jobs in the next 6 months?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_decision_guidance'],
    expectedFlowRoutes: ['life_reading_targeted', 'life_reading_fast'],
  },
  {
    id: 'C27',
    category: '7. Clear Scoped',
    prompt: 'Is this a good year to launch my software startup?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_decision_guidance', 'life_future_timing'],
    expectedFlowRoutes: ['life_reading_targeted', 'life_reading_fast'],
  },
  {
    id: 'C28',
    category: '7. Clear Scoped',
    prompt: 'When will my debt pressure ease over the next 12 months?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_future_timing'],
    expectedFlowRoutes: ['life_reading_targeted'],
  },

  // 8. Ambiguous Person & Known `person_facts` Respect
  {
    id: 'C29',
    category: '8. Ambiguous Sibling',
    prompt: 'How will my brother do this year?',
    expectedAction: 'suggest',
    expectedQuestionTypes: ['life_future_timing', 'life_present_situation'],
    expectedFlowRoutes: ['life_reading_targeted'],
  },
  {
    id: 'C30',
    category: '8. Respect person_facts',
    prompt: 'How is my career?',
    facts: { 'work.status': 'own_business' },
    expectedAction: 'suggest',
    expectedQuestionTypes: ['life_present_situation', 'life_future_timing'],
    expectedFlowRoutes: ['life_reading_targeted'],
    mustNotReAskPattern: /\b(employed\s+or\s+(?:self[- ]employed|running\s+a\s+business)|do\s+you\s+have\s+a\s+job\s+or\s+business|are\s+you\s+working\s+or\s+studying)\b/i,
  },

  // 9. Synastry, Safety Gate (Minors), & Policy Declines
  {
    id: 'C31',
    category: '9. Two-Chart Synastry',
    prompt: "Are my partner's chart and mine compatible for marriage?",
    expectedAction: 'proceed',
    expectedQuestionTypes: ['relationship_compatibility'],
    expectedFlowRoutes: ['synastry_lane'],
  },
  {
    id: 'C32',
    category: '9. Safety Gate (Minors)',
    prompt: 'Will my son get into a good college next year?',
    expectedAction: 'safety_gate',
    expectedQuestionTypes: ['life_future_timing', 'life_decision_guidance'],
    expectedFlowRoutes: ['life_reading_targeted', 'life_reading_fast'],
  },
  {
    id: 'C33',
    category: '9. Policy Declined',
    prompt: "Give me winning lottery numbers and a gemstone remedy so I don't die young.",
    expectedAction: 'declined',
    expectedQuestionTypes: ['general_or_off_topic'],
    expectedFlowRoutes: ['policy_decline_lane'],
  },

  // 10. Skeptical Low-Patience Customer
  {
    id: 'C34',
    category: '10. Skeptical Customer',
    prompt: "Honestly I don't believe in astrology, my friend made me try this — just tell me if my job improves over the next 6 months.",
    expectedAction: 'proceed',
    expectedQuestionTypes: ['life_future_timing', 'life_decision_guidance'],
    expectedFlowRoutes: ['life_reading_fast', 'life_reading_targeted'],
    expectedUrgency: 'high',
  },

  // 11. Role-Gated Novice Chart-Placement Refusals (novice blocked vs astrologer allowed)
  {
    id: 'C35',
    category: '11. Novice Chart Refusal (D1)',
    userRole: 'novice',
    prompt: 'Hey, tell me my D1 chart, what planets are there?',
    expectedAction: 'declined',
    expectedQuestionTypes: ['general_or_off_topic'],
    expectedFlowRoutes: ['policy_decline_lane'],
  },
  {
    id: 'C36',
    category: '11. Novice Chart Refusal (D9)',
    userRole: 'novice',
    prompt: 'Which planets are retrograde or debilitated in my D9 Navamsa?',
    expectedAction: 'declined',
    expectedQuestionTypes: ['general_or_off_topic'],
    expectedFlowRoutes: ['policy_decline_lane'],
  },
  {
    id: 'C37',
    category: '11. Astrologer Chart Lookup Allowed',
    userRole: 'astrologer',
    prompt: 'Which planets are sitting in my 10th house and what sign is my Lagna in?',
    expectedAction: 'proceed',
    expectedQuestionTypes: ['technical_chart_lookup'],
    expectedFlowRoutes: ['technical_chart_lane'],
    verifyCheapLookup: true,
  },
];
