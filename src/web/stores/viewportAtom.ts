import { atom } from 'jotai';
import type { Pos } from '../types/circuit';
import { activePanelAtom } from './panelAtom';
import { CELL_GAP } from '../utils/gridGeometry';

interface GridBoundsOrigin {
  minX: number;
  minY: number;
}

const previousBoundsOriginAtom = atom<GridBoundsOrigin | null>(null);

/** セルサイズ（px）（アクティブパネルへの委譲）。デフォルト60px */
export const cellSizeAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return 60;
    return get(panelAtom).cellSize;
  },
  (get, set, update: number) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return;
    set(panelAtom, (prev) => ({ ...prev, cellSize: update }));
  }
);

/** ビューポートのスクロール位置（アクティブパネルへの委譲） */
export const viewportOffsetAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).viewportOffset;
  },
  (
    get,
    set,
    update: Pos | ((prev: Pos) => Pos)
  ) => {
    const panelAtom = get(activePanelAtom);
    if (typeof update === 'function') {
      set(panelAtom, (prev) => ({
        ...prev,
        viewportOffset: update(prev.viewportOffset),
      }));
    } else {
      set(panelAtom, (prev) => ({ ...prev, viewportOffset: update }));
    }
  }
);

/** bounds 変化時にビューポートオフセットを補正する write-only Atom */
export const syncViewportWithBoundsAtom = atom(
  null,
  (get, set, bounds: GridBoundsOrigin) => {
    const previousBounds = get(previousBoundsOriginAtom);

    if (previousBounds) {
      // バグ修正: GRID_PITCH のハードコードを廃止し、現在の cellSize から動的に計算する。
      // cellSize が 60 以外の場合も正しい補正量になる。
      const pitch = get(cellSizeAtom) + CELL_GAP;
      const dx = (previousBounds.minX - bounds.minX) * pitch;
      const dy = (previousBounds.minY - bounds.minY) * pitch;

      if (dx !== 0 || dy !== 0) {
        // バグ修正: bounds の原点が変わると SVG 上のセル位置もずれるため、
        // 同じ見た目のスクロール位置を維持するには viewport offset を同量だけ補正する。
        set(viewportOffsetAtom, (prev) => ({ x: prev.x + dx, y: prev.y + dy }));
      }
    }

    set(previousBoundsOriginAtom, bounds);
  }
);
