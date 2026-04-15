import { useMemo } from 'react';
import { atom, type PrimitiveAtom } from 'jotai';
import type { Pos, PanelState } from '../types/circuit';
import type { PaneAtoms } from './PaneAtomsContext';

/**
 * パネル状態Atomから、ペイン内で使う派生Atom群を生成する。
 * ビューポート同期ロジックをコンポーネントから分離するためのフック。
 */
export function usePaneScopedAtoms(
  panelAtom: PrimitiveAtom<PanelState>
): PaneAtoms {
  const viewportOffsetAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).viewportOffset,
        (get, set, update: Pos | ((prev: Pos) => Pos)) => {
          if (typeof update === 'function') {
            set(panelAtom, (prev) => ({
              ...prev,
              viewportOffset: update(prev.viewportOffset),
            }));
          } else {
            set(panelAtom, (prev) => ({ ...prev, viewportOffset: update }));
          }
        }
      ),
    [panelAtom]
  );

  const cellSizeAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).cellSize,
        (_get, set, update: number) => {
          set(panelAtom, (prev) => ({ ...prev, cellSize: update }));
        }
      ),
    [panelAtom]
  );

  return useMemo(
    () => ({
      viewportOffsetAtom,
      cellSizeAtom,
    }),
    [viewportOffsetAtom, cellSizeAtom]
  );
}
