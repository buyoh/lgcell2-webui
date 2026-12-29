import React from 'react';
import type { Pos } from '../types/circuit';
import { gridToSvg } from '../utils/gridGeometry';
import styles from './GridSelection.module.scss';

export interface GridSelectionProps {
  /** 選択中のセル */
  selectedCells: Pos[];
  cellSize: number;
}

/**
 * GridSelection — 選択中のセルの枠を描く。
 * ワイヤ・UI パーツ・問題の枠に隠れないよう、GridView の前面（移動中のゴースト・矩形選択の直下）に置く。
 */
export const GridSelection = React.memo(function GridSelection({
  selectedCells,
  cellSize,
}: GridSelectionProps): React.ReactNode {
  return (
    // 最前面にあるため、クリックを奪うとセルや部品の操作ができなくなる。ポインタのイベントを受けない
    <g pointerEvents="none">
      {/* 暗い縁取りを下に敷き、明るい地・ワイヤの上でも金の枠が埋もれないようにする。
          縁取りはセルの外へはみ出すため、全セルの縁取りを先に描き、隣のセルの縁取りが金の枠を欠けさせないようにする */}
      <g>
        {selectedCells.map(({ x: gx, y: gy }) => {
          const { x, y } = gridToSvg(gx, gy, cellSize);
          return (
            <rect
              key={`${gx},${gy}`}
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={styles.halo}
            />
          );
        })}
      </g>
      <g>
        {selectedCells.map(({ x: gx, y: gy }) => {
          const { x, y } = gridToSvg(gx, gy, cellSize);
          return (
            <rect
              key={`${gx},${gy}`}
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={styles.frame}
              data-selected-pos={`${gx},${gy}`}
            />
          );
        })}
      </g>
    </g>
  );
});
