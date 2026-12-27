/**
 * The order of a chart's preparation jobs (docs/techniques/11 rev 4 §4.3): job 0 the chart, 1 self, 2–4 love, work,
 * lucky (board slices), 5–12 the eight lens dashboards, all after job 0. PURE.
 */
import { describe, expect, it } from 'vitest';
import { PORTAL_DASHBOARDS } from '../../../../src/profile/facts.js';
import { LENS_IDS } from '../../../../src/reading/cards/routing.js';
import { CHART_JOB, PREP_JOBS, jobSpec } from '../../../../src/reading/prep/order.js';

describe('the job order', () => {
  it('job 0 is the chart, then every portal dashboard in menu order', () => {
    expect(PREP_JOBS.map((j) => j.dashboard)).toEqual([CHART_JOB, ...PORTAL_DASHBOARDS]);
    expect(PREP_JOBS.map((j) => j.seq)).toEqual(Array.from({ length: 13 }, (_, i) => i));
  });

  it('1 self; 2–4 love, work, lucky; 5–12 the eight lenses', () => {
    expect(PREP_JOBS.map((j) => j.kind)).toEqual(['chart', 'self', 'board', 'board', 'lucky', 'lens', 'lens', 'lens', 'lens', 'lens', 'lens', 'lens', 'lens']);
    expect(jobSpec('self')!.lenses).toEqual(['self.temperament', 'self.mind', 'self.purpose', 'self.body', 'self.chapter']);
    expect(jobSpec('dating')).toMatchObject({ sliceBoard: 'love', lenses: ['love.dating'] });
    expect(jobSpec('business')).toMatchObject({ sliceBoard: 'work', lenses: ['work.business'] });
    expect(jobSpec('lucky')).toMatchObject({ kind: 'lucky', sliceBoard: 'lucky', lenses: [] });
  });

  it('every lens is prepared exactly once', () => {
    expect(PREP_JOBS.flatMap((j) => j.lenses).sort()).toEqual([...LENS_IDS].sort());
  });

  it('jobs 1–12 all run after job 0 only, and are claimed in list order', () => {
    expect(PREP_JOBS[0]!.after).toEqual([]);
    for (const j of PREP_JOBS.slice(1)) expect(j.after).toEqual([CHART_JOB]);
    const byPriority = [...PREP_JOBS].sort((a, b) => a.priority - b.priority || a.seq - b.seq).map((j) => j.seq);
    expect(byPriority).toEqual(PREP_JOBS.map((j) => j.seq));
  });
});
