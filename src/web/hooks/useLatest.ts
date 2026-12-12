import { useLayoutEffect, useRef } from 'react';

/**
 * 値の最新版を ref に保持して返す。
 * effect やイベントリスナーの中からコールバックを呼ぶとき、コールバックを依存配列に入れずに済む。
 * （親がインライン関数を毎回渡しても、effect が走り直さない）
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  // レンダー中の副作用を避けるため、代入はコミット後に行う
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
