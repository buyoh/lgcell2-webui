import React from 'react';
import type {
  CellStateMap,
  ComponentMarker,
  MarkerKind,
} from '../types/circuit';
import { cx } from '../../lib/class-names';
import {
  COLOR3_NAME,
  color3BlankCell,
  color3Of,
  color3TerminalCells,
  type Color3Index,
} from '../utils/color3-light';
import {
  MARKER_COLOR3_FRAME_INSET_RATIO,
  MARKER_TERMINAL_DOT_RADIUS_RATIO,
  MARKER_TESTER_INSET_RATIO,
  PART_BUTTON_INSET_RATIO,
  PART_BUTTON_RADIUS_RATIO,
  PART_LABEL_OFFSET,
  PART_LIGHT_RADIUS_RATIO,
  cellCenter,
  gridToSvg,
  posKey,
} from '../utils/gridGeometry';
import { color3Classes } from './console-lamp';
import { MARKER_ABBREVIATION, MARKER_LABEL } from './marker-labels';
import styles from './GridMarkers.module.scss';

/** 目印の種類 → 配色クラス（目印の <g> に付ける） */
export const MARKER_KIND_CLASS: Record<MarkerKind, string | undefined> = {
  generator: styles.input,
  rand_in: styles.input,
  clock: styles.input,
  tester: styles.tester,
  cell_color3_light: styles.color3Light,
};

/** cell_color3_light の色の番号 → 右下の円の塗りのクラス */
export const MARKER_COLOR3_CLASS: Record<Color3Index, string | undefined> =
  color3Classes(styles);

/** cell_color3_light の端子（R・G・B の順）の点のクラス */
const TERMINAL_CLASSES = [
  styles.terminalR,
  styles.terminalG,
  styles.terminalB,
] as const;

export interface GridMarkersProps {
  markers: ComponentMarker[];
  cellStates: CellStateMap;
  cellSize: number;
  showLabels: boolean;
}

/** 描く順（後ろが上）。入力の目印 → tester → cell_color3_light */
const DRAW_ORDER: Record<MarkerKind, number> = {
  generator: 0,
  rand_in: 0,
  clock: 0,
  tester: 1,
  cell_color3_light: 2,
};

function posText(marker: ComponentMarker): string {
  return `(${marker.pos.x}, ${marker.pos.y})`;
}

/** cell_color3_light の今の色。3 端子の値が 1 つでも読めなければ null（値なし） */
function color3IndexOf(
  marker: ComponentMarker,
  cellStates: CellStateMap
): Color3Index | null {
  const values = color3TerminalCells(marker.pos.x, marker.pos.y).map(([x, y]) =>
    cellStates.get(posKey(x, y))
  );
  const [r, g, b] = values;
  if (r === undefined || g === undefined || b === undefined) return null;
  return color3Of(r, g, b);
}

/** 目印の <title> */
function titleOf(marker: ComponentMarker, color3: Color3Index | null): string {
  const head = `${MARKER_LABEL[marker.kind]} ${posText(marker)}`;
  switch (marker.kind) {
    case 'generator':
      return `${head}: ${marker.pattern}${marker.loop ? ' loop' : ''}`;
    case 'tester':
      return `${head}: ${marker.expected}${marker.loop ? ' loop' : ''}${
        marker.instance ? ` in ${marker.instance}` : ''
      }`;
    case 'clock':
      return `${head}: ${marker.interval} s`;
    case 'cell_color3_light':
      return color3 === null ? head : `${head}: ${COLOR3_NAME[color3]}`;
    case 'rand_in':
      return head;
  }
}

/** 略号（showLabels のとき）。ボタンの略号と同じ位置（セルの中心より上）に描く */
function MarkerLabel({
  marker,
  cellSize,
}: {
  marker: ComponentMarker;
  cellSize: number;
}): React.ReactNode {
  const text = MARKER_ABBREVIATION[marker.kind];
  if (text === null) return null;
  const { cx: centerX, cy: centerY } = cellCenter(
    marker.pos.x,
    marker.pos.y,
    cellSize
  );
  return (
    <text
      x={centerX}
      y={centerY + PART_LABEL_OFFSET}
      textAnchor="middle"
      className={styles.label}
    >
      {text}
    </text>
  );
}

/** 目印の図形（略号・<title> を除く） */
function MarkerShape({
  marker,
  cellSize,
  color3,
}: {
  marker: ComponentMarker;
  cellSize: number;
  color3: Color3Index | null;
}): React.ReactNode {
  const { x, y } = gridToSvg(marker.pos.x, marker.pos.y, cellSize);
  switch (marker.kind) {
    case 'generator':
    case 'rand_in':
    case 'clock': {
      // ボタンと同じ大きさの角丸の四角（入力の形）
      const inset = cellSize * PART_BUTTON_INSET_RATIO;
      return (
        <rect
          x={x + inset}
          y={y + inset}
          width={cellSize - inset * 2}
          height={cellSize - inset * 2}
          rx={cellSize * PART_BUTTON_RADIUS_RATIO}
          className={styles.shape}
        />
      );
    }
    case 'tester': {
      // 菱形（出力の形。ライトの円と見分ける）
      const inset = cellSize * MARKER_TESTER_INSET_RATIO;
      const { cx: centerX, cy: centerY } = cellCenter(
        marker.pos.x,
        marker.pos.y,
        cellSize
      );
      const points = [
        [centerX, y + inset],
        [x + cellSize - inset, centerY],
        [centerX, y + cellSize - inset],
        [x + inset, centerY],
      ]
        .map(([px, py]) => `${px},${py}`)
        .join(' ');
      return <polygon points={points} className={styles.shape} />;
    }
    case 'cell_color3_light': {
      // 2×2 の枠、端子の隅の色の点、右下のマスに今の色の円
      const inset = cellSize * MARKER_COLOR3_FRAME_INSET_RATIO;
      const dot = cellSize * MARKER_TERMINAL_DOT_RADIUS_RATIO;
      const [bx, by] = color3BlankCell(marker.pos.x, marker.pos.y);
      const blank = cellCenter(bx, by, cellSize);
      return (
        <>
          <rect
            x={x + inset}
            y={y + inset}
            width={cellSize * 2 - inset * 2}
            height={cellSize * 2 - inset * 2}
            className={styles.shape}
          />
          {color3TerminalCells(marker.pos.x, marker.pos.y).map(
            ([tx, ty], i) => {
              const corner = gridToSvg(tx, ty, cellSize);
              return (
                <circle
                  key={i}
                  cx={corner.x + dot * 2}
                  cy={corner.y + dot * 2}
                  r={dot}
                  className={TERMINAL_CLASSES[i]}
                />
              );
            }
          )}
          <circle
            cx={blank.cx}
            cy={blank.cy}
            r={cellSize * PART_LIGHT_RADIUS_RATIO}
            className={cx(
              styles.color3Lamp,
              color3 === null ? styles.color3Off : MARKER_COLOR3_CLASS[color3]
            )}
          />
        </>
      );
    }
  }
}

/**
 * GridMarkers — UI パーツ以外のコンポーネント（generator / tester / rand_in / clock / cell_color3_light）を
 * 目印として描く。塗らずに枠と略号だけを描き（セルの値の色を隠さない）、ポインタのイベントを受けない
 * （下のセルのクリック・矩形選択をそのまま通す）
 */
export function GridMarkers({
  markers,
  cellStates,
  cellSize,
  showLabels,
}: GridMarkersProps): React.ReactNode {
  const ordered = markers
    .map((marker, index) => ({ marker, index }))
    .sort(
      (a, b) =>
        DRAW_ORDER[a.marker.kind] - DRAW_ORDER[b.marker.kind] ||
        a.index - b.index
    );
  return (
    <>
      {ordered.map(({ marker, index }) => {
        const color3 =
          marker.kind === 'cell_color3_light'
            ? color3IndexOf(marker, cellStates)
            : null;
        return (
          <g
            key={`${marker.kind}-${index}`}
            data-component={marker.kind}
            data-component-pos={`${marker.pos.x},${marker.pos.y}`}
            data-color3={
              marker.kind === 'cell_color3_light'
                ? color3 === null
                  ? 'none'
                  : `color3-${color3}`
                : undefined
            }
            pointerEvents="none"
            className={MARKER_KIND_CLASS[marker.kind]}
          >
            <title>{titleOf(marker, color3)}</title>
            <MarkerShape marker={marker} cellSize={cellSize} color3={color3} />
            {showLabels && <MarkerLabel marker={marker} cellSize={cellSize} />}
          </g>
        );
      })}
    </>
  );
}
