/**
 * Canonical Question-Type Analytics Taxonomy & Multi-Agent Flow Routing Catalog (Clarify v2).
 *
 * Every General Reading (and Child CardChat) prompt is classified into one of 12 non-PII `QuestionType` values
 * and routed to the cheapest appropriate execution flow (`ClarifyFlowRoute`) so technical chart lookups and
 * date/panchang/glossary queries never burn frontier Oracle / Personalizer tokens.
 *
 * Pure classification metadata only: zero astrological computation.
 */
import type { BucketId } from '../buckets/taxonomy.js';
import type { ClassifierResult } from '../buckets/classifier.js';

export const QUESTION_TYPES = [
  'technical_chart_lookup',
  'technical_dasha_transit',
  'technical_jaimini_nakshatra',
  'utility_date_panchang',
  'astrology_glossary',
  'life_future_timing',
  'life_decision_guidance',
  'life_past_retrospective',
  'life_present_situation',
  'relationship_compatibility',
  'compound_multi_question',
  'general_or_off_topic',
] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];

export const CLARIFY_FLOW_ROUTES = [
  'technical_chart_lane',
  'utility_panchang_lane',
  'life_reading_fast',
  'life_reading_targeted',
  'life_reading_multi_question',
  'synastry_lane',
  'policy_decline_lane',
] as const;

export type ClarifyFlowRoute = (typeof CLARIFY_FLOW_ROUTES)[number];

export const LOOKUP_SLICES = [
  'd1_planets',
  'd1_houses',
  'varga_d9',
  'varga_d10',
  'varga_other',
  'dasha_current',
  'dasha_past',
  'jaimini_points',
  'nakshatra_star',
  'yogas_doshas',
  'transits_current',
  'annual_tp',
  'shadbala_sav',
  'panchang_today',
  'today_date',
] as const;

export type LookupSlice = (typeof LOOKUP_SLICES)[number];

export const CLARIFY_OUTCOMES = [
  'silent_routed',
  'urgency_bypass',
  'suggested_applied',
  'suggested_skipped_all',
  'session_opt_out',
  'safety_gate',
  'declined',
  'fail_open',
] as const;

export type ClarifyOutcome = (typeof CLARIFY_OUTCOMES)[number];

export type QuestionSource = 'general_chat' | 'card_chat';

export const ROUTABLE_CHAT_TECHNIQUES = [
  'general.promise',
  'general.varga_dynamics',
  'general.strength_yoga',
  'general.jaimini',
  'general.dasha',
  'general.transit',
  'general.annual',
  'general.nakshatra',
  'general.prashna',
  'general.person',
  'general.chart_lookup',
  'general.utility_lookup',
] as const;

export type RoutableChatTechnique = (typeof ROUTABLE_CHAT_TECHNIQUES)[number];

export const isQuestionType = (v: unknown): v is QuestionType =>
  typeof v === 'string' && (QUESTION_TYPES as readonly string[]).includes(v);

export const isClarifyFlowRoute = (v: unknown): v is ClarifyFlowRoute =>
  typeof v === 'string' && (CLARIFY_FLOW_ROUTES as readonly string[]).includes(v);

export const isLookupSlice = (v: unknown): v is LookupSlice =>
  typeof v === 'string' && (LOOKUP_SLICES as readonly string[]).includes(v);

export const isRoutableTechnique = (v: unknown): v is RoutableChatTechnique =>
  typeof v === 'string' && (ROUTABLE_CHAT_TECHNIQUES as readonly string[]).includes(v);

/** Deterministic detector for non-reading utility queries (today's date, today's tithi/panchang/hora). */
export function detectUtilityQuery(question: string): {
  subtype: 'today_date' | 'today_tithi_panchang';
  slices: LookupSlice[];
} | null {
  const q = question.trim().toLowerCase();
  if (!q) return null;
  // Pure date / day questions ("Hey, what is today's date?", "what is the date according to you?", "what day is today?")
  if (
    /\b(what(?:'s| is)?\s+(?:the\s+)?(?:today'?s?\s+)?date|date\s+today|what\s+day\s+is\s+(?:it|today)|current\s+date|date\s+according\s+to\s+you)\b/i.test(
      q,
    ) &&
    !/\b(marriage|job|career|business|partner|dating|blind\s+date|first\s+date)\b/i.test(q)
  ) {
    return { subtype: 'today_date', slices: ['today_date'] };
  }
  // Panchang / tithi / muhurta / sunrise utility without asking for a personal life-event prediction
  if (
    /\b(today'?s?|current|right\s+now)\b/i.test(q) &&
    /\b(panchang|panchanga|tithi|rahu\s*kaal|rahu\s*kalam|abhijit|choghadiya|hora|sunrise|sunset|karana|paksha)\b/i.test(q) &&
    !/\b(my\s+birth|natal|my\s+chart|my\s+marriage|my\s+career|my\s+job)\b/i.test(q)
  ) {
    return { subtype: 'today_tithi_panchang', slices: ['today_date', 'panchang_today'] };
  }
  return null;
}

/** Deterministic lookup-slice selector for direct technical Vedic chart queries. */
export function inferTechnicalLookupSlices(question: string, timeDirection: string): {
  questionType: 'technical_chart_lookup' | 'technical_dasha_transit' | 'technical_jaimini_nakshatra';
  subtype: string;
  slices: LookupSlice[];
} {
  const q = question.toLowerCase();
  const slices = new Set<LookupSlice>();

  const asksDasha = /\b(dasha|dasa|mahadasha|antardasha|bhukti|pratyantar|pratyantardasha|vimshottari|chara\s+dasha|narayana\s+dasha|yogini)\b/.test(q);
  const asksTransit = /\b(transit|transiting|gochara|sade\s*sati|sadesati)\b/.test(q);
  const asksAnnual = /\b(tithi\s+pravesha|varshaphala|varsha|year\s+lord|varshesha|muntha|saham|tajaka)\b/.test(q);
  const asksJaimini = /\b(atmakaraka|amatyakaraka|darakaraka|bhratrukaraka|putrakaraka|chara\s+karaka|karaka|arudha|upapada|\bak\b|\bamk\b|\bdk\b|\bul\b|\bal\b|\ba10\b|\ba7\b|argala)\b/.test(q);
  const asksNakshatra = /\b(nakshatra|pada|tara\s+bala|janma\s+nakshatra|moon\s+star|pending\s+karma)\b/.test(q);
  const asksD9 = /\b(d9|d-9|navamsa|navamsha)\b/.test(q);
  const asksD10 = /\b(d10|d-10|dasamsa|dashamsha)\b/.test(q);
  const asksOtherVarga = /\b(d2|d-2|d4|d-4|d7|d-7|d12|d-12|d20|d-20|d24|d-24|d30|d-30|d60|d-60|saptamsa|chaturthamsa|hora\s+chart|varga)\b/.test(q);
  const asksYogas = /\b(yoga|yogas|dosha|doshas|manglik|kaal\s*sarp|kemadruma|gajakesari|raja\s+yoga|dhana\s+yoga)\b/.test(q);
  const asksStrength = /\b(shadbala|ashtakavarga|\bsav\b|\bbav\b|avastha|strength)\b/.test(q);
  const asksD1 =
    /\b(d1|d-1|rasi|rashi|lagna|ascendant|birth\s+chart|natal\s+chart|what\s+planets|which\s+planets|my\s+planets|my\s+houses|retrograde|combust|exalted|debilitated|placed|sitting|lord)\b/.test(
      q,
    );

  if (asksDasha) slices.add(timeDirection === 'past' ? 'dasha_past' : 'dasha_current');
  if (asksTransit) slices.add('transits_current');
  if (asksAnnual) slices.add('annual_tp');
  if (asksJaimini) slices.add('jaimini_points');
  if (asksNakshatra) slices.add('nakshatra_star');
  if (asksD9) slices.add('varga_d9');
  if (asksD10) slices.add('varga_d10');
  if (asksOtherVarga) slices.add('varga_other');
  if (asksYogas) slices.add('yogas_doshas');
  if (asksStrength) slices.add('shadbala_sav');
  if (asksD1 || slices.size === 0) {
    slices.add('d1_planets');
    slices.add('d1_houses');
  }

  if (asksDasha || asksTransit || asksAnnual) {
    const subtype = asksAnnual
      ? 'tp_year_lord'
      : asksDasha && timeDirection === 'past'
        ? 'past_dasha'
        : asksDasha
          ? 'current_dasha'
          : 'gochara_transit';
    return { questionType: 'technical_dasha_transit', subtype, slices: [...slices] };
  }
  if (asksJaimini || asksNakshatra) {
    const subtype = asksJaimini ? 'jaimini_karakas_arudhas' : 'moon_nakshatra';
    return { questionType: 'technical_jaimini_nakshatra', subtype, slices: [...slices] };
  }
  const subtype = asksD9 ? 'varga_d9' : asksD10 ? 'varga_d10' : asksYogas ? 'yogas_doshas' : asksStrength ? 'shadbala_sav' : 'd1_planets';
  return { questionType: 'technical_chart_lookup', subtype, slices: [...slices] };
}

/** Deterministic baseline QuestionType, FlowRoute, and registered techniques from classifier output. */
export function inferQuestionRoutingBaseline(
  question: string,
  cls: Pick<ClassifierResult, 'bucket' | 'subBucket' | 'alsoBuckets' | 'questionKind' | 'slots' | 'unanswerable'>,
  timeDirection: 'past' | 'present' | 'future' | 'life' | 'unspecified',
): {
  questionType: QuestionType;
  questionSubtype: string;
  flowRoute: ClarifyFlowRoute;
  selectedTechniques: RoutableChatTechnique[];
  lookupSlices: LookupSlice[];
} {
  // 1. Utility date / panchang
  const util = detectUtilityQuery(question);
  if (util) {
    return {
      questionType: 'utility_date_panchang',
      questionSubtype: util.subtype,
      flowRoute: 'utility_panchang_lane',
      selectedTechniques: ['general.utility_lookup'],
      lookupSlices: util.slices,
    };
  }

  // 2. Glossary
  if (cls.bucket === 'explain_term') {
    return {
      questionType: 'astrology_glossary',
      questionSubtype: 'term_definition',
      flowRoute: 'utility_panchang_lane',
      selectedTechniques: ['general.utility_lookup'],
      lookupSlices: [],
    };
  }

  // 3. Direct technical chart / dasha / jaimini / nakshatra lookup (NEVER send to frontier Oracle!)
  if (cls.bucket === 'chart_technical') {
    const tech = inferTechnicalLookupSlices(question, timeDirection);
    return {
      questionType: tech.questionType,
      questionSubtype: tech.subtype,
      flowRoute: 'technical_chart_lane',
      selectedTechniques: ['general.chart_lookup'],
      lookupSlices: tech.slices,
    };
  }

  // 4. Two-chart compatibility / synastry
  if (cls.bucket === 'compatibility') {
    return {
      questionType: 'relationship_compatibility',
      questionSubtype: 'kundli_milan_two_charts',
      flowRoute: 'synastry_lane',
      selectedTechniques: ['general.promise', 'general.varga_dynamics', 'general.dasha', 'general.person'],
      lookupSlices: [],
    };
  }

  // 5. Compound multi-question prompt (2+ distinct life buckets joined explicitly, or multiple question marks)
  const qMarkCount = (question.match(/\?/g) ?? []).length;
  const hasConjunction = /\b(and|also|plus|as\s+well\s+as)\b/i.test(question);
  const distinctAlso = cls.alsoBuckets.filter((b) => b !== 'time_window_outlook');
  const isCompound = distinctAlso.length >= 2 || (distinctAlso.length >= 1 && (qMarkCount >= 2 || hasConjunction));
  if (isCompound) {
    return {
      questionType: 'compound_multi_question',
      questionSubtype: distinctAlso.length >= 2 ? 'compound_3q' : 'compound_2q',
      flowRoute: 'life_reading_multi_question',
      selectedTechniques: ['general.promise', 'general.varga_dynamics', 'general.dasha', 'general.transit', 'general.annual'],
      lookupSlices: [],
    };
  }

  // 6. Past retrospective life question
  if (timeDirection === 'past') {
    return {
      questionType: 'life_past_retrospective',
      questionSubtype: `past_${cls.bucket}`,
      flowRoute: 'life_reading_targeted',
      selectedTechniques: ['general.promise', 'general.varga_dynamics', 'general.dasha', 'general.annual'],
      lookupSlices: [],
    };
  }

  // 7. Explicit decision phrasing even when bucket is unknown (e.g. "should I sign this offer today?")
  const isExplicitDecision =
    /\b(should\s+i|shall\s+i|is\s+it\s+(?:a\s+good|wise|right)|does\s+it\s+support\s+(?:starting|launching|taking|moving|changing|switching)|worth\s+(?:taking|signing|switching|starting))\b/i.test(
      question,
    );
  const isExplicitFuture =
    /\b(this\s+quarter|this\s+year|this\s+month|next\s+\d|coming\s+(?:weeks|months|year)|will\s+(?:my|i|we|it)\b)/i.test(question);

  if (cls.bucket === 'unknown') {
    if (isExplicitDecision) {
      return {
        questionType: 'life_decision_guidance',
        questionSubtype: 'general_decision',
        flowRoute: 'life_reading_targeted',
        selectedTechniques: ['general.promise', 'general.dasha', 'general.transit', 'general.prashna'],
        lookupSlices: [],
      };
    }
    return {
      questionType: 'general_or_off_topic',
      questionSubtype: 'broad_open_ended',
      flowRoute: 'life_reading_targeted',
      selectedTechniques: ['general.promise', 'general.dasha', 'general.transit'],
      lookupSlices: [],
    };
  }

  // 8. Scoped life questions (decision / timing / present / relationship)
  const techniques = new Set<RoutableChatTechnique>(['general.promise', 'general.dasha']);
  const hVal = cls.slots.horizon?.value;
  const isShortHorizon = hVal === 'now' || hVal === '3m' || hVal === '6m';
  if (cls.bucket !== 'time_window_outlook') techniques.add('general.varga_dynamics');
  if (hVal !== 'life') techniques.add('general.transit');
  if (isShortHorizon || hVal === '1y' || hVal === undefined) techniques.add('general.annual');
  if (cls.bucket === 'spirituality_direction' || /nakshatra|karma/i.test(question)) techniques.add('general.nakshatra');
  if (cls.bucket === 'money_wealth' || cls.bucket === 'business') techniques.add('general.strength_yoga');
  if (cls.slots.subject_person && cls.slots.subject_person.value !== 'me') techniques.add('general.person');

  if (isExplicitDecision || cls.questionKind === 'yes_no' || cls.questionKind === 'compare') {
    techniques.add('general.prashna');
    return {
      questionType: 'life_decision_guidance',
      questionSubtype: cls.subBucket ?? `${cls.bucket}_decision`,
      flowRoute: isShortHorizon && cls.questionKind === 'yes_no' ? 'life_reading_fast' : 'life_reading_targeted',
      selectedTechniques: [...techniques],
      lookupSlices: [],
    };
  }
  if (cls.questionKind === 'timing' || timeDirection === 'future' || isExplicitFuture) {
    return {
      questionType: 'life_future_timing',
      questionSubtype: cls.subBucket ?? `${cls.bucket}_timing`,
      flowRoute: 'life_reading_targeted',
      selectedTechniques: [...techniques],
      lookupSlices: [],
    };
  }
  if (cls.bucket === 'love_relationships' || cls.bucket === 'marriage') {
    return {
      questionType: 'relationship_compatibility',
      questionSubtype: cls.subBucket ?? cls.bucket,
      flowRoute: 'life_reading_targeted',
      selectedTechniques: [...techniques],
      lookupSlices: [],
    };
  }
  return {
    questionType: 'life_present_situation',
    questionSubtype: cls.subBucket ?? cls.bucket,
    flowRoute: 'life_reading_targeted',
    selectedTechniques: [...techniques],
    lookupSlices: [],
  };
}

/** Utility mapping from bucket id to human-readable default subtype. */
export function defaultSubtypeForBucket(bucket: BucketId): string {
  return bucket === 'unknown' ? 'broad_open_ended' : bucket;
}
