import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { extractChartLookupSlice } from '../../../src/reading/chartLookup/extractor.js';
import { runCheapLookup } from '../../../src/reading/chartLookup/runLookup.js';
import { runReading } from '../../../src/reading/run.js';
import { setBedrockClientForTests } from '../../../src/reading/llm/bedrock.js';
import { loadG1Dossier, loadG1Transits } from '../../helpers/readingFixtures.js';
import type { DigestView } from '../../../src/reading/digest/types.js';

describe('Clarify v2 — Dedicated Cheap Technical Chart & Utility Flows (Zero Oracle/Personalizer Burn)', () => {
  const prevLookupModel = process.env.READING_MODEL_CHART_LOOKUP;

  afterEach(() => {
    if (prevLookupModel === undefined) delete process.env.READING_MODEL_CHART_LOOKUP;
    else process.env.READING_MODEL_CHART_LOOKUP = prevLookupModel;
    setBedrockClientForTests(null);
  });

  it('extracts ONLY requested stored slices with zero Node astrology math', () => {
    const dossier = loadG1Dossier();
    const transits = loadG1Transits();
    const fakeDigest = {
      kundliId: 'k-g1',
      status: 'ready',
      version: '2',
      builtAt: '2026-12-30',
      house: (v: string, h: number) => (v === 'D1' && h === 1 ? { varga: 'D1', house: 1, sign: 'Capricorn', lord: 'Sa', lordHouse: 9, lordSign: 'Virgo', lordDignity: 'friendly', coLord: null, occupants: [], aspectedGraha: [], aspectedRasi: [], argala: null, sav: 30, class: ['kendra'], cuspStar: null, arudha: null } : null),
      houses: () => [{ varga: 'D1', house: 1, sign: 'Capricorn', lord: 'Sa', lordHouse: 9, lordSign: 'Virgo', lordDignity: 'friendly', coLord: null, occupants: [], aspectedGraha: [], aspectedRasi: [], argala: null, sav: 30, class: ['kendra'], cuspStar: null, arudha: null }],
      planet: () => null,
      planets: (v: string) =>
        v === 'D1'
          ? [{ varga: 'D1', planet: 'Su', sign: 'Taurus', house: 5, degree: 12.4, star: 'Rohini', pada: 1, starLord: 'Mo', dignity: 'friendly', retro: false, combust: false }]
          : [],
      vargas: () => ['D1', 'D9'],
      yogas: () => [],
      points: () => [{ id: 'AK', varga: 'D1', planet: 'Sa', sign: 'Virgo', house: 9, lord: 'Me', lordHouse: 5 }],
      annual: () => [],
      star: () => ({ moonStar: 'Pushya', moonStarLord: 'Sa', lagnaStar: 'Shravana', taras: [], gandanta: [] }),
      sourceOf: () => [],
    } as unknown as DigestView;

    const d1Only = extractChartLookupSlice({
      slices: ['d1_planets', 'jaimini_points'],
      asOf: '2026-12-30',
      digest: fakeDigest,
      dossier,
      transits,
    });
    expect(d1Only.slicesIncluded).toEqual(['d1_planets', 'jaimini_points']);
    expect(d1Only.data.d1_planets).toBeDefined();
    expect(d1Only.data.jaimini_points).toBeDefined();
    // Must NOT pull unrelated heavy transit or annual slices!
    expect(d1Only.data.transits_current).toBeUndefined();
    expect(d1Only.data.annual_tp).toBeUndefined();
  });

  it('answers "what is today\'s date?" purely in code ($0.00, 0 LLM calls, no Oracle/Personalizer)', async () => {
    const deltas: string[] = [];
    const res = await runCheapLookup({
      mode: 'utility_panchang_lane',
      question: "Hey, what is today's date according to you?",
      userId: 'u-date',
      asOf: '2026-12-30',
      slices: ['today_date'],
      onDelta: (d) => deltas.push(d),
    });
    expect(res.model).toBe('code:server_clock');
    expect(res.usage).toHaveLength(0);
    expect(res.answerText).toContain('2026-12-30');
    expect(deltas.join('')).toContain('2026-12-30');
  });

  it('dispatches technical_chart_lane in runReading() via cheap lookup WITHOUT invoking Oracle or dossier specialists', async () => {
    const send = vi.fn().mockResolvedValueOnce({
      output: {
        message: {
          role: 'assistant',
          content: [{ text: 'In your D1 birth chart, your Lagna is Capricorn and planets are placed per your stored chart data.' }],
        },
      },
      usage: { inputTokens: 420, outputTokens: 45, totalTokens: 465 },
    });
    process.env.READING_MODEL_CHART_LOOKUP = 'bedrock:google.gemma-3-27b-it';
    setBedrockClientForTests({ send });

    const dossier = loadG1Dossier();
    const transits = loadG1Transits();
    const prisma = {
      systemPrompt: { findMany: async () => [], findFirst: async () => null },
      agentRun: { create: async () => ({ id: 'ar-lookup' }) },
    } as unknown as PrismaClient;

    const result = await runReading(prisma, 'u-g1', 'Hey, tell me my D1 chart, what planets are there?', {
      asOf: '2026-12-30',
      flow: 'oracle',
      dataLoader: async () => ({
        source: 'fixture',
        kundliId: 'k-g1',
        dossier,
        dossierHash: 'h1',
        factsVersion: 1,
        transits,
        transitSnapshotId: 't1',
        staleDossier: false,
        timings: { dossierMs: 1, transitsMs: 1, dossierCache: 'hit', transitsCache: 'hit' },
        notes: [],
      }),
    });

    expect(result.record.flow).toBe('technical_chart_lane');
    expect(result.record.intent.analyticsQuestionType).toBe('technical_chart_lookup');
    expect(result.record.intent.flowRoute).toBe('technical_chart_lane');
    expect(result.record.models.chart_lookup).toBe('bedrock:google.gemma-3-27b-it');
    expect(result.answerText).toContain('D1 birth chart');
    expect(result.answerText).not.toMatch(/cannot reveal that information/i);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
