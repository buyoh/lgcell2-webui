export const CELL_SIZE = 60;
export const CELL_GAP = 0;
export const PADDING = 0;
export const ARROW_OFFSET = CELL_SIZE / 2 + 4;

/** グリッド座標をSVG座標に変換する。グリッド座標 (0,0) が常に SVG 座標 (0,0) に対応する絶対座標体系。 */
export function gridToSvg(
  gx: number,
  gy: number,
  cellSize: number = CELL_SIZE
): { x: number; y: number } {
  return {
    x: PADDING + gx * (cellSize + CELL_GAP),
    y: PADDING + gy * (cellSize + CELL_GAP),
  };
}

/** グリッド座標からセル中心のSVG座標を取得する。 */
export function cellCenter(
  gx: number,
  gy: number,
  cellSize: number = CELL_SIZE
): { cx: number; cy: number } {
  const { x, y } = gridToSvg(gx, gy, cellSize);
  return { cx: x + cellSize / 2, cy: y + cellSize / 2 };
}

/** viewBox から可視セル範囲の開始座標と描画数を求める。絶対グリッド座標ベース。 */
export function getVisibleGridRange(
  offset: { x: number; y: number },
  viewportSize: { width: number; height: number },
  cellSize: number = CELL_SIZE
): { startGx: number; startGy: number; visibleCols: number; visibleRows: number } {
  const pitch = cellSize + CELL_GAP;

  return {
    startGx: Math.floor(offset.x / pitch) - 1,
    startGy: Math.floor(offset.y / pitch) - 1,
    visibleCols: Math.ceil(viewportSize.width / pitch) + 3,
    visibleRows: Math.ceil(viewportSize.height / pitch) + 3,
  };
}