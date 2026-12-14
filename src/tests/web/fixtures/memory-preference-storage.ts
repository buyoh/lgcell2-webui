import type { PreferenceStorage } from '../../../web/services/preference-storage';

/** テスト用の設定の保存先。Map で持つ。初期値を渡せる */
export function memoryPreferenceStorage(
  initial: Record<string, string> = {}
): PreferenceStorage & { entries: Map<string, string> } {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    get: (key) => entries.get(key) ?? null,
    set: (key, value) => {
      entries.set(key, value);
    },
  };
}
