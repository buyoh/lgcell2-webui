import React from 'react';
import type { Wire } from '../types/circuit';
import { cellCenter } from '../utils/gridGeometry';
import { COLOR } from '../styles/colors';

export interface GridWiresProps {
  wires: Wire[];
  cellSize: number;
}

/** GridWires — 回路のワイヤ（矢印）を描画するコンポーネント */
export function GridWires({
  wires,
  cellSize,
}: GridWiresProps): React.ReactNode {
  return (
    <>
      {wires.map((wire, i) => {
        const src = cellCenter(wire.src.x, wire.src.y, cellSize);
        const dst = cellCenter(wire.dst.x, wire.dst.y, cellSize);

        const dx = dst.cx - src.cx;
        const dy = dst.cy - src.cy;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len === 0) return null;

        const ux = dx / len;
        const uy = dy / len;

        // ワイヤはセル境界から始まり、矢頭の手前で終わる
        const x1 = src.cx + ux * (cellSize / 4);
        const y1 = src.cy + uy * (cellSize / 4);
        const x2 = dst.cx - ux * (cellSize / 4);
        const y2 = dst.cy - uy * (cellSize / 4);

        const color =
          wire.kind === 'positive' ? COLOR.positive : COLOR.negative;
        const markerId =
          wire.kind === 'positive' ? 'arrow-positive' : 'arrow-negative';

        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={color}
            strokeWidth={2}
            markerEnd={`url(#${markerId})`}
          />
        );
      })}
    </>
  );
}
