import React from 'react';
import type { GridBounds, Pos } from '../types/circuit';
import { gridToSvg, inBounds } from '../utils/gridGeometry';
import styles from './GridCellHitArea.module.scss';

export interface GridCellHitAreaProps {
  /** 表示範囲（マス） */
  visible: GridBounds;
  cellSize: number;
  /**
   * マス（"x,y"）→ ホバーで出す説明（目印の説明）。そのマスだけ当たり判定の rect を別に置き、<title> を描く。
   * 目印（GridMarkers）はポインタのイベントを受けないので、自分の <title> ではホバーされないため
   */
  titles?: Map<string, string>;
  /**
   * 地（表示範囲を覆う rect）のクリック。マスはポインタの座標から求める（useGridInteraction の handleSurfaceClick）。
   * 省略できるのは描画だけを確かめる場合（rect は click を <svg> に伝えないので、省略すると地の click は何もしない）
   */
  onSurfaceClick?: (event: React.MouseEvent) => void;
  /** 目印の説明を持つマスのクリック */
  onCellClick?: (pos: Pos) => void;
}

/**
 * GridCellHitArea — マスのクリックを受ける透明な当たり判定。表示範囲を 1 枚で覆い、目印の説明を持つマスだけ別に置く。
 * クリックは <svg> に伝えない（<svg> に届いた click は背景のクリック）
 */
export const GridCellHitArea = React.memo(function GridCellHitArea({
  visible,
  cellSize,
  titles,
  onSurfaceClick,
  onCellClick,
}: GridCellHitAreaProps): React.ReactNode {
  const { x: x0, y: y0 } = gridToSvg(visible.minX, visible.minY, cellSize);
  const { x: x1, y: y1 } = gridToSvg(
    visible.maxX + 1,
    visible.maxY + 1,
    cellSize
  );
  return (
    <g>
      <rect
        x={x0}
        y={y0}
        width={x1 - x0}
        height={y1 - y0}
        className={styles.hit}
        data-grid-hit=""
        onClick={(e) => {
          e.stopPropagation();
          onSurfaceClick?.(e);
        }}
      />
      {[...(titles ?? [])].map(([key, title]) => {
        const [gx, gy] = key.split(',').map(Number);
        if (!inBounds(gx, gy, visible)) return null;
        const { x, y } = gridToSvg(gx, gy, cellSize);
        return (
          <rect
            key={key}
            x={x}
            y={y}
            width={cellSize}
            height={cellSize}
            className={styles.hit}
            data-cell={key}
            onClick={(e) => {
              e.stopPropagation();
              onCellClick?.({ x: gx, y: gy });
            }}
          >
            <title>{title}</title>
          </rect>
        );
      })}
    </g>
  );
});
