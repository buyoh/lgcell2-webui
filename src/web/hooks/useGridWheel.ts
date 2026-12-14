import { useAtom } from 'jotai';
import { useEffect, useRef } from 'react';
import type React from 'react';
import { cellSizeAtom, viewportOffsetAtom } from '../stores/viewportAtom';
import { usePaneAtoms } from './PaneAtomsContext';
import { useLatest } from './useLatest';
import { clampCellSize } from '../utils/gridGeometry';
import {
  resolveWheelGesture,
  toInputModifiers,
  type Keymap,
} from '../utils/keymap';
import { STANDARD_KEYMAP } from '../utils/keymap-presets';

const ZOOM_FACTOR = 1.1;
/** deltaMode が行単位（DOM_DELTA_LINE）のときの 1 行の高さ（px）。パンの移動量の換算に使う */
const WHEEL_LINE_HEIGHT = 16;
/** マウスホイールの 1 ノッチの目安（px 単位の deltaY）。小さな delta はこの割合で端数として積算する */
const WHEEL_NOTCH = 100;
/**
 * これ以上の |deltaY| は 1 イベント = 1 段として扱う（マウスホイールのノッチ）。
 * 1 ノッチの deltaY は環境によって 100 未満のことがあり、割合で積算すると旧実装（1 イベント = 1 段）より遅くなるため
 */
const WHEEL_NOTCH_MIN = 50;

/**
 * ホイールによるズーム・パン。どちらにするかはキーマップで決める。
 * ズームはカーソル位置を中心にセルサイズを変え、カーソル下のグリッド座標が固定されるよう viewport offset を補正する
 */
export function useGridWheel(
  containerRef: React.RefObject<HTMLElement | null>,
  keymap: Keymap = STANDARD_KEYMAP
): void {
  const paneAtoms = usePaneAtoms();
  const csAtom = paneAtoms?.cellSizeAtom ?? cellSizeAtom;
  const vpAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const [cellSize, setCellSize] = useAtom(csAtom);
  const [offset, setOffset] = useAtom(vpAtom);

  const latest = useLatest({
    cellSize,
    offset,
    setCellSize,
    setOffset,
    keymap,
  });
  // ズームの段数の端数（セルサイズは整数に丸めるので、トラックパッド・ピンチの小さな delta を積算する）と、
  // 最後に反映したセルサイズ（外から変わったら端数を捨てる）
  const zoomRef = useRef<{ pending: number; lastCellSize: number | null }>({
    pending: 0,
    lastCellSize: null,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handler = (event: WheelEvent) => {
      const { cellSize, offset, setCellSize, setOffset, keymap } =
        latest.current;
      const gesture = resolveWheelGesture(keymap, toInputModifiers(event));
      if (gesture === null) return;
      // ページ全体のスクロール・ブラウザのズームを抑制する（passive: false で登録）
      event.preventDefault();

      if (gesture === 'pan') {
        const scale =
          event.deltaMode === WheelEvent.DOM_DELTA_LINE
            ? WHEEL_LINE_HEIGHT
            : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
              ? el.clientHeight
              : 1;
        let dx = event.deltaX * scale;
        let dy = event.deltaY * scale;
        // Shift+ホイールは横方向。ブラウザが既に deltaX に変換していれば二重に回さない
        if (event.shiftKey && dx === 0) {
          dx = dy;
          dy = 0;
        }
        // 関数で更新する（コミット前に次の wheel が届いても、トラックパッドの delta を失わない）
        setOffset((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
        return;
      }

      const zoom = zoomRef.current;
      if (zoom.lastCellSize !== cellSize) zoom.pending = 0;
      // 行・ページ単位（Firefox のマウスホイールなど）とノッチ相当の大きな delta は 1 イベント = 1 段。
      // それより小さい delta（トラックパッド・ピンチ）は端数として積算する
      zoom.pending +=
        event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
        Math.abs(event.deltaY) >= WHEEL_NOTCH_MIN
          ? -Math.sign(event.deltaY)
          : -event.deltaY / WHEEL_NOTCH;
      const raw = cellSize * ZOOM_FACTOR ** zoom.pending;
      const clamped = clampCellSize(raw);
      if (clamped === null) return;
      // 上下限に当たったら端数を捨てる（溜まり続けると、逆向きに回しても効かない区間ができる）
      if (clamped !== raw) zoom.pending = 0;
      const newCellSize = Math.round(clamped);
      zoom.lastCellSize = cellSize;
      if (newCellSize === cellSize) return;
      zoom.pending = 0;
      zoom.lastCellSize = newCellSize;

      // カーソル下の SVG 座標（viewBox と 1:1 対応）が移動しないよう offset を補正
      const containerRect = el.getBoundingClientRect();
      const cursorLocalX = event.clientX - containerRect.left;
      const cursorLocalY = event.clientY - containerRect.top;
      const svgX = offset.x + cursorLocalX;
      const svgY = offset.y + cursorLocalY;
      const scale = newCellSize / cellSize;
      setCellSize(newCellSize);
      setOffset({
        x: svgX * scale - cursorLocalX,
        y: svgY * scale - cursorLocalY,
      });
    };

    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, [containerRef, latest]);
}
