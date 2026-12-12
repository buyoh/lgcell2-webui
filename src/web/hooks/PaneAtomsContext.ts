import { createContext, useContext } from 'react';
import type { Atom, WritableAtom } from 'jotai';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { Circuit, Pos } from '../types/circuit';

/** ペインごとに提供されるAtom群 */
export interface PaneAtoms {
  viewportOffsetAtom: WritableAtom<Pos, [Pos | ((prev: Pos) => Pos)], void>;
  cellSizeAtom: WritableAtom<number, [number], void>;
  /** ペインが表示する回路の入力データ（projectAtom への読み書き） */
  circuitInputAtom: WritableAtom<WasmCircuitInput, [WasmCircuitInput], void>;
  /** ペインが表示する回路のパース済みデータ（サブ回路ならポート端子情報付き） */
  circuitAtom: Atom<Circuit>;
}

/** ペイン内で使用するAtomを提供するコンテキスト。null の場合はグローバルAtomを使用 */
export const PaneAtomsContext = createContext<PaneAtoms | null>(null);

/** PaneAtomsContext から値を取得する。null の場合はフォールバック値を返す */
export function usePaneAtoms(): PaneAtoms | null {
  return useContext(PaneAtomsContext);
}
