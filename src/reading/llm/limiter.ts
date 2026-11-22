/**
 * A small in-process limit on model calls in flight (docs/techniques/11 rev 4 §4.3 "at most 12 model calls in flight per
 * chart"; §4.5 fault 8: the code had no limiter). Used only by the preparation queue for now: one limiter per chart, its
 * size READING_PREP_PARALLEL. A refused call backs off and is retried by its caller; the limiter only queues.
 *
 * Per process: two invocations of the same chart cannot run at once (the chart's preparation lease, prep/queue.ts), so a
 * per-process count is the per-chart count.
 */

export interface Limiter {
  /** run `fn` when a slot is free; the slot is released when it settles */
  run<T>(fn: () => Promise<T>): Promise<T>;
  /** calls running now */
  readonly active: number;
  /** calls waiting for a slot */
  readonly waiting: number;
  readonly max: number;
}

export function createLimiter(max: number): Limiter {
  const size = Math.max(1, Math.floor(max));
  let active = 0;
  const queue: Array<() => void> = [];
  const release = () => {
    active -= 1;
    const next = queue.shift();
    if (next) next();
  };
  return {
    get active() {
      return active;
    },
    get waiting() {
      return queue.length;
    },
    max: size,
    run<T>(fn: () => Promise<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const start = () => {
          active += 1;
          let p: Promise<T>;
          try {
            p = fn();
          } catch (e) {
            release();
            reject(e);
            return;
          }
          p.then(
            (v) => {
              release();
              resolve(v);
            },
            (e: unknown) => {
              release();
              reject(e);
            },
          );
        };
        if (active < size) start();
        else queue.push(start);
      });
    },
  };
}

const perChart = new Map<string, Limiter>();

/** The limiter of one chart's preparation in this process (created on first use with `max`). */
export function chartLimiter(kundliId: string, max: number): Limiter {
  let l = perChart.get(kundliId);
  if (!l || l.max !== Math.max(1, Math.floor(max))) {
    l = createLimiter(max);
    perChart.set(kundliId, l);
  }
  return l;
}

/** Drop a chart's limiter when its preparation ends (nothing waiting). */
export function releaseChartLimiter(kundliId: string): void {
  const l = perChart.get(kundliId);
  if (l && l.active === 0 && l.waiting === 0) perChart.delete(kundliId);
}
