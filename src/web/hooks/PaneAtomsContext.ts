import { createContext, useContext } from 'react';
import type { WritableAtom } from 'jotai';
import type { Pos } from '../types/circuit';

/** ペインごとに提供されるAtom群 */
export interface PaneAtoms {
  viewportOffsetAtom: WritableAtom<Pos, [Pos | ((prev: Pos) => Pos)], void>;
  cellSizeAtom: WritableAtom<number, [number], void>;
  syncBoundsAtom: WritableAtom<null, [{ minX: number; minY: number }], void>;
}

/** ペイン内で使用するAtomを提供するコンテキスト。null の場合はグローバルAtomを使用 */
export const PaneAtomsContext = createContext<PaneAtoms | null>(null);

/** PaneAtomsContext から値を取得する。null の場合はフォールバック値を返す */
export function usePaneAtoms(): PaneAtoms | null {
  return useContext(PaneAtomsContext);
}
