export const DEFAULT_CELL_SIZE = 60;
export const CELL_GAP = 0;
export const PADDING = 0;

/** セル座標を "x,y" 形式の文字列キーに変換する。 */
export function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** グリッド座標をSVG座標に変換する。 */
export function gridToSvg(
  gx: number,
  gy: number,
  cellSize: number = DEFAULT_CELL_SIZE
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
  cellSize: number = DEFAULT_CELL_SIZE
): { cx: number; cy: number } {
  const { x, y } = gridToSvg(gx, gy, cellSize);
  return { cx: x + cellSize / 2, cy: y + cellSize / 2 };
}

/** SVG 座標をグリッド座標に変換する。 */
export function svgToGrid(
  svgX: number,
  svgY: number,
  cellSize: number = DEFAULT_CELL_SIZE
): { gx: number; gy: number } {
  const pitch = cellSize + CELL_GAP;
  return {
    gx: Math.floor((svgX - PADDING) / pitch),
    gy: Math.floor((svgY - PADDING) / pitch),
  };
}

/** viewBox から可視セル範囲の開始座標と描画数を求める。 */
export function getVisibleGridRange(
  offset: { x: number; y: number },
  viewportSize: { width: number; height: number },
  cellSize: number = DEFAULT_CELL_SIZE
): {
  startGx: number;
  startGy: number;
  visibleCols: number;
  visibleRows: number;
} {
  const pitch = cellSize + CELL_GAP;

  return {
    startGx: Math.floor(offset.x / pitch) - 1,
    startGy: Math.floor(offset.y / pitch) - 1,
    visibleCols: Math.ceil(viewportSize.width / pitch) + 3,
    visibleRows: Math.ceil(viewportSize.height / pitch) + 3,
  };
}
