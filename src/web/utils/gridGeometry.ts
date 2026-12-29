import type { GridBounds } from '../types/circuit';

export const DEFAULT_CELL_SIZE = 60;
/** セルサイズの下限・上限（px）。ズーム・Size 入力・cellSizeAtom で共有する */
export const MIN_CELL_SIZE = 16;
export const MAX_CELL_SIZE = 256;
export const CELL_GAP = 0;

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
    x: gx * (cellSize + CELL_GAP),
    y: gy * (cellSize + CELL_GAP),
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

/**
 * 画面の座標（clientX / clientY）を SVG の座標に変換する。
 * グリッドの <svg> は viewBox = 要素の大きさで 1:1 なので、要素の左上を引いて offset を足す
 */
export function clientToSvgPoint(
  client: { clientX: number; clientY: number },
  svgRect: { left: number; top: number },
  offset: { x: number; y: number }
): { x: number; y: number } {
  return {
    x: client.clientX - svgRect.left + offset.x,
    y: client.clientY - svgRect.top + offset.y,
  };
}

/** マス (gx, gy) が範囲（両端を含む）の中にあるか */
export function inBounds(gx: number, gy: number, bounds: GridBounds): boolean {
  return (
    gx >= bounds.minX &&
    gx <= bounds.maxX &&
    gy >= bounds.minY &&
    gy <= bounds.maxY
  );
}

/** SVG 座標をグリッド座標に変換する。 */
export function svgToGrid(
  svgX: number,
  svgY: number,
  cellSize: number = DEFAULT_CELL_SIZE
): { gx: number; gy: number } {
  const pitch = cellSize + CELL_GAP;
  return {
    gx: Math.floor(svgX / pitch),
    gy: Math.floor(svgY / pitch),
  };
}

/** 表示範囲の左上（offset、SVG 座標）と大きさから、可視セル範囲の開始座標と描画数を求める。 */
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

/** 表示範囲の中央のセル。offset は表示範囲の左上（SVG 座標）、width / height は表示範囲の大きさ（px） */
export function viewportCenterCell(
  offset: { x: number; y: number },
  cellSize: number,
  width: number,
  height: number
): { x: number; y: number } {
  const { gx, gy } = svgToGrid(
    offset.x + width / 2,
    offset.y + height / 2,
    cellSize
  );
  return { x: gx, y: gy };
}

/** セルサイズを範囲内に収める。有限値でなければ null を返す（呼び出し側は更新しない） */
export function clampCellSize(size: number): number | null {
  if (!Number.isFinite(size)) return null;
  return Math.min(MAX_CELL_SIZE, Math.max(MIN_CELL_SIZE, size));
}

// ===== SVG 描画定数（座標計算に使う値。色・線幅・文字サイズは各コンポーネントの .module.scss） =====

/** セル座標ラベルのベースライン位置（セル中心からの y オフセット, px） */
export const CELL_LABEL_BASELINE_OFFSET = 4;
/** サブ回路ポートの IN / OUT ラベル位置（セル中心からの y オフセット, px） */
export const SUB_PORT_LABEL_OFFSET = -8;
/** UI パーツのボタンの略号の位置（セル中心からの y オフセット, px）。中央の座標ラベルと重ならないよう上にずらす */
export const PART_LABEL_OFFSET = SUB_PORT_LABEL_OFFSET;
/** ボタンの矩形をセルの内側へ寄せる量（セルの大きさに対する比） */
export const PART_BUTTON_INSET_RATIO = 0.12;
/** ボタンの角丸の半径（セルの大きさに対する比） */
export const PART_BUTTON_RADIUS_RATIO = 0.12;
/** ライトの円の半径（セルの大きさに対する比） */
export const PART_LIGHT_RADIUS_RATIO = 0.2;
/** cell_color3_light の目印の端子の点の半径（セルの大きさに対する比） */
export const MARKER_TERMINAL_DOT_RADIUS_RATIO = 0.07;
/** tester の目印の菱形をセルの内側へ寄せる量（セルの大きさに対する比） */
export const MARKER_TESTER_INSET_RATIO = 0.1;
/** cell_color3_light の目印の 2×2 の枠をセルの内側へ寄せる量（セルの大きさに対する比） */
export const MARKER_COLOR3_FRAME_INSET_RATIO = 0.04;
/** モジュール名ラベル位置（モジュール枠の上辺からの y オフセット, px） */
export const MODULE_LABEL_OFFSET = -4;
/** 帯の外の斜線の間隔（px） */
export const BAND_HATCH_SIZE = 8;
/** 問題のセルの枠をセルの内側へ寄せる量（px） */
export const PROBLEM_MARK_INSET = 2;
/** 箱の中のポート番号の、壁からの距離（px） */
export const PORT_INDEX_INSET_X = 4;
/** 箱の中のポート番号のベースライン（セルの上辺からの y オフセット, px） */
export const PORT_INDEX_BASELINE = 12;
/** モジュールのラベルのタブの高さ（px） */
export const MODULE_LABEL_HEIGHT = 14;
/** ラベルのタブの文字の左余白（px） */
export const MODULE_LABEL_PADDING_X = 6;
/** ラベルのタブの文字のベースライン（タブの下辺からの y オフセット, px） */
export const MODULE_LABEL_BASELINE = -3;
/** ラベルのタブの幅の見積もり（1 文字あたりの px）。SVG の文字幅は描くまで分からないため、概算で決める */
export const MODULE_LABEL_CHAR_WIDTH = 6;
/** 置けないゴーストの理由の帯の高さ（px）と、箱の下辺からの距離（px） */
export const GHOST_REASON_HEIGHT = 18;
export const GHOST_REASON_GAP = 4;
/** 置けない理由の文字のベースライン（帯の上辺からの y オフセット, px） */
export const GHOST_REASON_BASELINE = 13;
/** 置けない理由の帯の幅の見積もり（1 文字あたりの px。日本語を想定） */
export const GHOST_REASON_CHAR_WIDTH = 11;
/** ワイヤの矢頭マーカーの寸法（userSpaceOnUse, px） */
export const ARROW_MARKER = {
  width: 16,
  height: 12,
  refX: 8,
  refY: 6,
} as const;
