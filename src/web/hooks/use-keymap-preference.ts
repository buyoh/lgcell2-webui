import { useEffect } from 'react';
import { useStore, type createStore } from 'jotai';
import { keymapPresetIdAtom } from '../stores/keymap-atom';
import { isKeymapPresetId } from '../utils/keymap';
import type { PreferenceStorage } from '../services/preference-storage';

/** 選んだキーマップのプリセットを保存するキー */
export const KEYMAP_PREFERENCE_KEY = 'lgcell2.keymap';

type Store = ReturnType<typeof createStore>;

/**
 * 保存済みのプリセットを store に入れる。最初の描画の前に同期的に呼ぶ
 * （既定値で一度描いてから切り替えない）。不正な値は無視して既定のまま
 */
export function loadKeymapPreference(
  store: Store,
  storage: PreferenceStorage
): void {
  const saved = storage.get(KEYMAP_PREFERENCE_KEY);
  if (isKeymapPresetId(saved)) store.set(keymapPresetIdAtom, saved);
}

/**
 * プリセットが変わったら保存する。store.sub は値が変わったときだけ呼ぶので、
 * 読み込みや StrictMode の effect の再実行で既定値を書き込まない
 */
export function useSaveKeymapPreference(storage: PreferenceStorage): void {
  const store = useStore();
  useEffect(
    () =>
      store.sub(keymapPresetIdAtom, () =>
        storage.set(KEYMAP_PREFERENCE_KEY, store.get(keymapPresetIdAtom))
      ),
    [store, storage]
  );
}
