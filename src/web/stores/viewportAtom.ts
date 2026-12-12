import { atom } from 'jotai';
import type { Pos } from '../types/circuit';
import { activePanelAtom } from './panelAtom';
import { DEFAULT_CELL_SIZE } from '../utils/gridGeometry';

/** セルサイズ（px）（アクティブパネルへの委譲）。タブが無い場合は DEFAULT_CELL_SIZE */
export const cellSizeAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return DEFAULT_CELL_SIZE;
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
    // BUG FIX: activePanelAtom はタブ 0 件時に undefined を返すが、
    // ガードが無く get(undefined) でクラッシュしていた。
    // cellSizeAtom と同様にデフォルト値を返すようガードを追加。
    if (!panelAtom) return { x: 0, y: 0 };
    return get(panelAtom).viewportOffset;
  },
  (get, set, update: Pos | ((prev: Pos) => Pos)) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return;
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
