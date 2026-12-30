/**
 * Child Card Clarify Agent (`reading.clarify.card` / `card.clarify`, inherits Parent Clarify primitives).
 *
 * Scoped strictly to Dashboard Card Chat (`Self`, `Love`, `Work`, docs/reading-engine/85 §4 step 2).
 * Unlike the Parent General Reading Clarify Router (`reading.clarify` / `general.clarify`), Card Clarify never
 * switches multi-agent General Reading flows because the card already fixes the board, life area, and period on screen.
 * It asks only for missing card-unknowable facts (sibling rank, adult child age 18+, or current location) and inherits
 * Parent `detectUrgency` and one-click `skipAll` entire-set bypass.
 *
 * Selection and wording only: nothing astrological is computed here.
 */
import type { BucketId } from '../buckets/taxonomy.js';
import { BUCKETS } from '../buckets/taxonomy.js';
import type { ClarifyCardRef, ClarifyState } from '../clarify/machine.js';
import type { ClarifySeed } from '../clarify/service.js';
import type { CardChatBoard, ResolvedCard } from './types.js';

export const CARD_CLARIFY_AGENT_ID = 'reading.clarify.card' as const;
export const CARD_CLARIFY_TECHNIQUE_ID = 'card.clarify' as const;
export const CARD_CLARIFY_SOURCE = 'card_chat' as const;

/** the life areas a board's cards speak for, the default first (the question's own area wins when it is one of them) */
export const CARD_BOARD_BUCKETS: Record<CardChatBoard, readonly BucketId[]> = {
  self: ['time_window_outlook', 'health_windows', 'spirituality_direction', 'education', 'money_wealth', 'property_vehicles', 'foreign_legal'],
  love: ['love_relationships', 'marriage'],
  work: ['career_job', 'business', 'education', 'money_wealth'],
};

/** The seed of a card's first question: its board's areas, the period on screen (or the card's whole range), the card. */
export function cardClarifySeed(card: ResolvedCard, o: { turnId: string; newThread: boolean }): ClarifySeed {
  const buckets = CARD_BOARD_BUCKETS[card.board];
  const cardChat: ClarifyCardRef = {
    board: card.board,
    id: card.id,
    from: card.period?.from ?? null,
    to: card.period?.to ?? null,
    turnId: o.turnId,
    newThread: o.newThread,
  };
  // the period on screen is known even when it lies in the past (a "looking back" period); no period = the whole card
  const horizon = card.period
    ? { value: { from: card.period.from, to: card.period.to }, text: card.period.label }
    : { value: BUCKETS[buckets[0]!].defaultHorizon, text: `the whole ${card.title} card` };
  return { buckets, horizon, subBucket: { value: `card:${card.id}`, text: card.title }, cardChat };
}

/**
 * What the person settled with the clarifier, one line each, for the answer's prompt ("Which brother? → Elder brother").
 * `dropPlaces` (READING_PERSON_GATE on, doc 13 §2.4): the answer to "where do you live now" is left out (no place goes to
 * the model).
 */
export function clarifiedLines(s: Pick<ClarifyState, 'turns'>, opts: { dropPlaces?: boolean } = {}): string[] {
  const out: string[] = [];
  for (const t of s.turns) {
    if (!t.answer) continue;
    if (opts.dropPlaces && t.ask.criterion === 'location') continue;
    const chip = t.ask.chips.find((c) => c.value === t.answer!.value);
    out.push(`${t.ask.question} → ${chip?.label ?? t.answer.value}`);
  }
  return out;
}
