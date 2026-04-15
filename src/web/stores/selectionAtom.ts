import { atom } from 'jotai';
import type { ClipboardData, Pos, SelectionRect } from '../types/circuit';

/** View モードで選択中のセル */
export const viewSelectedCellsAtom = atom<Pos[]>([]);

/** 矩形ドラッグ中の rect（ドラッグ中でなければ null） */
export const selectionRectAtom = atom<SelectionRect | null>(null);

/** アプリケーション内クリップボード */
export const clipboardAtom = atom<ClipboardData | null>(null);
