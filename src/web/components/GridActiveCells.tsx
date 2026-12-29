import React from 'react';
import type { CellStateMap, GridBounds, Pos } from '../types/circuit';
import { gridToSvg, inBounds, posKey } from '../utils/gridGeometry';
import styles from './GridActiveCells.module.scss';

export interface GridActiveCellsProps {
  /** 実在するセルの全部（表示範囲で絞るのはこの部品の中） */
  cells: readonly Pos[];
  cellStates: CellStateMap;
  /** 表示範囲（マス） */
  visible: GridBounds;
  cellSize: number;
}

/**
 * GridActiveCells — 表示範囲の中のアクティブな実在するセルを、状態の色の正方形で描く。
 * 非アクティブのセルは地（GridSurface）と同じ見た目なので描かない
 */
export const GridActiveCells = React.memo(function GridActiveCells({
  cells,
  cellStates,
  visible,
  cellSize,
}: GridActiveCellsProps): React.ReactNode {
  return (
    <g pointerEvents="none">
      {cells.map(({ x: gx, y: gy }) => {
        const key = posKey(gx, gy);
        if (!inBounds(gx, gy, visible) || !(cellStates.get(key) ?? false)) {
          return null;
        }
        const { x, y } = gridToSvg(gx, gy, cellSize);
        return (
          <rect
            key={key}
            x={x}
            y={y}
            width={cellSize}
            height={cellSize}
            className={styles.activeCell}
            data-active-cell={key}
          />
        );
      })}
    </g>
  );
});
