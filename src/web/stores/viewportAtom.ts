import { atom } from 'jotai';
import type { PanelId, Pos } from '../types/circuit';
import { isCircuitPanel } from '../types/circuit';
import { activePanelAtom } from './panelAtom';
import { DEFAULT_CELL_SIZE, clampCellSize } from '../utils/gridGeometry';

/** セルサイズ（px）（アクティブパネルへの委譲）。タブが無い場合は DEFAULT_CELL_SIZE */
export const cellSizeAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return DEFAULT_CELL_SIZE;
    // コンソールのパネルはセルサイズを持たない（ツールバーの欄は無効になる）
    const panel = get(panelAtom);
    return isCircuitPanel(panel) ? panel.cellSize : DEFAULT_CELL_SIZE;
  },
  (get, set, update: number) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return;
    // バグ修正: Size 入力を空にすると NaN が渡り、cellSize が NaN になっていた。有限値だけを受け付け、範囲内に収める
    const size = clampCellSize(update);
    if (size === null) return;
    set(panelAtom, (prev) =>
      isCircuitPanel(prev) ? { ...prev, cellSize: size } : prev
    );
  }
);

/** ビューポートのスクロール位置（アクティブパネルへの委譲） */
export const viewportOffsetAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    // バグ修正: タブ 0 件で activePanelAtom が undefined になり、get(undefined) でクラッシュしていた
    if (!panelAtom) return { x: 0, y: 0 };
    const panel = get(panelAtom);
    return isCircuitPanel(panel) ? panel.viewportOffset : { x: 0, y: 0 };
  },
  (get, set, update: Pos | ((prev: Pos) => Pos)) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return;
    set(panelAtom, (prev) =>
      isCircuitPanel(prev)
        ? {
            ...prev,
            viewportOffset:
              typeof update === 'function'
                ? update(prev.viewportOffset)
                : update,
          }
        : prev
    );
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
