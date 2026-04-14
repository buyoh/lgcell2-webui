import { useAtom } from 'jotai';
import { useEffect, useRef } from 'react';
import type React from 'react';
import { cellSizeAtom } from '../stores/circuitAtom';
import { viewportOffsetAtom } from '../stores/viewportAtom';
import { usePaneAtoms } from './PaneAtomsContext';

const ZOOM_FACTOR = 1.1;
const MIN_CELL_SIZE = 16;
const MAX_CELL_SIZE = 256;

/** useGridZoom - ホイールスクロールによるズーム操作を管理する。
 * カーソル位置を中心としてセルサイズを変更し、カーソル下のグリッド座標が
 * 固定されるよう viewport offset を補正する。
 */
export function useGridZoom(
  containerRef: React.RefObject<HTMLElement | null>
): void {
  const paneAtoms = usePaneAtoms();
  const csAtom = paneAtoms?.cellSizeAtom ?? cellSizeAtom;
  const vpAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const [cellSize, setCellSize] = useAtom(csAtom);
  const [offset, setOffset] = useAtom(vpAtom);

  // ref に保持してイベントハンドラー内で最新値を参照
  const cellSizeRef = useRef(cellSize);
  const offsetRef = useRef(offset);
  const setCellSizeRef = useRef(setCellSize);
  const setOffsetRef = useRef(setOffset);

  // ref の値を常に最新に保つ
  useEffect(() => {
    cellSizeRef.current = cellSize;
    offsetRef.current = offset;
    setCellSizeRef.current = setCellSize;
    setOffsetRef.current = setOffset;
  }, [cellSize, offset, setCellSize, setOffset]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handler = (event: WheelEvent) => {
      // ページ全体のスクロールを抑制する（passive: false で登録）
      event.preventDefault();

      const containerRect = el.getBoundingClientRect();
      const cursorLocalX = event.clientX - containerRect.left;
      const cursorLocalY = event.clientY - containerRect.top;

      // カーソル下の SVG 座標（viewBox と 1:1 対応）
      const svgX = offsetRef.current.x + cursorLocalX;
      const svgY = offsetRef.current.y + cursorLocalY;

      // deltaY の符号のみ使用し、1ステップ分のズーム倍率を適用
      const factor = event.deltaY > 0 ? 1 / ZOOM_FACTOR : ZOOM_FACTOR;
      const newCellSize = Math.round(
        Math.max(
          MIN_CELL_SIZE,
          Math.min(MAX_CELL_SIZE, cellSizeRef.current * factor)
        )
      );

      // クランプにより変化なしの場合は何もしない
      if (newCellSize === cellSizeRef.current) return;

      // カーソル下のグリッド座標が移動しないよう offset を補正
      const scale = newCellSize / cellSizeRef.current;
      const newOffsetX = svgX * scale - cursorLocalX;
      const newOffsetY = svgY * scale - cursorLocalY;

      setCellSizeRef.current(newCellSize);
      setOffsetRef.current({ x: newOffsetX, y: newOffsetY });
    };

    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, [containerRef]);
}
