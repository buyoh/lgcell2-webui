import { useMemo } from 'react';
import { atom, type PrimitiveAtom } from 'jotai';
import type { Pos, PanelState } from '../types/circuit';
import type { PaneAtoms } from './PaneAtomsContext';
import { CELL_GAP } from '../utils/gridGeometry';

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

  const prevBoundsAtom = useMemo(
    () => atom<{ minX: number; minY: number } | null>(null),
    []
  );

  const syncBoundsAtom = useMemo(
    () =>
      atom(null, (get, set, bounds: { minX: number; minY: number }) => {
        const prevBounds = get(prevBoundsAtom);
        if (prevBounds) {
          const pitch = get(cellSizeAtom) + CELL_GAP;
          const dx = (prevBounds.minX - bounds.minX) * pitch;
          const dy = (prevBounds.minY - bounds.minY) * pitch;
          if (dx !== 0 || dy !== 0) {
            set(viewportOffsetAtom, (prevOffset: Pos) => ({
              x: prevOffset.x + dx,
              y: prevOffset.y + dy,
            }));
          }
        }
        set(prevBoundsAtom, bounds);
      }),
    [prevBoundsAtom, cellSizeAtom, viewportOffsetAtom]
  );

  return useMemo(
    () => ({
      viewportOffsetAtom,
      cellSizeAtom,
      syncBoundsAtom,
    }),
    [viewportOffsetAtom, cellSizeAtom, syncBoundsAtom]
  );
}
