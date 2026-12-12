import React from 'react';
import type { CellStateMap, Pos } from '../types/circuit';
import { cx } from '../../lib/class-names';
import {
  CELL_LABEL_BASELINE_OFFSET,
  cellCenter,
  gridToSvg,
} from '../utils/gridGeometry';
import styles from './GridCells.module.scss';

export interface GridCellsProps {
  allCoords: { x: number; y: number }[];
  cellSet: Set<string>;
  cellStates: CellStateMap;
  selectedSet: Set<string>;
  cellSize: number;
  showLabels: boolean;
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
}

/** GridCells — グリッド上のセルを描画するコンポーネント */
export function GridCells({
  allCoords,
  cellSet,
  cellStates,
  selectedSet,
  cellSize,
  showLabels,
  handleCellClick,
}: GridCellsProps): React.ReactNode {
  return (
    <>
      {allCoords.map(({ x: gx, y: gy }) => {
        const key = `${gx},${gy}`;
        const exists = cellSet.has(key);
        const state = cellStates.get(key) ?? false;
        const isActive = exists && state;
        const isSelected = selectedSet.has(key);
        const { x, y } = gridToSvg(gx, gy, cellSize);
        const { cx: centerX, cy: centerY } = cellCenter(gx, gy, cellSize);

        return (
          <g key={key}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={cx(
                styles.cell,
                isActive && styles.active,
                isSelected && styles.selected
              )}
            />
            {showLabels && (
              <text
                x={centerX}
                y={centerY + CELL_LABEL_BASELINE_OFFSET}
                textAnchor="middle"
                className={styles.label}
              >
                {gx},{gy}
              </text>
            )}
            {/* 座標ラベルなどの子要素のクリックを拾うための透明な当たり判定レイヤー */}
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={styles.hit}
              data-cell={key}
              onClick={(e) => {
                e.stopPropagation();
                handleCellClick({ x: gx, y: gy }, true);
              }}
            />
          </g>
        );
      })}
    </>
  );
}
