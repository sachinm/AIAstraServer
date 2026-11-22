/**
 * Jobs 5–12, the eight lens dashboards (docs/techniques/11 rev 4 §4.3, §4.4 "The lens threads"): one lens thread each,
 * a phase 3 model unit. In this phase the processor resolves what the thread will read (the natal core and the dated
 * frame from the chart job, its board's slice of engine rows: found, or run now when its board job has not stored it
 * yet) and records the thread itself `missing (phase 3)`. No model call; the Node house layers are not read.
 */
import { UNITS, resolveRequirement } from '../requirements.js';
import { prepareBoardSlice } from './board.js';
import { NO_CALLS, type ProcessorContext, type ProcessorResult } from './types.js';

/** The chart job's shared units every lens thread reads. */
export async function resolveShared(ctx: ProcessorContext): Promise<void> {
  await resolveRequirement(ctx.prisma, ctx.log, ctx.kundliId, { unit: UNITS.natalCore, scope: 'chart' }, ctx.asOf);
  await resolveRequirement(ctx.prisma, ctx.log, ctx.kundliId, { unit: UNITS.datedFrame, scope: 'chart' }, ctx.asOf);
}

/** The lens threads of the job, each a phase 3 model unit. */
export function declareThreads(ctx: ProcessorContext): void {
  for (const lens of ctx.spec.lenses) ctx.log.missing({ unit: UNITS.lensThread, scope: 'lens', scopeKey: lens, phase3: true });
}

export async function lensProcessor(ctx: ProcessorContext): Promise<ProcessorResult> {
  await resolveShared(ctx);
  const board = ctx.spec.sliceBoard;
  if (board === 'love' || board === 'work') ctx.log.fromPrepared(await prepareBoardSlice(ctx, board));
  declareThreads(ctx);
  return NO_CALLS;
}
