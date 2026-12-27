import { atom } from 'jotai';
import type { EditorMode, UiPartKind } from '../types/circuit';

/** 現在のエディタモード */
export const editorModeAtom = atom<EditorMode>('view');

/** 配置モードで選択中のサブ回路名。null = 未選択 */
export const placementTargetAtom = atom<string | null>(null);

/** 配置モードで選択中の UI パーツの種類。常に有効な値なので、モードを切り替えても戻さない */
export const partKindAtom = atom<UiPartKind>('toggle_btn');
