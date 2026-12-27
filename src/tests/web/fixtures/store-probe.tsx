import type React from 'react';
import { useStore, type createStore } from 'jotai';

type Store = ReturnType<typeof createStore>;

/** StoreProbe と、最後に描画したときの store */
export interface StoreProbeHandle {
  StoreProbe: () => React.ReactNode;
  /** いまの store（ProjectSession が差し替えたら新しい store になる） */
  readonly store: Store;
}

/**
 * 子として置き、useStore() で取り出した store をテストに渡すプローブ
 * （ProjectSession の中の、差し替え後の store の atom を読み書きするため）
 */
export function createStoreProbe(): StoreProbeHandle {
  let current: Store | null = null;
  function StoreProbe(): React.ReactNode {
    current = useStore();
    return null;
  }
  return {
    StoreProbe,
    get store(): Store {
      if (!current) throw new Error('StoreProbe がまだ描画されていません');
      return current;
    },
  };
}
