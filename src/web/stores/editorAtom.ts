import { atom } from 'jotai';
import type { EditorMode, Pos } from '../types/circuit';

/** 現在のエディタモード */
export const editorModeAtom = atom<EditorMode>('view');

/** 選択中のセル（最大2つ） */
export const selectedCellsAtom = atom<Pos[]>([]);
