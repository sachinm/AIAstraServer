/**
 * Jobs 2–3, the Love and Work boards (docs/techniques/11 rev 4 §4.3, §4.5 fault 1): each board's slice of ENGINE rows,
 * stored per board. The digest's own house, planet, point and yoga rows for the board's house numbers in the board's
 * charts (`getPrepBoardSliceSpec`), carried as stored: nothing graded, scored, voted or worked out. The Node house layers
 * (`area/houseLayers.ts`, `area/career.ts`, `dasha/dashaAssessment.ts`) are never imported here (a static test enforces
 * it) and none of their fields is in a slice (a test checks the keys). No model call.
 */
import type { PrismaClient } from '@prisma/client';
import { getPrepBoardSliceSpec } from '../../../config/env.js';
import { loadDigest as realLoadDigest } from '../../digest/load.js';
import type { DigestView, HouseCard, PlanetCard, PointRow, YogaRow } from '../../digest/types.js';
import { UNITS } from '../requirements.js';
import { contentHash, getOrMakePrepared, NATAL_FROM, NATAL_TO, type Prepared } from '../store.js';
import { NO_CALLS, PrepNotReady, type ProcessorContext, type ProcessorResult } from './types.js';

export const BOARD_SLICE_VERSION = 'board.slice.v1';

export interface BoardSlice {
  v: typeof BOARD_SLICE_VERSION;
  board: 'love' | 'work';
  digestVersion: string;
  houses: number[];
  vargas: string[];
  charts: Array<{ varga: string; houses: HouseCard[]; planets: PlanetCard[]; points: PointRow[] }>;
  /** the engine's yogas whose houses touch the board's houses */
  yogas: YogaRow[];
}

/** PURE. The board's slice: the stored rows selected by house number and chart. */
export function boardSliceOf(view: DigestView, board: 'love' | 'work', spec = getPrepBoardSliceSpec(board)): BoardSlice {
  const hs = new Set(spec.houses);
  const inBoard = (h: number | null | undefined) => h != null && hs.has(h);
  return {
    v: BOARD_SLICE_VERSION,
    board,
    digestVersion: view.version,
    houses: spec.houses,
    vargas: spec.vargas,
    charts: spec.vargas.map((varga) => ({
      varga,
      houses: spec.houses.map((h) => view.house(varga, h)).filter((x): x is HouseCard => x != null),
      planets: view.planets(varga).filter((p) => inBoard(p.house)),
      points: view.points(varga).filter((p) => p.varga === varga && inBoard(p.house)),
    })),
    yogas: view.yogas().filter((y) => y.houses.some(inBoard)),
  };
}

export async function loadViewOrWait(prisma: PrismaClient, kundliId: string, load?: (p: PrismaClient, k: string) => Promise<DigestView | null>): Promise<DigestView> {
  const view = await (load ?? realLoadDigest)(prisma, kundliId);
  if (!view) throw new PrepNotReady('the digest');
  return view;
}

/**
 * Store (or find) a board's slice. Natal rows, so no date; keyed by the hash of the rows (the digest version is in them).
 * Used by the board's own job and, run now, by a lens job whose board job has not stored it yet.
 */
export async function prepareBoardSlice(ctx: ProcessorContext, board: 'love' | 'work'): Promise<Prepared> {
  const view = await loadViewOrWait(ctx.prisma, ctx.kundliId, ctx.deps.loadDigest);
  const slice = boardSliceOf(view, board);
  return getOrMakePrepared(
    ctx.prisma,
    { kundliId: ctx.kundliId, unit: UNITS.boardSlice, scope: 'board', scopeKey: board, validFrom: NATAL_FROM, validTo: NATAL_TO, inputHash: contentHash(slice) },
    () => ({ answer: slice, board, jobId: ctx.job.id }),
  );
}

export async function boardProcessor(ctx: ProcessorContext): Promise<ProcessorResult> {
  const board = ctx.spec.sliceBoard;
  if (board !== 'love' && board !== 'work') throw new Error(`board processor: no slice for ${ctx.spec.dashboard}`);
  ctx.log.fromPrepared(await prepareBoardSlice(ctx, board));
  return NO_CALLS;
}
