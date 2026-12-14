import { atom } from 'jotai';
import type { Keymap, KeymapPresetId } from '../utils/keymap';
import { KEYMAP_PRESETS } from '../utils/keymap-presets';

/** 選んでいるキーマップのプリセット。保存・起動時の読み込みは useKeymapPreference が担う */
export const keymapPresetIdAtom = atom<KeymapPresetId>('standard');

/** 選んでいるキーマップ（読み取り専用） */
export const keymapAtom = atom<Keymap>(
  (get) => KEYMAP_PRESETS[get(keymapPresetIdAtom)]
);
