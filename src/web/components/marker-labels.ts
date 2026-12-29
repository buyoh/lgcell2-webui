import type {
  CellStateMap,
  ComponentMarker,
  MarkerKind,
} from '../types/circuit';
import {
  COLOR3_NAME,
  color3BlankCell,
  color3Of,
  color3TerminalCells,
  type Color3Index,
} from '../utils/color3-light';
import { posKey } from '../utils/gridGeometry';

/** 目印の表示名（グリッドの <title>） */
export const MARKER_LABEL: Record<MarkerKind, string> = {
  generator: 'Generator',
  tester: 'Tester',
  rand_in: 'Random',
  clock: 'Clock',
  cell_color3_light: 'Color light',
};

/**
 * 目印の略号（showLabels のとき目印の上に描く）。cell_color3_light は文字を描かないので null。
 * ボタンの略号（T / P / H）と重ならないものを選ぶ。rand_in に R を使わないのは cell_color3_light の R の端子と紛れるため
 */
export const MARKER_ABBREVIATION: Record<MarkerKind, string | null> = {
  generator: 'G',
  tester: 'V',
  rand_in: '?',
  clock: 'C',
  cell_color3_light: null,
};

/** cell_color3_light の今の色。3 端子の値が 1 つでも読めなければ null（値なし） */
export function markerColor3Index(
  marker: ComponentMarker,
  cellStates: CellStateMap
): Color3Index | null {
  const [r, g, b] = color3TerminalCells(marker.pos.x, marker.pos.y).map(
    ([x, y]) => cellStates.get(posKey(x, y))
  );
  if (r === undefined || g === undefined || b === undefined) return null;
  return color3Of(r, g, b);
}

/** 目印の説明（ホバーで出す <title> の文） */
export function markerTitle(
  marker: ComponentMarker,
  cellStates: CellStateMap
): string {
  const head = `${MARKER_LABEL[marker.kind]} (${marker.pos.x}, ${marker.pos.y})`;
  switch (marker.kind) {
    case 'generator':
      return `${head}: ${marker.pattern}${marker.loop ? ' loop' : ''}`;
    case 'tester':
      return `${head}: ${marker.expected}${marker.loop ? ' loop' : ''}${
        marker.instance ? ` in ${marker.instance}` : ''
      }`;
    case 'clock':
      return `${head}: ${marker.interval} s`;
    case 'cell_color3_light': {
      const color3 = markerColor3Index(marker, cellStates);
      return color3 === null ? head : `${head}: ${COLOR3_NAME[color3]}`;
    }
    case 'rand_in':
      return head;
  }
}

/** 目印が説明を出すマス。cell_color3_light は占有マス（3 端子と右下）、ほかは pos の 1 マス */
function markerSquares(marker: ComponentMarker): [number, number][] {
  const { x, y } = marker.pos;
  return marker.kind === 'cell_color3_light'
    ? [...color3TerminalCells(x, y), color3BlankCell(x, y)]
    : [[x, y]];
}

/**
 * マス（posKey）→ そのマスの目印の説明。1 つのマスに複数の目印があれば改行でつなぐ。
 * 目印はポインタのイベントを受けないので、説明はそのマスの当たり判定（GridCellHitArea）に描く
 */
export function markerDescriptions(
  markers: ComponentMarker[],
  cellStates: CellStateMap
): Map<string, string> {
  const map = new Map<string, string>();
  for (const marker of markers) {
    const title = markerTitle(marker, cellStates);
    for (const [x, y] of markerSquares(marker)) {
      const key = posKey(x, y);
      const prev = map.get(key);
      map.set(key, prev === undefined ? title : `${prev}\n${title}`);
    }
  }
  return map;
}
