import { atom } from 'jotai';
import type { EditorMode } from '../types/circuit';

/** 現在のエディタモード */
export const editorModeAtom = atom<EditorMode>('view');
