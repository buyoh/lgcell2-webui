import React from 'react';
import type { SubPorts } from '../types/circuit';
import { gridToSvg, cellCenter } from '../utils/gridGeometry';

export interface GridSubPortsProps {
  subPorts: SubPorts;
  cellSize: number;
  showLabels: boolean;
}

/** GridSubPorts — サブ回路のポート端子マーカーを描画するコンポーネント */
export function GridSubPorts({
  subPorts,
  cellSize,
  showLabels,
}: GridSubPortsProps): React.ReactNode {
  return (
    <>
      {subPorts.inputPorts.map((port, i) => {
        const { x, y } = gridToSvg(port.x, port.y, cellSize);
        const { cx, cy } = cellCenter(port.x, port.y, cellSize);
        return (
          <g key={`sub-input-${i}`}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              fill="rgba(34, 197, 94, 0.3)"
              stroke="#22c55e"
              strokeWidth={2}
              pointerEvents="none"
            />
            {showLabels && (
              <text
                x={cx}
                y={cy - 8}
                textAnchor="middle"
                fontSize="9"
                fontWeight="bold"
                fill="#22c55e"
              >
                IN
              </text>
            )}
          </g>
        );
      })}
      {subPorts.outputPorts.map((port, i) => {
        const { x, y } = gridToSvg(port.x, port.y, cellSize);
        const { cx, cy } = cellCenter(port.x, port.y, cellSize);
        return (
          <g key={`sub-output-${i}`}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              fill="rgba(239, 68, 68, 0.3)"
              stroke="#ef4444"
              strokeWidth={2}
              pointerEvents="none"
            />
            {showLabels && (
              <text
                x={cx}
                y={cy - 8}
                textAnchor="middle"
                fontSize="9"
                fontWeight="bold"
                fill="#ef4444"
              >
                OUT
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}
