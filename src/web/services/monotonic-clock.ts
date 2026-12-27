/** 単調に増える時刻（ミリ秒）。clock の経過時間を求めるのに使う（テストは手で進める時刻を注入する） */
export interface MonotonicClock {
  now(): number;
}

/** 本番の時刻（performance.now） */
export const performanceClock: MonotonicClock = {
  now: () => performance.now(),
};
