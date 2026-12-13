import { atom } from 'jotai';
import type { PanelId, Pos } from '../types/circuit';
import { activePanelAtom } from './panelAtom';
import { DEFAULT_CELL_SIZE, clampCellSize } from '../utils/gridGeometry';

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
    // バグ修正: Toolbar の Size 入力を空にすると NaN がそのまま渡され、cellSize が NaN になっていた。
    // 入力部品側（InputNumber）で防いだうえで、store 側でも有限値だけを受け付け、範囲内に収める。
    const size = clampCellSize(update);
    if (size === null) return;
    set(panelAtom, (prev) => ({ ...prev, cellSize: size }));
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

/**
 * ビューポートを動かして pos を画面の中央に寄せる要求（問題パネルの行のクリックなど）。
 * 中央に寄せるには表示領域の大きさが要るが、それは GridView の中にしかない。
 * そこで要求をここに書き、宛先のパネルの GridView が自分の大きさからオフセットを求めて設定し、要求を消す
 */
export const focusRequestAtom = atom<{ panelId: PanelId; pos: Pos } | null>(
  null
);
