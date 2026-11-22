/**
 * The order of a chart's preparation jobs (docs/techniques/11 rev 4 §4.3): job 0 the chart (the shared work), then the
 * portal's dashboards in menu order (`PORTAL_DASHBOARDS`, src/profile/facts.ts): 1 self; 2–4 love, work, lucky (each
 * board's slice of engine rows, no model call); 5–12 the eight lens dashboards. Jobs 1–12 all become runnable when job 0
 * is done; the order is the order they are listed, claimed and shown in. PURE.
 */
import { PORTAL_DASHBOARDS } from '../../profile/facts.js';
import type { LensId } from '../cards/routing.js';

export type PrepDashboard = 'chart' | (typeof PORTAL_DASHBOARDS)[number];
export type PrepJobKind = 'chart' | 'self' | 'board' | 'lucky' | 'lens';
export type PrepPass = 'pass1';

export interface PrepJobSpec {
  seq: number;
  dashboard: PrepDashboard;
  kind: PrepJobKind;
  /** claimed lowest first, then by seq; a dashboard the person has open may be raised (§4.3 "Priority") */
  priority: number;
  /** the jobs that must be done before this one runs */
  after: readonly PrepDashboard[];
  /** the lens threads this job prepares (phase 3) */
  lenses: readonly LensId[];
  /** the board whose slice of engine rows this job stores or reads */
  sliceBoard: 'self' | 'love' | 'work' | 'lucky' | null;
}

export const PREP_PASS: PrepPass = 'pass1';
export const CHART_JOB: PrepDashboard = 'chart';

const SELF_LENSES: readonly LensId[] = ['self.temperament', 'self.mind', 'self.purpose', 'self.body', 'self.chapter'];
const LOVE_LENSES = new Set(['dating', 'marriage', 'friends', 'allies']);
const WORK_LENSES = new Set(['career_start', 'primary_job', 'hobby', 'business']);

function specOf(dashboard: (typeof PORTAL_DASHBOARDS)[number], seq: number): PrepJobSpec {
  const base = { seq, dashboard, priority: 100 + seq, after: [CHART_JOB] as const };
  if (dashboard === 'self') return { ...base, kind: 'self', lenses: SELF_LENSES, sliceBoard: 'self' };
  if (dashboard === 'love' || dashboard === 'work') return { ...base, kind: 'board', lenses: [], sliceBoard: dashboard };
  if (dashboard === 'lucky') return { ...base, kind: 'lucky', lenses: [], sliceBoard: 'lucky' };
  if (LOVE_LENSES.has(dashboard)) return { ...base, kind: 'lens', lenses: [`love.${dashboard}` as LensId], sliceBoard: 'love' };
  if (WORK_LENSES.has(dashboard)) return { ...base, kind: 'lens', lenses: [`work.${dashboard}` as LensId], sliceBoard: 'work' };
  throw new Error(`prep order: no job kind for dashboard ${dashboard}`);
}

/** The jobs of one pass, in order: job 0 the chart, then one per portal dashboard. */
export function prepJobs(): PrepJobSpec[] {
  return [
    { seq: 0, dashboard: CHART_JOB, kind: 'chart', priority: 0, after: [], lenses: [], sliceBoard: null },
    ...PORTAL_DASHBOARDS.map((d, i) => specOf(d, i + 1)),
  ];
}

export const PREP_JOBS: readonly PrepJobSpec[] = Object.freeze(prepJobs());

export function jobSpec(dashboard: string): PrepJobSpec | null {
  return PREP_JOBS.find((j) => j.dashboard === dashboard) ?? null;
}
