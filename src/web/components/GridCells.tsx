import React from 'react';
import type { CellStateMap, Pos } from '../types/circuit';
import { cellCenter, gridToSvg } from '../utils/gridGeometry';
import { COLOR } from '../styles/colors';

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
        const { cx, cy } = cellCenter(gx, gy, cellSize);

        return (
          <g key={key}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              fill={isActive ? COLOR.cellActive : COLOR.cellInactive}
              stroke={isSelected ? COLOR.cellSelected : COLOR.cellStroke}
              strokeWidth={isSelected ? 3 : 1}
            />
            {showLabels && (
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fontSize="10"
                fill={COLOR.coordLabel}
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
              fill="transparent"
              style={{ cursor: 'pointer' }}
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
