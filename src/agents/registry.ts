/**
 * The agent registry and run log (docs/reading-engine/49 §4.1). Every agent, whether it calls a model, pulls from the
 * engine or is plain code, has one row in `agent_registry` (module, sub-module, model, price per 1M tokens) and one row
 * in `agent_runs` per run (who it ran for, the task, start, end, tokens, estimated cost). The admin module reads both.
 *
 * Writing a run never breaks the request: a failed insert is logged once and swallowed.
 */
import type { PrismaClient } from '@prisma/client';
import { getHappyHoursAiModel, getSelfPersonalizerModel } from '../config/env.js';
import { chartLookupModelConfig, clarifyModelConfig } from '../reading/llm/bedrock.js';
import { modelFor, PRICE_TABLE_VERSION, priceFor, usageCostUsd, type ModelRole } from '../reading/llm/models.js';
import { techniqueById } from '../techniques/catalog.js';
import { categoryOfSubject } from '../techniques/categories.js';
import { changedSeedRows, releaseAfter, runSeedInBackground, SEED_RETRY_AFTER_MS, seedHash, writeSeed, type BackgroundSeedOptions, type RawSeedClient } from '../lib/registrySeed.js';

export type AgentKind = 'engine_pull' | 'code' | 'llm';

export interface AgentDef {
  id: string;
  title: string;
  kind: AgentKind;
  module: string;
  subModule?: string;
  description: string;
  /** llm agents: the model role whose env-driven model id is current (src/reading/llm/models.ts) */
  role?: ModelRole;
  /** engine_pull agents: the engine type it calls */
  engineType?: string;
  /** llm agents that do not run on a reading role's model (clarify runs on Bedrock): the provider and the current model */
  provider?: 'gemini' | 'bedrock';
  currentModel?: () => string;
}

/** The reading roles (doc 41) are registered so their model and price show beside the new agents. */
const READING_ROLES: Array<{ role: ModelRole; title: string; description: string }> = [
  { role: 'intake', title: 'Intake', description: 'Reads the question into an intent before any reader runs' },
  { role: 'specialist', title: 'Specialist reader', description: 'Graph-flow specialist over one slice of the chart' },
  { role: 'synth', title: 'Synthesizer', description: 'Writes the answer from the specialists' },
  { role: 'fast', title: 'Fast path', description: 'Short answers without the full graph' },
  { role: 'reader', title: 'Oracle reader', description: 'Narrow reader over stored tables (doc 39)' },
  { role: 'oracle', title: 'Oracle', description: 'Assembles the reading from the readers (doc 39)' },
  { role: 'validator', title: 'Validator', description: 'Checks the Oracle against the readers (doc 39)' },
];

/**
 * The General Reading's graph analysts (trace.ts GRAPH_ANALYSTS), each its own agent so its spans join the registry
 * (docs/admin/03 §4.1). They run on the specialist model.
 */
const GRAPH_ANALYSTS: Array<{ name: string; title: string; description: string }> = [
  { name: 'promise', title: 'Promise analyst', description: 'Reads the natal promise of the subject: base, frame, detail, vargas, arudhas' },
  { name: 'dasha', title: 'Dasha analyst', description: 'Reads the Vimshottari periods in the horizon and their lords in the frame vargas' },
  { name: 'transit', title: 'Transit analyst', description: 'Reads the selected transit rows and natal-degree contacts in the horizon' },
  { name: 'nakshatra', title: 'Nakshatra analyst', description: 'Reads the stars of the frame planets, the running lords and the transits' },
  { name: 'annual', title: 'Annual chart analyst', description: 'Reads the Tithi Pravesha year chart whose return moment has passed (tp_start ≤ today < tp_end) and its year dasha when the graph has it' },
  { name: 'prashna', title: 'Question chart analyst', description: 'Reads the chart of the question moment when the graph has it' },
];

/**
 * The deterministic readers of the General Reading over the digest (src/reading/codeReaders/readers.ts; doc 53 §4.4
 * step 5): code, no model. Their spans are `code:<name>` (trace.ts).
 */
const CODE_READERS: Array<{ name: string; title: string; description: string }> = [
  { name: 'varga_dynamics', title: 'Divisional chart agreement', description: "Compares the frame house lords' dignity and the occupants of D1 with the frame's vargas, from the digest; no model" },
  { name: 'strength_yoga', title: 'Strength and yoga reader', description: "Lists the present yogas and doshas touching the frame, the SAV of the frame houses and the shadbala of the frame lords, from the digest; no model" },
  { name: 'jaimini', title: 'Jaimini reader', description: "Places the chara karakas and arudhas of the frame by house class and reads the argala on the frame houses, from the digest; no model" },
  { name: 'person', title: 'Person reader', description: "Reads the person's house in D1 and the relationship varga and the karaka's card, from the digest; no model" },
];

export const AGENTS: AgentDef[] = [
  ...READING_ROLES.map((r) => ({ id: `reading.${r.role}`, title: r.title, kind: 'llm' as const, module: 'reading', subModule: r.role, description: r.description, role: r.role })),
  ...GRAPH_ANALYSTS.map((a) => ({ id: `reading.analyst.${a.name}`, title: a.title, kind: 'llm' as const, module: 'reading', subModule: 'analyst', description: a.description, role: 'specialist' as const })),
  ...CODE_READERS.map((a) => ({ id: `reading.code.${a.name}`, title: a.title, kind: 'code' as const, module: 'reading', subModule: 'code_reader', description: a.description })),
  {
    id: 'reading.clarify',
    title: 'Clarify (General Reading Parent Router)',
    kind: 'llm',
    module: 'reading',
    subModule: 'clarify',
    description: 'Parent General Reading silent-first Vedic router, question typer, multi-agent flow switcher, and optional reflective concierge (clarify/planner.ts)',
    provider: 'gemini',
    currentModel: () => {
      const cfg = clarifyModelConfig();
      return cfg.provider === 'gemini' ? cfg.model : `bedrock:${cfg.model}`;
    },
  },
  {
    id: 'reading.clarify.card',
    title: 'Card Clarify (Dashboard Child)',
    kind: 'code',
    module: 'reading',
    subModule: 'card_clarify',
    description: 'Child Card Clarify agent for Self/Love/Work board cards inheriting Parent urgency, skipAll, and child_age gates (cardChat/clarify.ts)',
  },
  {
    id: 'reading.chart_lookup',
    title: 'Technical Chart Lookup Responder',
    kind: 'llm',
    module: 'reading',
    subModule: 'chart_lookup',
    description: 'Ultra-cheap technical Vedic chart lookup formatter over stored Radha digest/dossier slices; bypasses frontier Oracle & Personalizer (chartLookup/runLookup.ts)',
    provider: 'gemini',
    currentModel: () => {
      const cfg = chartLookupModelConfig();
      return cfg.provider === 'gemini' ? cfg.model : `bedrock:${cfg.model}`;
    },
  },
  {
    id: 'reading.utility_responder',
    title: 'Utility & Panchang Quick Responder',
    kind: 'llm',
    module: 'reading',
    subModule: 'utility_responder',
    description: 'Ultra-cheap date, Panchang, and Vedic glossary responder bypassing Oracle & Personalizer (chartLookup/runLookup.ts)',
    provider: 'gemini',
    currentModel: () => {
      const cfg = chartLookupModelConfig();
      return cfg.provider === 'gemini' ? cfg.model : `bedrock:${cfg.model}`;
    },
  },
  {
    id: 'reading.clarify_monitor',
    title: 'Clarify counterfactual monitor',
    kind: 'code',
    module: 'reading',
    subModule: 'clarify_monitor',
    description: 'Evaluates post-reading Clarify counterfactuals (ask-right, phrasing, handoff, would-asking-have-helped) deterministically (clarify/monitor.ts)',
  },
  {
    id: 'reading.step',
    title: 'Reading step',
    kind: 'code',
    module: 'reading',
    subModule: 'step',
    description: 'Any other stage of a reading (pack building, joins, journal): code, no model',
  },
  {
    id: 'lucky.day_tables',
    title: 'Day tables puller',
    kind: 'engine_pull',
    module: 'lucky_times',
    subModule: 'data',
    engineType: 'muhurta',
    description: 'Pulls the shared per-place day table (panchang, kalams, horas, muhurtas) for missing days in the range',
  },
  {
    id: 'lucky.day_overlay',
    title: 'Personal day overlay puller',
    kind: 'engine_pull',
    module: 'lucky_times',
    subModule: 'personal',
    engineType: 'muhurta',
    description: "Pulls the person's tara and chandra bala per day for a month (one engine call with natal fields)",
  },
  {
    id: 'happy_hours.copilot',
    title: 'Happy Hours Muhurta Copilot',
    kind: 'llm',
    module: 'lucky_times',
    subModule: 'copilot',
    role: 'fast',
    provider: 'gemini',
    currentModel: () => getHappyHoursAiModel() || modelFor('fast'),
    description: 'Synthesizes compound and multi-day Muhurta replies over a PII-free PersonalTimingPack and deterministic tools.ts outputs, strictly gated by the Hard Temporal & Restraint Verifier',
  },
  {
    id: 'area.career_inputs',
    title: 'Career inputs loader',
    kind: 'engine_pull',
    module: 'area',
    subModule: 'career',
    engineType: 'transit_contacts',
    description: 'Loads the stored dashas and house table and pulls transit contacts for 24 months back to 24 ahead',
  },
  {
    id: 'area.career_map',
    title: 'Career map builder',
    kind: 'code',
    module: 'area',
    subModule: 'career',
    description: 'Builds the career map from the timeline grid: present tone, windows by sub-area, horizons, security, Looking back',
  },
  {
    id: 'digest.build',
    title: 'Kundli digest builder',
    kind: 'code',
    module: 'digest',
    subModule: 'build',
    description: 'Builds the kundli digest (house and planet cards per varga, yogas, points, annual charts, star profile) and the activation calendar from stored engine rows; no model',
  },
  {
    id: 'digest.annual_set',
    title: 'Annual set puller',
    kind: 'engine_pull',
    module: 'digest',
    subModule: 'annual',
    engineType: 'annual',
    description: 'Pulls the missing Tithi Pravesha and Varsha year charts (D1, D9, D10), year dashas and sahams for ten years back and ahead, a capped number per run',
  },
  {
    id: 'dasha.deep_pull',
    title: 'Deep dasha levels puller',
    kind: 'engine_pull',
    module: 'digest',
    subModule: 'activation',
    engineType: 'dasha',
    description: 'The dasha-deep worker Lambda: for a kundli in focus, pulls every dasha system to level 4 (DASHA_DEEP_MAX_LEVEL, up to 6) inside a window of −90 to +365 days and rewrites its deep activation rows (doc 67)',
  },
  {
    id: 'digest.activation',
    title: 'Activation calendar builder',
    kind: 'code',
    module: 'digest',
    subModule: 'activation',
    description: 'Writes one row per stored dasha period, birth to thirty years ahead, with the D1 houses it activates; runs inside the digest build',
  },
  {
    id: 'area.self_board',
    title: 'You board builder',
    kind: 'code',
    module: 'area',
    subModule: 'self',
    description: 'Builds the You board from the stored digest and activation calendar: supports, pressures with release dates, protections, windows ahead by sub-area, the year chart, tone, Looking back',
  },
  {
    id: 'self.reading_panel',
    title: 'You reading panel',
    kind: 'code',
    module: 'self',
    subModule: 'reading',
    description: 'Runs one panel technique of the You reading (self.reading.*) over the stored digest and activation calendar: shared slicers, word tables, chapter confirmation by other clocks (docs/reading-engine/58)',
  },
  {
    id: 'family.rasi',
    title: 'Rasi (D1) family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads the D1 house cards, planet cards, avasthas, dispositor/star-lord chains, points, yogas/doshas, and star profile to extract afflictions, malefics, graces, and what helps or delays the running Mahadasha promise',
  },
  {
    id: 'family.moon',
    title: 'Chart from the Moon family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads the natal chart from the Moon (Chandra Lagna): the Moon sign as the first house, each house read from it by the model from the listed signs (Node counts nothing), its lord, occupants and the arudhas; where the Moon view confirms or differs from the lagna view (docs/techniques/09 §3.1, §4)',
  },
  {
    id: 'family.star',
    title: 'Star (nakshatra) family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads each planet through its stored star, star lord, pada and star-lord chain; which planets deliver through which star lords; tara per planet is not stored yet and is never computed (docs/techniques/09 §3.1, §4)',
  },
  {
    id: 'family.varga',
    title: 'Divisional vargas (D2-D60) family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads the divisional chart matrix (D2..D60), vargottama flags, D9 karakamsa, D10 work charter, and D30 crisis layer to confirm or challenge D1 promises and Mahadasha delivery',
  },
  {
    id: 'family.dasha',
    title: 'Multi-clock dasha & fruition family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads the reading clock (L1-L3), confirming clocks (L1), and the 9x9 Antardasha-from-Mahadasha fruition matrix (6/8, 2/12, star-lord/dispositor links) to date delivery and delay windows',
  },
  {
    id: 'family.year',
    title: 'Annual return (Tithi Pravesha & Varshaphal) family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads the running Tithi Pravesha year (the one whose return moment has passed; before the return of this year the previous year is in force) with its year lord and year dasha, then the Varshaphala chart, muntha, sahams, Tajaka yogas and Mudda dasha as confirmation, to grade annual confirmation or friction against the running Mahadasha',
  },
  {
    id: 'family.sky',
    title: 'Slow sky transit & SAV family sub-agent',
    kind: 'llm',
    module: 'self',
    subModule: 'family',
    role: 'reader',
    description: 'Reads the stored slow-planet sky overlay (Saturn, Jupiter, Rahu, Ketu), Sade Sati, double-transit windows, and house SAV bindus to identify current transit triggers and holds',
  },
  {
    id: 'lineman.self',
    title: 'Self reading lineman agent',
    kind: 'llm',
    module: 'self',
    subModule: 'lineman',
    role: 'specialist',
    description: 'Lens lineman for a Self lens (docs/techniques/09 §3.1, revived): one call per lens with cards on the board over the natal prefix, the seven family findings, the clock sheets with their sentences, the gate statuses and the lens recipe; writes the lens thread (promise, period, year, star, trigger, each keyed and source-tagged) stored as reading.lens.thread for the card Oracle. Also the v1 Self board brief',
  },
  {
    id: 'self.reading_oracle',
    title: 'You reading oracle',
    kind: 'llm',
    module: 'self',
    subModule: 'reading',
    role: 'oracle',
    description: 'Synthesizes the You reading from the five family sub-agents (family.rasi, family.varga, family.dasha, family.year, family.sky), the Self Lineman (lineman.self), and the deterministic panel claims with Gemini cachedContents prefix caching (docs/reading-engine/58 §4.1, 63 §4.1)',
  },
  {
    id: 'self.sub',
    title: 'You board v2 sub-techniques',
    kind: 'code',
    module: 'self',
    subModule: 'v2',
    description:
      'Runs the ten shared You board v2 sub-techniques (self.sub.*: clock, periods, windows, promise, risk, mind, body and presence facts, year, profile) once per build over one build context, from the stored digest, activation and sky rows; no model (docs/reading-engine/66 §4.8 Layer 1)',
  },
  {
    id: 'self.oracle.v2',
    title: 'You board v2 Oracle',
    kind: 'llm',
    module: 'self',
    subModule: 'v2',
    role: 'oracle',
    description:
      'Reads the eleven You board v2 areas in three parallel calls over one cached natal prefix (the D1/divisional slice and the promise ledger), confirming or rejecting each risk-ledger row with evidence and naming up to three patterns; JSON by schema, validated against the input keys and the stored windows (docs/reading-engine/66 §4.1, §4.8)',
  },
  {
    id: 'self.oracle.v3',
    title: 'You board v3 Oracle',
    kind: 'llm',
    module: 'self',
    subModule: 'v3',
    role: 'oracle',
    description:
      'Writes the You board v3 cards span by span over the next twelve months in three parallel calls over the v2 natal prefix, with the year frame (spans, copied tones, clock agreement) as the suffix: per span get through or build, what it asks, the obstacle, the agreement; one dated confirm per card; JSON by schema (docs/reading-engine/68 §4.5, §4.8)',
  },
  {
    id: 'self.now',
    title: 'Now card',
    kind: 'llm',
    module: 'self',
    subModule: 'now',
    role: 'oracle',
    description:
      'Writes the Now card of the Self, Love and Work boards in one call from the periods running today in each clock (deepest level served) and today’s sky over the chart in D1-D60: a line, what today asks, one if-then step, when the chapter turns (docs/reading-engine/72)',
  },
  {
    id: 'self.card.oracle',
    title: 'Card Oracle',
    kind: 'llm',
    module: 'self',
    subModule: 'cards',
    role: 'oracle',
    description:
      'Writes one Self, Love or Work board card per call, as if it were the whole reading on its subject, over the shared cached prefix with the card brief, the titles of the cards the person chose, the year frame, the agreed ledger cells and dated rows of the card matters: every span answered, a dated claim only on a confirmed cell, build only on a confirmed or leaning light or mixed cell; one repair alone (docs/reading-engine/70 §4.1 Layer 4)',
  },
  {
    id: 'self.card.personalizer',
    title: 'Card Personalizer',
    kind: 'llm',
    module: 'self',
    subModule: 'cards',
    role: 'fast',
    description:
      'Turns one Self, Love or Work board card Oracle answer into the person card (line, per-span asks, obstacle and step, confirm question), chained to its Oracle call, with the v3 text checks and one repair (docs/reading-engine/70 §4.1 Layer 5)',
  },
  {
    id: 'card.chat',
    title: 'Card chat',
    kind: 'llm',
    module: 'self',
    subModule: 'cards',
    role: 'oracle',
    description:
      'Answers one question about one You, Love or Work card in plain prose, streamed, over the same cached prefix the card was read on (the common reader system prompt, natal.core, sky.window, year.tp, frame) with, uncached, the card-chat role, the card brief, the card as shown for the period on screen, its stored Oracle card, ledger cells and cited rows, the person facts and the last two exchanges; off-card questions get a pointer to the right card; one operation under READING_SPEND_CAP_USD (docs/reading-engine/85)',
  },
  {
    id: 'reading.clock',
    title: 'Clock reader',
    kind: 'llm',
    module: 'reading',
    subModule: 'clocks',
    role: 'oracle',
    description:
      'Reads one period clock of the chart (one call per clock, the Tithi Pravesha year as its own clock) over the shared cached prefix and only that clock slice, without seeing the other clocks: per span and per matter its rows touch, a tone, one sentence, a strength and evidence keys; tones checked against the engine polarity of the cited rows (docs/reading-engine/70 §4.1 Layer 2)',
  },
  {
    id: 'reading.concordance',
    title: 'Concordance writer',
    kind: 'llm',
    module: 'reading',
    subModule: 'clocks',
    role: 'oracle',
    description:
      'Writes the agreed ledger over the code count of the clock sheets: one settled sentence per confirmed or leaning cell, and per contested cell which clocks stand on each side and what each rests on; it cannot change a status or tone the count set or add a cell (docs/reading-engine/70 §4.1 Layer 3)',
  },
  {
    id: 'self.personalizer',
    title: 'You board v2 Personalizer',
    kind: 'llm',
    module: 'self',
    subModule: 'v2',
    provider: 'gemini',
    currentModel: () => getSelfPersonalizerModel(),
    description:
      'Writes the hero and one card per area for this person from the Oracle document and the profile pack (age band, stated gender or none, facts, confirms, mood), in plain second person with no chart term; every sentence cites an Oracle paragraph or key (docs/reading-engine/66 §4.1)',
  },
  {
    id: 'love.reading_panel',
    title: 'Love reading panel',
    kind: 'code',
    module: 'love',
    subModule: 'reading',
    description: 'Runs one panel technique of the Love reading (love.reading.*) over the stored digest and activation calendar: shared slicers, word tables, chapter confirmation by other clocks (docs/reading-engine/59)',
  },
  {
    id: 'lineman.love',
    title: 'Love reading lineman agent',
    kind: 'llm',
    module: 'love',
    subModule: 'lineman',
    role: 'specialist',
    description: 'Compiles the five shared family sub-agent findings, the eight deterministic Love panel claims, the whole-chart purview rules, and the person confirmed facts into a unified brief for the Love Oracle',
  },
  {
    id: 'love.reading_oracle',
    title: 'Love reading oracle',
    kind: 'llm',
    module: 'love',
    subModule: 'reading',
    role: 'oracle',
    description: 'Synthesizes the Love reading from the five shared family sub-agents (family.rasi, family.varga, family.dasha, family.year, family.sky), the Love Lineman (lineman.love), and the deterministic panel claims with Gemini cachedContents prefix caching (docs/reading-engine/59, 63)',
  },
  {
    id: 'work.reading_panel',
    title: 'Work reading panel',
    kind: 'code',
    module: 'work',
    subModule: 'reading',
    description: 'Runs one panel technique of the Work reading (work.reading.*) over the stored digest and activation calendar: shared slicers, word tables, chapter confirmation by other clocks (docs/reading-engine/59)',
  },
  {
    id: 'lineman.work',
    title: 'Work reading lineman agent',
    kind: 'llm',
    module: 'work',
    subModule: 'lineman',
    role: 'specialist',
    description: 'Compiles the five shared family sub-agent findings, the eight deterministic Work panel claims, the whole-chart purview rules, and the person confirmed facts into a unified brief for the Work Oracle',
  },
  {
    id: 'work.reading_oracle',
    title: 'Work reading oracle',
    kind: 'llm',
    module: 'work',
    subModule: 'reading',
    role: 'oracle',
    description: 'Synthesizes the Work reading from the five shared family sub-agents (family.rasi, family.varga, family.dasha, family.year, family.sky), the Work Lineman (lineman.work), and the deterministic panel claims with Gemini cachedContents prefix caching (docs/reading-engine/59, 63)',
  },
  {
    id: 'area.love_board',
    title: 'Love board builder',
    kind: 'code',
    module: 'area',
    subModule: 'love',
    description: 'Builds the Love board from the stored digest and activation calendar: supports, pressures with release dates, protections, windows ahead by sub-area, the year chart, tone, Looking back',
  },
  {
    id: 'life.dashboard',
    title: 'Life reading dashboard',
    kind: 'code',
    module: 'life',
    subModule: 'dashboard',
    description: 'Builds the life reading (doc 34, doc 55) from the stored digest and activation calendar: the promise scale per area, cross-system timing windows, the rule for now, and the remaining largest Mahadasha (10-18+ yrs) & Antardasha life charter',
  },
  {
    id: 'lucky.scenario_windows',
    title: 'Scenario windows builder',
    kind: 'code',
    module: 'lucky_times',
    subModule: 'scenarios',
    description: "Builds one scenario's calendar layer (best windows per day) from stored day rows; no model",
  },
  {
    id: 'research.self_dashboard_builder',
    title: 'Research Self Dashboard QA builder',
    kind: 'code',
    module: 'area',
    subModule: 'research_self',
    description: 'Hydrates synthetic age-bracket (18-60) and persona kundlis in research_* staging tables and builds the 12-house/10-varga Self Dashboard, Nov/Thanksgiving/Dec/New Year weekly & daily zoom-in, and 10-step technical trace; no model',
  },
  {
    id: 'research.love_dashboard_builder',
    title: 'Research Love Dashboard QA builder',
    kind: 'code',
    module: 'area',
    subModule: 'research_love',
    description: 'Hydrates synthetic age-bracket and persona kundlis in research_* staging tables and builds the 12-house/10-varga Love & Relationships Dashboard, Nov/Thanksgiving/Dec/New Year weekly & daily zoom-in, and 10-step technical trace; no model',
  },
  {
    id: 'research.work_dashboard_builder',
    title: 'Research Work Dashboard QA builder',
    kind: 'code',
    module: 'area',
    subModule: 'research_work',
    description: 'Hydrates synthetic age-bracket and persona kundlis in research_* staging tables and builds the 12-house/10-varga Work & Career Dashboard, Nov/Thanksgiving/Dec/New Year weekly & daily zoom-in, and 10-step technical trace; no model',
  },
  {
    id: 'research.technical_verifier',
    title: 'Independent Technical Verifier Agent',
    kind: 'code',
    module: 'area',
    subModule: 'research_verifier',
    description: 'Independently audits a hydrated Self Dashboard run against the stored digest, divisional vargas, multi-clock dashas, Ashtakavarga, Nakshatras, and SOUL.md governance across 8 classical dimensions; no model',
  },
  {
    id: 'career.blind_extractor',
    title: 'Blind Career Data Extractor',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Queries only the 9 allowed astronomical tables (with kundlis restricted to chart columns), performs the raw annual.tajaka bypass (GAP-1) and step=month double_transit join (GAP-6), and runs piece.guard.withhold_and_blind sanitization; no model',
  },
  {
    id: 'career.system_selector',
    title: 'Adaptive Career System Selector',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Evaluates B1 cusp guard & 3-Event BTR Quiz trigger, B2 dasha.applicable 9-system priority & L2 overlap, B3 Age-36 D9 maturity gate, B4 12-Lagna functional map, and B5 blind career archetype auto-router; no model',
  },
  {
    id: 'career.natal_architect',
    title: 'Blind Career Natal Architect',
    kind: 'llm',
    module: 'work',
    subModule: 'career_blind',
    role: 'reader',
    description: 'Synthesizes the 4-school D1/D9/D10 career architecture, 5-Reference Career Axis, Step 3a Neecha Bhanga checks, 5-System Avastha delivery multipliers, and Rule 0 multi-entity tracks from the sanitized natal bundle',
  },
  {
    id: 'career.dasha_charter',
    title: 'Career Dasha Charter Matrix Builder',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Computes the selectCharterMahadasha 5-Vector charter, 9x9 Antardasha fruition geometry, active L1-L4 multi-clock alignments with deep_to boundary honesty, and B7 Hurricane/Vitality flags; no model',
  },
  {
    id: 'career.annual_return',
    title: 'Career Annual Return & Tajaka Analyst',
    kind: 'llm',
    module: 'work',
    subModule: 'career_blind',
    role: 'reader',
    description: 'Reads runningTithiPravesha (TP), Dual-VP Solar Returns via raw annual.tajaka bypass, 36 Career Sahams with parity caveats, and Mudda x Patyayini annual dasha convergences',
  },
  {
    id: 'career.transit_calendar',
    title: 'Career Transit Calendar Builder',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Compiles daily 9-planet transits, step=month Double Transit joins, eclipses, slow stations, Me Rx spans, BB/K64M/KD22 hits, and +-3 deg Saham degree ignitions across the horizon; no model',
  },
  {
    id: 'career.convergence_scorer',
    title: 'Dual-Model Career Convergence Scorer',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Executes Model A (100-pt rubric, Rank 3 0.25..1.25x gate, 3-Method Gate, Rank 3 > Rank 5 override, tactical vetoes) and Model B (Tajaka 25/25/20/20/10 rubric + Radda/Manahoo/Bandhana vetoes) deterministically per bucket; no model',
  },
  {
    id: 'career.ensemble_arbiter',
    title: 'Career Stage 4.5 Ensemble Arbiter',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Fuses Model A and Model B per bucket (0.55/0.45 when VP Tajaka stored, 0.65/0.35 when VP Tajaka NOT STORED) into 6 exhaustive verdict states (TIER_S_PEAK, TIER_S_HOLD, DIVERGENT_*, ALIGNED_*) and strict Action Modes; no model',
  },
  {
    id: 'career.playbook_synth',
    title: 'Adaptive Career Playbook Synthesizer',
    kind: 'llm',
    module: 'work',
    subModule: 'career_blind',
    role: 'oracle',
    description: 'Assembles the canonical Mon-Sun weekly matrix (W01..W57/W53), day-level inflection drilldowns, 4-Tier Guna Behavioral Playbook, B7 Shelter-in-Place protocol, and UnifiedAdaptiveCareerOutput JSON/Markdown',
  },
  {
    id: 'career.blind_gate_verifier',
    title: 'Blind Career Gate 1 & 2 Verifier',
    kind: 'code',
    module: 'work',
    subModule: 'career_blind',
    description: 'Executes Gate 1 deterministic checks (G1-1..G1-7: schema, week continuity, bounds, coverage, withholding, BANNED_RE/FATALISM_RE, read-only blind isolation) and orchestrates Gate 2 empirical spot-checks (E1..E4); no model',
  },
];

export function agentById(id: string): AgentDef | undefined {
  return AGENTS.find((a) => a.id === id);
}

/** The registry row for a definition, with the model and price as of today. */
export function registryRow(a: AgentDef, on?: string) {
  const model = a.currentModel ? a.currentModel() : a.role ? modelFor(a.role) : a.kind === 'engine_pull' ? `engine:${a.engineType ?? ''}` : null;
  const price = a.kind === 'llm' && model ? priceFor(model, on) : undefined;
  return {
    id: a.id,
    title: a.title,
    kind: a.kind,
    module: a.module,
    sub_module: a.subModule ?? null,
    provider: a.kind === 'llm' ? (a.provider ?? 'gemini') : a.kind === 'engine_pull' ? 'engine' : 'none',
    model,
    price_in: price ? price.in : null,
    price_out: price ? price.out : null,
    price_cached: price ? price.cached : null,
    price_version: a.kind === 'llm' ? PRICE_TABLE_VERSION : null,
    description: a.description,
    enabled: true,
  };
}

let seeded = false;
let warned = false;

/** One statement for the whole seed (one round trip), so it finishes inside a Lambda cold start. */
const AGENT_SEED_SQL = `INSERT INTO agent_registry (id, title, kind, module, sub_module, provider, model, price_in, price_out, price_cached, price_version, description, enabled, updated_at)
  SELECT x.id, x.title, x.kind, x.module, x.sub_module, x.provider, x.model, x.price_in, x.price_out, x.price_cached, x.price_version, x.description, coalesce(x.enabled, true), now()
    FROM jsonb_to_recordset($1::jsonb) AS x(id text, title text, kind text, module text, sub_module text, provider text, model text,
         price_in numeric, price_out numeric, price_cached numeric, price_version text, description text, enabled boolean)
  ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, kind = EXCLUDED.kind, module = EXCLUDED.module, sub_module = EXCLUDED.sub_module,
    provider = EXCLUDED.provider, model = EXCLUDED.model, price_in = EXCLUDED.price_in, price_out = EXCLUDED.price_out,
    price_cached = EXCLUDED.price_cached, price_version = EXCLUDED.price_version, description = EXCLUDED.description,
    enabled = EXCLUDED.enabled, updated_at = now()`;

/** The ids whose seeded columns are new or differ from the definitions (a read; no lock). */
export const AGENT_DIFF_SQL = `SELECT x.id
    FROM jsonb_to_recordset($1::jsonb) AS x(id text, title text, kind text, module text, sub_module text, provider text, model text,
         price_in numeric, price_out numeric, price_cached numeric, price_version text, description text, enabled boolean)
    LEFT JOIN agent_registry a ON a.id = x.id
   WHERE a.id IS NULL
      OR (a.title, a.kind, a.module, a.sub_module, a.provider, a.model, a.price_in, a.price_out, a.price_cached, a.price_version, a.description, a.enabled)
         IS DISTINCT FROM
         (x.title, x.kind, x.module, x.sub_module, x.provider, x.model, x.price_in, x.price_out, x.price_cached, x.price_version, x.description, coalesce(x.enabled, true))`;

type RawCapable = RawSeedClient;

/** sha1 of the definitions this process last found in the table (checked or written): the same again is not re-read */
let seededHash: string | null = null;
let seedJob: Promise<number> | null = null;

/**
 * Upserts every definition into `agent_registry`. Idempotent; run in the background once per process (server boot after
 * the first response, or the first `withAgentRun`: `seedAgentRegistryInBackground`), awaited when a run's write finds its
 * agent row missing, and by scripts/write-techniques-doc.ts. This is how every agent gets its row, the new ones included:
 * there is no migration that inserts agent rows. With a real client it first reads which rows differ (AGENT_DIFF_SQL)
 * and writes only those, in one statement under a short lock_timeout; nothing differs, nothing is written. A client
 * without raw SQL (the test fakes) falls back to one upsert per row. Returns the definitions in force (AGENTS.length) or
 * 0 on failure. Logs once and never throws.
 */
export async function seedAgentRegistry(prisma: PrismaClient): Promise<number> {
  if (!prisma) return 0;
  const raw = (prisma as unknown as RawCapable).$executeRawUnsafe;
  if (typeof raw === 'function') {
    try {
      const rows = AGENTS.map((a) => registryRow(a));
      const payload = JSON.stringify(rows);
      const hash = seedHash(payload);
      if (seededHash === hash) {
        seeded = true;
        return AGENTS.length;
      }
      const changed = await changedSeedRows(prisma as unknown as RawCapable, AGENT_DIFF_SQL, payload);
      if (changed === null || changed.size > 0) {
        const write = changed === null ? payload : JSON.stringify(rows.filter((r) => changed.has(r.id)));
        await writeSeed(prisma as unknown as RawCapable, AGENT_SEED_SQL, write);
      }
      seededHash = hash;
      seeded = true;
      return AGENTS.length;
    } catch (e) {
      if (!warned) console.warn(`[agents] registry seed failed: ${(e as Error).message}`);
      warned = true;
      return 0;
    }
  }
  if (typeof (prisma as unknown as { agentRegistry?: { upsert?: unknown } }).agentRegistry?.upsert !== 'function') {
    return 0;
  }
  let n = 0;
  for (const a of AGENTS) {
    const row = registryRow(a);
    try {
      await prisma.agentRegistry.upsert({ where: { id: row.id }, create: row, update: { ...row, updated_at: new Date() } });
      n += 1;
    } catch (e) {
      if (!warned) console.warn(`[agents] registry seed failed: ${(e as Error).message}`);
      warned = true;
      return n;
    }
  }
  seeded = true;
  return n;
}

/**
 * The agent seed off the request path: once per process, after a short delay, with retries (src/lib/registrySeed.ts).
 * Every caller gets the same job; it never rejects.
 */
export function seedAgentRegistryInBackground(prisma: PrismaClient, opts: BackgroundSeedOptions = {}): Promise<number> {
  if (seeded) return Promise.resolve(AGENTS.length);
  seedJob ??= runSeedInBackground('agents', () => seedAgentRegistry(prisma), opts).then((n) => {
    if (!n) releaseAfter(SEED_RETRY_AFTER_MS, () => (seedJob = null));
    return n;
  });
  return seedJob;
}

/** One engine payload a run read (docs/admin/03 §4.1): its catalogue type, and the range or month it covered. */
export interface ChartUsed {
  type: string;
  variant?: string | null;
  calc_version?: string | null;
}

export interface RunContext {
  userId?: string | null;
  task: string;
  /** counts, ids, tones and scores only: never birth details, a name, a typed place or question text */
  input?: Record<string, unknown>;
  /** catalogue id (src/techniques/catalog.ts); category and board default from it */
  technique?: string;
  category?: string;
  board?: string;
  kundliId?: string | null;
  subject?: string | null;
  charts?: ChartUsed[];
  /**
   * When given, the `agent_runs` write is pushed here instead of awaited, so a chain of short code steps does not wait
   * one database round trip per step; the caller awaits the sink once at the end (the Self v2 sub-techniques, doc 66
   * replay: 9.1 s from a laptop). The write never throws.
   */
  logSink?: Array<Promise<unknown>>;
}

export interface RunUsage {
  model?: string;
  promptTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
  thoughtTokens?: number;
}

export interface RunResult<T> {
  value: T;
  output?: Record<string, unknown>;
  usage?: RunUsage;
  status?: 'ok' | 'cached' | 'skipped';
  /** charts known only once the run has read them; added to the context's */
  charts?: ChartUsed[];
}

/** Columns added by M29; a database without them gets the row without them. */
export const M29_AGENT_RUN_COLUMNS = ['technique_id', 'category', 'board', 'kundli_id', 'subject', 'charts_used'] as const;
const M29_RETRY_MS = 5 * 60_000;
let m29MissingUntil = 0;
const unknownTechniques = new Set<string>();

const isMissingColumn = (err: unknown): boolean => {
  const e = err as { code?: string; message?: string; meta?: { code?: string } } | null;
  if (e?.code === 'P2022' || e?.code === '42703' || e?.meta?.code === '42703') return true;
  const msg = e?.message ?? '';
  return /column .* does not exist/i.test(msg) || M29_AGENT_RUN_COLUMNS.some((c) => msg.includes(`Unknown argument \`${c}\``));
};

/**
 * The run's agent has no `agent_registry` row (`agent_runs_agent_fkey`): the seed did not reach this database, for example
 * a client whose raw SQL was swallowed (the replay's storage-dry proxy, doc 70 Phase 3 replay) or a seed that failed.
 */
export const isMissingAgentRow = (err: unknown): boolean => {
  const e = err as { code?: string; message?: string; meta?: { field_name?: string; constraint?: string } } | null;
  const where = `${e?.message ?? ''} ${e?.meta?.field_name ?? ''} ${e?.meta?.constraint ?? ''}`;
  return /agent_runs_agent_fkey/.test(where) || (e?.code === 'P2003' && /agent/i.test(where));
};

function chartsOf(...lists: Array<ChartUsed[] | undefined>): ChartUsed[] | null {
  const out: ChartUsed[] = [];
  const seen = new Set<string>();
  for (const l of lists) {
    for (const ch of l ?? []) {
      if (!ch || typeof ch.type !== 'string' || !ch.type) continue;
      const row: ChartUsed = { type: ch.type.slice(0, 80), ...(ch.variant != null ? { variant: String(ch.variant).slice(0, 80) } : {}), ...(ch.calc_version != null ? { calc_version: String(ch.calc_version).slice(0, 40) } : {}) };
      const key = `${row.type}|${row.variant ?? ''}|${row.calc_version ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(row);
    }
  }
  return out.length ? out : null;
}

/** The M29 tags of a run: technique, category and board (defaulted from the catalogue), kundli, subject, charts read. */
export function runTags(ctx: RunContext, resultCharts?: ChartUsed[]) {
  const t = ctx.technique ? techniqueById(ctx.technique) : undefined;
  if (ctx.technique && !t && !unknownTechniques.has(ctx.technique)) {
    unknownTechniques.add(ctx.technique);
    console.warn(`[agents] unknown technique ${ctx.technique}; the run is written with it as given`);
  }
  return {
    technique_id: ctx.technique ?? null,
    category: ctx.category ?? t?.category ?? (ctx.subject ? categoryOfSubject(ctx.subject) : null),
    board: ctx.board ?? t?.board ?? null,
    kundli_id: ctx.kundliId ?? null,
    subject: ctx.subject ?? null,
    charts_used: chartsOf(ctx.charts, resultCharts),
  };
}

/**
 * Runs `fn` as agent `agentId` and writes one `agent_runs` row with its timings, tokens and cost. Errors from `fn` are
 * logged as a failed run and rethrown; errors writing the row are swallowed.
 */
export async function withAgentRun<T>(prisma: PrismaClient, agentId: string, ctx: RunContext, fn: () => Promise<RunResult<T>>): Promise<T> {
  const def = agentById(agentId);
  if (!def) throw new Error(`unknown agent ${agentId}`);
  // the seed never runs on the request path: it is started in the background (a missing row is handled at the write)
  if (!seeded) void seedAgentRegistryInBackground(prisma);
  const started = new Date();
  let result: RunResult<T> | undefined;
  let error: unknown;
  try {
    result = await fn();
    return result.value;
  } catch (e) {
    error = e;
    throw e;
  } finally {
    if (!prisma || typeof (prisma as unknown as { agentRun?: { create?: unknown } }).agentRun?.create !== 'function') {
      // Test fakes without agentRun table skip run persistence cleanly.
    } else {
    const ended = new Date();
    const u = result?.usage ?? {};
    const model = u.model ?? registryRow(def).model ?? null;
    const tokens = {
      prompt_tokens: u.promptTokens ?? 0,
      cached_tokens: u.cachedTokens ?? 0,
      output_tokens: u.outputTokens ?? 0,
      thought_tokens: u.thoughtTokens ?? 0,
    };
    const cost =
      model && priceFor(model)
        ? usageCostUsd({ model, promptTokens: tokens.prompt_tokens, cachedTokens: tokens.cached_tokens, outputTokens: tokens.output_tokens, thoughtTokens: tokens.thought_tokens })
        : def.kind === 'llm'
          ? null
          : 0;
    const tags = runTags(ctx, result?.charts);
    const write = (withTags: boolean) =>
      prisma.agentRun.create({
        data: {
          agent_id: def.id,
          user_id: ctx.userId ?? null,
          module: def.module,
          sub_module: def.subModule ?? null,
          task: ctx.task.slice(0, 200),
          status: error ? 'failed' : (result?.status ?? 'ok'),
          error: error ? String((error as Error).message ?? error).slice(0, 500) : null,
          input_summary: (ctx.input ?? undefined) as object | undefined,
          output_summary: (result?.output ?? undefined) as object | undefined,
          model,
          started_at: started,
          ended_at: ended,
          ms: ended.getTime() - started.getTime(),
          ...tokens,
          est_cost_usd: cost,
          ...(withTags ? { ...tags, charts_used: (tags.charts_used ?? undefined) as object | undefined } : {}),
        },
      });
    const once = async () => {
      if (Date.now() < m29MissingUntil) await write(false);
      else {
        try {
          await write(true);
        } catch (e) {
          if (!isMissingColumn(e)) throw e;
          m29MissingUntil = Date.now() + M29_RETRY_MS;
          console.warn('[agents] run tag columns missing (migration M29 not applied); writing runs without them');
          await write(false);
        }
      }
    };
    const persist = async () => {
      try {
        try {
          await once();
        } catch (e) {
          // the agent's registry row is missing: seed again (idempotent upsert of every definition), then write once more
          if (!isMissingAgentRow(e)) throw e;
          // the table lost a row this process thought it had: read and write again, whatever the memo says
          seeded = false;
          seededHash = null;
          await seedAgentRegistry(prisma);
          await once();
        }
      } catch (e) {
        if (!warned) console.warn(`[agents] run log failed: ${(e as Error).message}`);
        warned = true;
      }
    };
    if (ctx.logSink) ctx.logSink.push(persist());
    else await persist();
    }
  }
}

/** tests */
export function resetAgentRegistryState(): void {
  seeded = false;
  warned = false;
  seededHash = null;
  seedJob = null;
  m29MissingUntil = 0;
  unknownTechniques.clear();
}
