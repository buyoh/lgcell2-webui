import React, { useMemo } from 'react';
import type { ConsoleComponentOf } from '../types/console';
import type { CellStateMap, Circuit } from '../types/circuit';
import type { ConsoleComponentDisplay } from '../services/console-display';
import {
  MAX_WINDOW_CELLS,
  labelFontSize,
  regionSize,
  segmentIntersectsRegion,
} from '../utils/console-geometry';
import { DEFAULT_CELL_SIZE, posKey } from '../utils/gridGeometry';
import { GridCells } from './GridCells';
import { GridWires } from './GridWires';
import { GridParts } from './GridParts';
import styles from './ConsoleWindow.module.scss';

export interface ConsoleWindowProps {
  component: ConsoleComponentOf<'window'>;
  display: Extract<ConsoleComponentDisplay, { type: 'window' }>;
  scale: number;
  frameProps: React.SVGProps<SVGGElement>;
  name: string;
  /** ルート回路（Main）のパース済みデータ */
  rootCircuit: Circuit;
  /** ルートのセルの値（停止中は空） */
  rootCells: CellStateMap;
}

const NO_STATES: CellStateMap = new Map();

/**
 * ConsoleWindow — ルート回路の領域（region）を映すウィンドウ。表示のみ（中の UI パーツは押せない）。
 * 入れ子の svg の viewBox を領域にし、縦横比を保って部品の矩形に収める（はみ出した部分は切る）。
 * 描くのは領域の中にある回路のセルと、領域と交わるワイヤ・UI パーツだけ
 */
export function ConsoleWindow({
  component,
  display,
  scale,
  frameProps,
  name,
  rootCircuit,
  rootCells,
}: ConsoleWindowProps): React.ReactNode {
  const [x, y] = component.pos;
  const [w, h] = component.size;
  const { region } = component;
  const [cols, rows] = regionSize(region);
  const valid = cols > 0 && rows > 0;
  const tooLarge = valid && cols * rows > MAX_WINDOW_CELLS;
  const fontSize = labelFontSize(h, scale);
  const c = DEFAULT_CELL_SIZE;

  const content = useMemo(() => {
    if (!valid || tooLarge) return null;
    const inside = (p: { x: number; y: number }) =>
      p.x >= region.min[0] &&
      p.x <= region.max[0] &&
      p.y >= region.min[1] &&
      p.y <= region.max[1];
    const cells = rootCircuit.cells.filter(inside);
    return {
      cells,
      cellSet: new Set(cells.map((p) => posKey(p.x, p.y))),
      wires: rootCircuit.wires.filter((wire) =>
        segmentIntersectsRegion(
          [wire.src.x, wire.src.y],
          [wire.dst.x, wire.dst.y],
          region
        )
      ),
      parts: rootCircuit.parts.filter((p) => inside(p.pos)),
    };
  }, [valid, tooLarge, region, rootCircuit]);

  return (
    <g {...frameProps} role="img" aria-label={name}>
      <title>{[name, ...display.problems].join('\n')}</title>
      <rect x={x} y={y} width={w} height={h} className={styles.frame} />
      {content && (
        <svg
          x={x}
          y={y}
          width={w}
          height={h}
          viewBox={`${region.min[0] * c} ${region.min[1] * c} ${cols * c} ${rows * c}`}
          preserveAspectRatio="xMidYMid meet"
          className={styles.content}
          data-console-window-content=""
        >
          <GridCells
            allCoords={content.cells}
            cellSet={content.cellSet}
            cellStates={rootCells ?? NO_STATES}
            cellSize={c}
            showLabels={false}
            interactive={false}
          />
          <GridWires wires={content.wires} cellSize={c} />
          <GridParts
            parts={content.parts}
            cellStates={rootCells ?? NO_STATES}
            cellSize={c}
            showLabels={false}
          />
        </svg>
      )}
      {tooLarge && (
        <text
          x={x + w / 2}
          y={y + h / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize * 0.7}
          className={styles.placeholder}
        >
          {`領域が広すぎるため表示しません（${cols} × ${rows}）`}
        </text>
      )}
      {component.label && (
        <text
          x={x + w / 2}
          y={y >= fontSize ? y - fontSize * 0.2 : y + fontSize}
          textAnchor="middle"
          fontSize={fontSize}
          className={styles.label}
        >
          {component.label}
        </text>
      )}
    </g>
  );
}
