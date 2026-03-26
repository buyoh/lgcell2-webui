export const CELL_SIZE = 60;
export const CELL_GAP = 0;
export const PADDING = 0;
export const ARROW_OFFSET = CELL_SIZE / 2 + 4;

/** グリッド座標をSVG座標に変換する。 */
export function gridToSvg(
  gx: number,
  gy: number,
  minX: number,
  minY: number
): { x: number; y: number } {
  return {
    x: PADDING + (gx - minX) * (CELL_SIZE + CELL_GAP),
    y: PADDING + (gy - minY) * (CELL_SIZE + CELL_GAP),
  };
}

/** グリッド座標からセル中心のSVG座標を取得する。 */
export function cellCenter(
  gx: number,
  gy: number,
  minX: number,
  minY: number
): { cx: number; cy: number } {
  const { x, y } = gridToSvg(gx, gy, minX, minY);
  return { cx: x + CELL_SIZE / 2, cy: y + CELL_SIZE / 2 };
}

/** viewBox から可視セル範囲の開始座標と描画数を求める。 */
export function getVisibleGridRange(
  offset: { x: number; y: number },
  viewportSize: { width: number; height: number },
  boundsOrigin: { minX: number; minY: number }
): { startGx: number; startGy: number; visibleCols: number; visibleRows: number } {
  const pitch = CELL_SIZE + CELL_GAP;

  return {
    startGx: boundsOrigin.minX + Math.floor(offset.x / pitch) - 1,
    startGy: boundsOrigin.minY + Math.floor(offset.y / pitch) - 1,
    visibleCols: Math.ceil(viewportSize.width / pitch) + 3,
    visibleRows: Math.ceil(viewportSize.height / pitch) + 3,
  };
}