import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildPersonalTimingPack } from '../../../../src/reading/happyHours/timingPack.js';
import { verifyCopilotReply } from '../../../../src/reading/happyHours/verifier.js';
import type { CopilotRawResponse, ToolCallRecord } from '../../../../src/reading/happyHours/types.js';
import type { DayRow, PersonalDay } from '../../../../src/reading/luckyTimes/windows.js';

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('evals/fixtures/day-tables/sanjose/2026-11.json'), 'utf8'),
) as { days: DayRow[] };

const nov09 = fixture.days.find((d) => d.date === '2026-11-09')!; // Rahu Kaal 08:01..09:18 (481..558), Yamaganda 10:34..11:51 (634..711), clear Abhijit 11:52..12:11 (712..731)
const nov03 = fixture.days.find((d) => d.date === '2026-11-03')!; // Vishti Bhadra day

function baseCtx(overrides?: {
  allowedClocks?: string[];
  allowedDates?: string[];
  personalByDate?: Record<string, PersonalDay>;
}) {
  const toolRecords: ToolCallRecord[] = [
    {
      tool: 'get_day',
      args: { date: '2026-11-09' },
      allowedClocks: overrides?.allowedClocks ?? ['11:52 am', '12:11 pm', '11:30 am', '12:12 pm', '8:02 am', '9:18 am'],
      allowedDates: overrides?.allowedDates ?? ['2026-11-09'],
      result: {},
    },
  ];
  const dayRowsByDate = new Map<string, { row: DayRow; personal?: PersonalDay }>([
    ['2026-11-09', { row: nov09, personal: overrides?.personalByDate?.['2026-11-09'] }],
    ['2026-11-03', { row: nov03, personal: overrides?.personalByDate?.['2026-11-03'] }],
  ]);
  return { toolRecords, dayRowsByDate };
}

describe('Hard Temporal & Restraint Verifier (verifier.ts)', () => {
  it('accepts a valid reply citing verbatim tool clocks, dates, and clear windows', () => {
    const raw: CopilotRawResponse = {
      mode: 'answer',
      say: 'On 2026-11-09, Abhijit Muhurta runs 11:52 am to 12:11 pm, clear of Rahu Kaal (8:02 am to 9:18 am).',
      card: {
        kind: 'timing',
        title: 'Best window to begin',
        rows: [
          {
            label: 'Abhijit Muhurta',
            date: '2026-11-09',
            from: 712,
            to: 731,
            timeText: '11:52 am to 12:11 pm',
            shubh: true,
          },
        ],
      },
      why: [
        {
          name: 'Abhijit Muhurta',
          detail: 'Centred on local noon and clear of Rahu Kaal.',
          source: 'Muhurta Chintamani, ch. 1',
        },
      ],
      rememberOffer: {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        from: 712,
        to: 731,
        windowName: 'Abhijit Muhurta',
      },
    };
    const res = verifyCopilotReply(raw, baseCtx());
    expect(res.ok).toBe(true);
    expect(res.violations).toEqual([]);
    expect(res.sanitized?.say).toContain('11:52 am');
    expect(res.sanitized?.rememberOffer?.date).toBe('2026-11-09');
  });

  it('rejects hallucinated clock times not returned by tools', () => {
    const raw: CopilotRawResponse = {
      mode: 'answer',
      say: 'Begin at 2:17 pm to 3:49 pm for best results.',
    };
    const res = verifyCopilotReply(raw, baseCtx());
    expect(res.ok).toBe(false);
    expect(res.violations.length).toBeGreaterThan(0);
  });

  it('rejects hallucinated dates not present in allowedDates', () => {
    const raw: CopilotRawResponse = {
      mode: 'answer',
      say: 'Wait until 2026-12-31 for Abhijit Muhurta at 11:30 am.',
    };
    const res = verifyCopilotReply(raw, baseCtx());
    expect(res.ok).toBe(false);
    expect(res.violations.length).toBeGreaterThan(0);
  });

  it('rejects card rows or rememberOffer overlapping Rahu Kaal, Bhadra, or Chandrashtama', () => {
    // 1. Rahu Kaal overlap (8:01..9:18 am = 481..558)
    const rahuOverlap: CopilotRawResponse = {
      mode: 'answer',
      say: 'Try 8:02 am to 9:18 am.',
      card: {
        kind: 'timing',
        title: 'Window',
        rows: [
          {
            label: 'Morning',
            date: '2026-11-09',
            from: 490,
            to: 540,
            timeText: '8:02 am to 9:18 am',
            shubh: true,
          },
        ],
      },
    };
    expect(verifyCopilotReply(rahuOverlap, baseCtx()).ok).toBe(false);

    // 2. Bhadra overlap on 2026-11-03
    const bhadraOverlap: CopilotRawResponse = {
      mode: 'answer',
      say: 'Try 11:30 am to 12:12 pm on 2026-11-03.',
      rememberOffer: {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-03',
        from: 691,
        to: 731,
        windowName: 'Abhijit Muhurta',
      },
    };
    expect(
      verifyCopilotReply(
        bhadraOverlap,
        baseCtx({ allowedDates: ['2026-11-03', '2026-11-09'] }),
      ).ok,
    ).toBe(false);

    // 3. Chandrashtama overlap on 2026-11-09
    const chandraOffer: CopilotRawResponse = {
      mode: 'answer',
      say: 'Abhijit Muhurta is 11:30 am to 12:12 pm.',
      rememberOffer: {
        act: 'work.sign_contract',
        actLabel: 'Sign a contract',
        date: '2026-11-09',
        from: 691,
        to: 731,
        windowName: 'Abhijit Muhurta',
      },
    };
    expect(
      verifyCopilotReply(
        chandraOffer,
        baseCtx({
          personalByDate: {
            '2026-11-09': { chandra_bala: { house_from_moon: 8, good: false } },
          },
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects percentage/numerical scores and weather metaphors', () => {
    const pctReply: CopilotRawResponse = {
      mode: 'answer',
      say: 'Today scores 85% and 8/10 for signing at 11:30 am.',
    };
    expect(verifyCopilotReply(pctReply, baseCtx()).ok).toBe(false);

    const weatherReply: CopilotRawResponse = {
      mode: 'answer',
      say: 'A sunny forecast with clear climate and zero storms at 11:30 am.',
    };
    expect(verifyCopilotReply(weatherReply, baseCtx()).ok).toBe(false);
  });

  it('never leaks internal engine names (Radha, pyjhora, jhora, aiastra_radha)', () => {
    const leaked: CopilotRawResponse = {
      mode: 'answer',
      say: 'According to Radha and pyjhora, Abhijit is 11:30 am to 12:12 pm.',
      why: [{ name: 'Jhora table', detail: 'From aiastra_radha', source: 'pyjhora' }],
    };
    const res = verifyCopilotReply(leaked, baseCtx());
    if (res.ok) {
      const serialized = JSON.stringify(res.sanitized).toLowerCase();
      expect(serialized).not.toMatch(/\b(radha|pyjhora|jhora|aiastra_radha)\b/);
    } else {
      expect(res.violations.length).toBeGreaterThan(0);
    }
  });

  it('rejects more than 1 question back or more than 5 card rows', () => {
    const twoQuestions: CopilotRawResponse = {
      mode: 'answer',
      say: 'Would you like morning? Or would you prefer evening?',
      ask: { question: 'Which day?', chips: ['Today', 'Tomorrow'] },
    };
    expect(verifyCopilotReply(twoQuestions, baseCtx()).ok).toBe(false);

    const sixRows: CopilotRawResponse = {
      mode: 'answer',
      say: 'Here are six options on 2026-11-09.',
      card: {
        kind: 'shortlist',
        title: 'Six days',
        rows: Array.from({ length: 6 }, (_, i) => ({
          label: `Option ${i + 1}`,
          timeText: '11:30 am to 12:12 pm',
          shubh: true,
        })),
      },
    };
    expect(verifyCopilotReply(sixRows, baseCtx()).ok).toBe(false);
  });

  it('buildPersonalTimingPack strips all PII and pads stablePrefix to >= 1,024 tokens', () => {
    const days = fixture.days.slice(0, 14).map((row) => ({
      date: row.date,
      row,
      personal: {
        tara: { name: 'Sampat', good: true },
        chandra_bala: { house_from_moon: 3, good: true },
      } satisfies PersonalDay,
    }));

    const pack = buildPersonalTimingPack({
      userId: 'usr_secret_999',
      kundliId: 'knd_secret_888',
      placeLabel: 'Near San Jose',
      tzName: 'America/Los_Angeles',
      today: '2026-11-09',
      days,
      dasha: { lords: ['Jupiter', 'Mercury'], line: 'Guru Mahadasha · Budha Antardasha' },
      birthTimeCertainty: 'approximate',
      facts: {
        'work.status': 'between_jobs',
        'self.focus': 'career,travel',
        'place.current': 'San Jose',
      },
      declinedTopics: ['health', 'exact_amount'],
      picks: ['work.sign_contract', 'work.interview'],
      pastOutcomes: ['2026-11-02: Abhijit Muhurta (work.sign_contract) -> well'],
    });

    expect(pack.estimatedPrefixTokens).toBeGreaterThanOrEqual(1024);
    expect(pack.stablePrefix.length).toBeGreaterThanOrEqual(3600);
    expect(pack.prefixHash).toMatch(/^[a-f0-9]{16,}$/i);
    expect(pack.daysCovered).toBe(14);

    // Zero PII leakage
    expect(pack.stablePrefix).not.toContain('usr_secret_999');
    expect(pack.stablePrefix).not.toContain('37.341');
    expect(pack.stablePrefix).not.toContain('-121.894');
    expect(pack.stablePrefix).not.toMatch(/\b(radha|pyjhora|jhora)\b/i);
  });
});
