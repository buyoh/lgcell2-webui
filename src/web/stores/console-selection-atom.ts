import { atom } from 'jotai';
import type { PanelId } from '../types/circuit';

/** 選択中のコンソール部品。どのパネルの、components の何番目か（モジュールの選択と同じくパネル単位で持つ） */
export interface ConsoleSelection {
  panelId: PanelId;
  index: number;
}

/** 選択中のコンソール部品。なければ null */
export const consoleSelectionAtom = atom<ConsoleSelection | null>(null);
