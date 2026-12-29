import React from 'react';
import type { GridBounds } from '../types/circuit';
import { gridToSvg } from '../utils/gridGeometry';
import styles from './GridSurface.module.scss';

export interface GridSurfaceProps {
  /** 表示範囲（マス） */
  visible: GridBounds;
  cellSize: number;
}

/**
 * GridSurface — グリッドの地と行・列の線。マスを要素にせず、表示範囲を rect 1 枚と path 1 つで描く。
 * ポインタのイベントは受けない（クリックは GridCellHitArea が受ける）。
 * マスの間に隙間がない（CELL_GAP = 0）ことを前提に、ピッチごとに 1 本の線を引く
 */
export const GridSurface = React.memo(function GridSurface({
  visible,
  cellSize,
}: GridSurfaceProps): React.ReactNode {
  const { x: x0, y: y0 } = gridToSvg(visible.minX, visible.minY, cellSize);
  const { x: x1, y: y1 } = gridToSvg(
    visible.maxX + 1,
    visible.maxY + 1,
    cellSize
  );
  const parts: string[] = [];
  for (let gx = visible.minX; gx <= visible.maxX + 1; gx++) {
    parts.push(`M${gridToSvg(gx, 0, cellSize).x} ${y0}V${y1}`);
  }
  for (let gy = visible.minY; gy <= visible.maxY + 1; gy++) {
    parts.push(`M${x0} ${gridToSvg(0, gy, cellSize).y}H${x1}`);
  }
  return (
    <g pointerEvents="none" data-grid-surface="">
      <rect
        x={x0}
        y={y0}
        width={x1 - x0}
        height={y1 - y0}
        className={styles.surface}
      />
      <path d={parts.join('')} className={styles.lines} />
    </g>
  );
});
