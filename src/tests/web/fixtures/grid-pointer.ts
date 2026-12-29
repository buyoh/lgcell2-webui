import { fireEvent } from '@testing-library/react';
import { CELL_GAP, DEFAULT_CELL_SIZE } from '../../../web/utils/gridGeometry';

/** グリッドの当たり判定の rect（表示範囲を覆う 1 枚）。container の中の最初のグリッドのもの */
export function gridHit(container: ParentNode): Element {
  const hit = container.querySelector('[data-grid-hit]');
  if (!hit) throw new Error('グリッドの当たり判定（[data-grid-hit]）がない');
  return hit;
}

/**
 * グリッドのマス (gx, gy) の中心を指すイベントの座標。
 * offset は [data-grid-content] の transform（translate(-x -y)）から読む。
 * jsdom の矩形は 0 だが、スタブを入れても壊れないよう <svg> の getBoundingClientRect の left / top も足す
 */
export function cellClientPoint(
  container: ParentNode,
  gx: number,
  gy: number,
  cellSize: number = DEFAULT_CELL_SIZE
): { clientX: number; clientY: number } {
  const hit = gridHit(container);
  const content = hit.closest('[data-grid-content]');
  const match = /translate\(\s*([-\d.e]+)[\s,]+([-\d.e]+)\s*\)/.exec(
    content?.getAttribute('transform') ?? ''
  );
  const offsetX = match ? -parseFloat(match[1]) : 0;
  const offsetY = match ? -parseFloat(match[2]) : 0;
  const rect = hit.closest('svg')?.getBoundingClientRect();
  const pitch = cellSize + CELL_GAP;
  return {
    clientX: gx * pitch + cellSize / 2 - offsetX + (rect?.left ?? 0),
    clientY: gy * pitch + cellSize / 2 - offsetY + (rect?.top ?? 0),
  };
}

/** マス (gx, gy) を指すポインタのイベントを、当たり判定の rect に送る */
export function fireGridPointer(
  type: 'click' | 'contextMenu' | 'mouseDown' | 'mouseMove' | 'mouseUp',
  container: ParentNode,
  gx: number,
  gy: number,
  init: MouseEventInit = {},
  cellSize?: number
): void {
  fireEvent[type](gridHit(container), {
    ...cellClientPoint(container, gx, gy, cellSize),
    ...init,
  });
}
