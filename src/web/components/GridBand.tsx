import React, { useId } from 'react';
import type { GridBounds, SubPorts } from '../types/circuit';
import { BAND_HATCH_SIZE, gridToSvg } from '../utils/gridGeometry';
import { bandOf, bandOutsideRects } from '../utils/module-geometry';
import styles from './GridBand.module.scss';

export interface GridBandProps {
  /** 定義のポート（帯の境界） */
  subPorts: SubPorts;
  /** 描画するセルの範囲（グリッド座標） */
  visible: GridBounds;
  cellSize: number;
}

/**
 * GridBand — 定義の帯の外（ワイヤ・中のモジュールを置けない場所）を網掛けする。
 * 帯の外は辞書順の比較だけで決まるので、最大 4 つの矩形で描く（可視セル数に比例した要素を作らない）。
 * クリックを妨げない（pointer-events: none）
 */
export const GridBand = React.memo(function GridBand({
  subPorts,
  visible,
  cellSize,
}: GridBandProps): React.ReactNode {
  // マーカーと同じく、複数のグリッドで pattern の id が重複しないよう useId を使う
  const patternId = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-band-hatch`;
  const band = bandOf({
    in: subPorts.inputPorts.map((p): [number, number] => [p.x, p.y]),
    out: subPorts.outputPorts.map((p): [number, number] => [p.x, p.y]),
  });
  const rects = bandOutsideRects(band, visible);
  if (rects.length === 0) return null;

  return (
    <g pointerEvents="none" data-band-outside="">
      <defs>
        <pattern
          id={patternId}
          width={BAND_HATCH_SIZE}
          height={BAND_HATCH_SIZE}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect
            width={BAND_HATCH_SIZE}
            height={BAND_HATCH_SIZE}
            className={styles.hatchFill}
          />
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={BAND_HATCH_SIZE}
            className={styles.hatchLine}
          />
        </pattern>
      </defs>
      {rects.map((r) => {
        const topLeft = gridToSvg(r.minX, r.minY, cellSize);
        return (
          <rect
            key={`${r.minX},${r.minY},${r.maxX},${r.maxY}`}
            x={topLeft.x}
            y={topLeft.y}
            width={(r.maxX - r.minX + 1) * cellSize}
            height={(r.maxY - r.minY + 1) * cellSize}
            fill={`url(#${patternId})`}
            data-band-rect={`${r.minX},${r.minY},${r.maxX},${r.maxY}`}
          />
        );
      })}
    </g>
  );
});
