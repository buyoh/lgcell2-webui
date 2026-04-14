import { atom } from 'jotai';
import type { EditorMode } from '../types/circuit';

/** 現在のエディタモード */
export const editorModeAtom = atom<EditorMode>('view');

/** 配置モードで選択中のサブ回路名。null = 未選択 */
export const placementTargetAtom = atom<string | null>(null);
