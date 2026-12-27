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
  cellSize: number;
  showLabels: boolean;
  /**
   * 当たり判定の矩形を描いてクリックを受けるか（既定 true）。false なら描かず、クリックは下へ透過する
   * （コンソールのウィンドウのように、表示だけに使う場合）
   */
  interactive?: boolean;
  /**
   * マス（"x,y"）→ ホバーで出す説明（目印の説明）。当たり判定の矩形の中に <title> として描く。
   * 目印（GridMarkers）はポインタのイベントを受けないので、自分の <title> ではホバーされないため
   */
  titles?: Map<string, string>;
  handleCellClick?: (pos: Pos, cellExists: boolean) => void;
}

/** GridCells — グリッド上のセルを描画するコンポーネント */
export function GridCells({
  allCoords,
  cellSet,
  cellStates,
  cellSize,
  showLabels,
  interactive = true,
  titles,
  handleCellClick,
}: GridCellsProps): React.ReactNode {
  return (
    <>
      {allCoords.map(({ x: gx, y: gy }) => {
        const key = `${gx},${gy}`;
        const exists = cellSet.has(key);
        const state = cellStates.get(key) ?? false;
        const isActive = exists && state;
        const { x, y } = gridToSvg(gx, gy, cellSize);
        const { cx: centerX, cy: centerY } = cellCenter(gx, gy, cellSize);
        const title = titles?.get(key);

        return (
          <g key={key}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={cx(styles.cell, isActive && styles.active)}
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
            {interactive && (
              <rect
                x={x}
                y={y}
                width={cellSize}
                height={cellSize}
                className={styles.hit}
                data-cell={key}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCellClick?.({ x: gx, y: gy }, true);
                }}
              >
                {title !== undefined && <title>{title}</title>}
              </rect>
            )}
          </g>
        );
      })}
    </>
  );
}
