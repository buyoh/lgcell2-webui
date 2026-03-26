import { atom } from 'jotai';

export interface ViewportOffset {
  x: number;
  y: number;
}

interface GridBoundsOrigin {
  minX: number;
  minY: number;
}

const GRID_PITCH = 60;

const previousBoundsOriginAtom = atom<GridBoundsOrigin | null>(null);

/** ビューポートのスクロール位置 */
export const viewportOffsetAtom = atom<ViewportOffset>({ x: 0, y: 0 });

/** bounds 変化時にビューポートオフセットを補正する write-only Atom */
export const syncViewportWithBoundsAtom = atom(
  null,
  (get, set, bounds: GridBoundsOrigin) => {
    const previousBounds = get(previousBoundsOriginAtom);

    if (previousBounds) {
      const dx = (previousBounds.minX - bounds.minX) * GRID_PITCH;
      const dy = (previousBounds.minY - bounds.minY) * GRID_PITCH;

      if (dx !== 0 || dy !== 0) {
        // バグ修正: bounds の原点が変わると SVG 上のセル位置もずれるため、
        // 同じ見た目のスクロール位置を維持するには viewport offset を同量だけ補正する。
        set(viewportOffsetAtom, (prev) => ({ x: prev.x + dx, y: prev.y + dy }));
      }
    }

    set(previousBoundsOriginAtom, bounds);
  }
);