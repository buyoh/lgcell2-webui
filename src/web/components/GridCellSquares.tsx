import React from 'react';
import type { CellStateMap, Pos } from '../types/circuit';
import { cx } from '../../lib/class-names';
import { gridToSvg, posKey } from '../utils/gridGeometry';
import styles from './GridCellSquares.module.scss';

export interface GridCellSquaresProps {
  /** 描くセルの座標（すべて実在するセルとして描く） */
  cells: readonly Pos[];
  cellStates: CellStateMap;
  cellSize: number;
}

/**
 * GridCellSquares — 渡された座標のセルを正方形（地の色と枠線、アクティブなら状態の色）で描く。表示だけ
 * （当たり判定・座標ラベルは描かない）。コンソールのウィンドウが、回路の形を見せるのに使う
 */
export function GridCellSquares({
  cells,
  cellStates,
  cellSize,
}: GridCellSquaresProps): React.ReactNode {
  return (
    <>
      {cells.map(({ x: gx, y: gy }) => {
        const key = posKey(gx, gy);
        const { x, y } = gridToSvg(gx, gy, cellSize);
        return (
          <rect
            key={key}
            x={x}
            y={y}
            width={cellSize}
            height={cellSize}
            className={cx(
              styles.cell,
              (cellStates.get(key) ?? false) && styles.active
            )}
            data-cell-square={key}
          />
        );
      })}
    </>
  );
}
