/**
 * Job 1, You (docs/techniques/11 rev 4 §4.3): five lens threads (phase 3 model units). In this phase the processor
 * resolves what they will read (the natal core, the dated frame and the You board's slice, the 12 area briefs, all
 * stored by the chart job) and records the five threads `missing (phase 3)`. No model call.
 */
import { UNITS, resolveRequirement } from '../requirements.js';
import { declareThreads, resolveShared } from './lens.js';
import { NO_CALLS, type ProcessorContext, type ProcessorResult } from './types.js';

export async function selfProcessor(ctx: ProcessorContext): Promise<ProcessorResult> {
  await resolveShared(ctx);
  await resolveRequirement(ctx.prisma, ctx.log, ctx.kundliId, { unit: UNITS.boardSlice, scope: 'board', scopeKey: 'self' }, ctx.asOf);
  declareThreads(ctx);
  return NO_CALLS;
}
