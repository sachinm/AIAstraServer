/** The processor of each job kind (docs/techniques/11 rev 4 §4.3). */
import type { PrepJobKind } from '../order.js';
import { boardProcessor } from './board.js';
import { chartProcessor } from './chart.js';
import { lensProcessor } from './lens.js';
import { luckyProcessor } from './lucky.js';
import { selfProcessor } from './self.js';
import type { Processor } from './types.js';

export const PROCESSORS: Readonly<Record<PrepJobKind, Processor>> = {
  chart: chartProcessor,
  self: selfProcessor,
  board: boardProcessor,
  lucky: luckyProcessor,
  lens: lensProcessor,
};
