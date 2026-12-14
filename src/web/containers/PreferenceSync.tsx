import type React from 'react';
import { useSaveKeymapPreference } from '../hooks/use-keymap-preference';
import type { PreferenceStorage } from '../services/preference-storage';

export interface PreferenceSyncProps {
  storage: PreferenceStorage;
}

/**
 * PreferenceSync — 利用者の設定（キーマップ）の変更を保存するだけ。何も描かない。
 * 起動時の読み込みは、最初の描画の前に loadKeymapPreference で行う
 */
export function PreferenceSync({
  storage,
}: PreferenceSyncProps): React.ReactNode {
  useSaveKeymapPreference(storage);
  return null;
}
