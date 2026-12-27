/** memoryStorage のオプション */
export interface MemoryStorageOptions {
  /** 容量の上限（全項目のキーと値の文字数の合計）。省略すると上限なし */
  quota?: number;
}

/** テスト用の Storage。容量の上限をあとから変えられ、使用量を読める */
export interface MemoryStorage extends Storage {
  /** 容量の上限。undefined なら上限なし */
  quota: number | undefined;
  /** 全項目のキーと値の文字数の合計 */
  usage(): number;
}

/**
 * メモリ上の Storage の実装。setItem の後の合計が上限を超えるなら、値を変えずに
 * QuotaExceededError の DOMException を投げる（ブラウザの localStorage と同じ）
 */
export function memoryStorage(
  options: MemoryStorageOptions = {}
): MemoryStorage {
  const entries = new Map<string, string>();
  const usageOf = (map: Map<string, string>) => {
    let total = 0;
    for (const [k, v] of map) total += k.length + v.length;
    return total;
  };
  const storage: MemoryStorage = {
    quota: options.quota,
    usage: () => usageOf(entries),
    get length() {
      return entries.size;
    },
    key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => entries.get(key) ?? null,
    setItem(key, value) {
      const next = new Map(entries);
      next.set(key, String(value));
      if (storage.quota !== undefined && usageOf(next) > storage.quota) {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      entries.set(key, String(value));
    },
    removeItem(key) {
      entries.delete(key);
    },
    clear() {
      entries.clear();
    },
  };
  return storage;
}
