import type { ValidationTimer } from '../../../web/hooks/use-project-validation';

/** 手で進めるタイマー。flush で、予約されている（取り消されていない）コールバックをすべて呼ぶ */
export interface ManualTimer extends ValidationTimer {
  /** 予約されているコールバックの数 */
  pending(): number;
  flush(): void;
}

export function manualTimer(): ManualTimer {
  let nextId = 0;
  const scheduled = new Map<number, () => void>();
  return {
    setTimeout(callback) {
      const id = nextId++;
      scheduled.set(id, callback);
      return id;
    },
    clearTimeout(handle) {
      scheduled.delete(handle as number);
    },
    pending: () => scheduled.size,
    flush() {
      const callbacks = [...scheduled.values()];
      scheduled.clear();
      for (const cb of callbacks) cb();
    },
  };
}
