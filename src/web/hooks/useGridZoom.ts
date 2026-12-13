import { useAtom } from 'jotai';
import { useEffect } from 'react';
import type React from 'react';
import { cellSizeAtom, viewportOffsetAtom } from '../stores/viewportAtom';
import { usePaneAtoms } from './PaneAtomsContext';
import { useLatest } from './useLatest';
import { clampCellSize } from '../utils/gridGeometry';

const ZOOM_FACTOR = 1.1;

/**
 * ホイールによるズーム。カーソル位置を中心にセルサイズを変え、
 * カーソル下のグリッド座標が固定されるよう viewport offset を補正する
 */
export function useGridZoom(
  containerRef: React.RefObject<HTMLElement | null>
): void {
  const paneAtoms = usePaneAtoms();
  const csAtom = paneAtoms?.cellSizeAtom ?? cellSizeAtom;
  const vpAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const [cellSize, setCellSize] = useAtom(csAtom);
  const [offset, setOffset] = useAtom(vpAtom);

  const latest = useLatest({ cellSize, offset, setCellSize, setOffset });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handler = (event: WheelEvent) => {
      // ページ全体のスクロールを抑制する（passive: false で登録）
      event.preventDefault();

      const containerRect = el.getBoundingClientRect();
      const cursorLocalX = event.clientX - containerRect.left;
      const cursorLocalY = event.clientY - containerRect.top;

      const { cellSize, offset, setCellSize, setOffset } = latest.current;

      // カーソル下の SVG 座標（viewBox と 1:1 対応）
      const svgX = offset.x + cursorLocalX;
      const svgY = offset.y + cursorLocalY;

      // deltaY の符号のみ使用し、1ステップ分のズーム倍率を適用
      const factor = event.deltaY > 0 ? 1 / ZOOM_FACTOR : ZOOM_FACTOR;
      const clamped = clampCellSize(cellSize * factor);
      if (clamped === null) return;
      const newCellSize = Math.round(clamped);
      if (newCellSize === cellSize) return;

      // カーソル下のグリッド座標が移動しないよう offset を補正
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
