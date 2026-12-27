import type { MonotonicClock } from '../../../web/services/monotonic-clock';

/** 手で進める時刻 */
export interface ManualClock extends MonotonicClock {
  /** 時刻を ms ミリ秒進める（負の値で戻すこともできる） */
  advance(ms: number): void;
}

export function manualClock(start = 0): ManualClock {
  let now = start;
  return {
    now: () => now,
    advance(ms) {
      now += ms;
    },
  };
}
