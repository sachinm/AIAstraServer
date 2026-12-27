/**
 * Job 4, Lucky times (docs/techniques/11 rev 4 §4.3): the board's slice of engine rows for this chart, stored per board:
 * the D1 planet cards as the digest holds them (the engine's functional label included, unparsed), the natal star
 * profile, and the running Vimshottari periods (levels 1–2) on the day, selected from the stored rows by date. Nothing
 * is parsed into benefic or malefic here (the Lucky board's own reader does that at request time, as today). The
 * shared day tables are the same for everyone and are not part of a chart's slice. No model call.
 */
import { activationFor as realActivationFor } from '../../digest/activation.js';
import { UNITS } from '../requirements.js';
import { contentHash, getOrMakePrepared } from '../store.js';
import { loadViewOrWait } from './board.js';
import { NO_CALLS, type ProcessorContext, type ProcessorResult } from './types.js';

export const LUCKY_SLICE_VERSION = 'lucky.slice.v1';
/** the clock the Lucky board reads running lords from (src/reading/luckyTimes/wiring.ts) */
export const LUCKY_SYSTEMS: readonly string[] = ['vimsottari'];

export async function luckyProcessor(ctx: ProcessorContext): Promise<ProcessorResult> {
  const view = await loadViewOrWait(ctx.prisma, ctx.kundliId, ctx.deps.loadDigest);
  const running = await (ctx.deps.activationFor ?? realActivationFor)(ctx.prisma, ctx.kundliId, { from: ctx.asOf, to: ctx.asOf, systems: [...LUCKY_SYSTEMS], maxLevel: 2 });
  const live = running.filter((r) => r.from <= ctx.asOf && ctx.asOf < r.to);
  const from = live.reduce((m, r) => (r.from > m ? r.from : m), '');
  const to = live.reduce((m, r) => (!m || r.to < m ? r.to : m), '');
  const dates = from && to && from <= to ? { from, to } : { from: ctx.asOf, to: ctx.asOf };
  const slice = { v: LUCKY_SLICE_VERSION, digestVersion: view.version, planets: view.planets('D1'), star: view.star(), running: live };
  ctx.log.fromPrepared(
    await getOrMakePrepared(
      ctx.prisma,
      { kundliId: ctx.kundliId, unit: UNITS.boardSlice, scope: 'board', scopeKey: 'lucky', validFrom: dates.from, validTo: dates.to, inputHash: contentHash(slice) },
      () => ({ answer: slice, board: 'lucky', jobId: ctx.job.id }),
    ),
  );
  return NO_CALLS;
}
