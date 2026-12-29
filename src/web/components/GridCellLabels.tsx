import React from 'react';
import type { GridBounds } from '../types/circuit';
import {
  CELL_LABEL_BASELINE_OFFSET,
  cellCenter,
  posKey,
} from '../utils/gridGeometry';
import styles from './GridCellLabels.module.scss';

export interface GridCellLabelsProps {
  /** 表示範囲（マス） */
  visible: GridBounds;
  cellSize: number;
}

/** GridCellLabels — 表示範囲の全マスの座標ラベル。セルの状態に依存しない */
export const GridCellLabels = React.memo(function GridCellLabels({
  visible,
  cellSize,
}: GridCellLabelsProps): React.ReactNode {
  const labels: React.ReactNode[] = [];
  for (let gx = visible.minX; gx <= visible.maxX; gx++) {
    for (let gy = visible.minY; gy <= visible.maxY; gy++) {
      const { cx, cy } = cellCenter(gx, gy, cellSize);
      // 子を 1 つの文字列にする（テキストのノードを 1 つにする）
      labels.push(
        <text
          key={posKey(gx, gy)}
          x={cx}
          y={cy + CELL_LABEL_BASELINE_OFFSET}
          textAnchor="middle"
          className={styles.label}
        >
          {`${gx},${gy}`}
        </text>
      );
    }
  }
  return <g pointerEvents="none">{labels}</g>;
});
