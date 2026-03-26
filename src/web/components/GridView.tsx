import React from 'react';
import type { Circuit, CellStateMap } from '../types/circuit';
import './styles/gridView.scss';

const CELL_SIZE = 60;
const CELL_GAP = 0;
const PADDING = 0;
const ARROW_OFFSET = CELL_SIZE / 2 + 4; // セル境界からの余白（矢頭用）

export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
}

function gridToSvg(
  gx: number,
  gy: number,
  minX: number,
  minY: number
): { x: number; y: number } {
  return {
    x: PADDING + (gx - minX) * (CELL_SIZE + CELL_GAP),
    y: PADDING + (gy - minY) * (CELL_SIZE + CELL_GAP),
  };
}

function cellCenter(
  gx: number,
  gy: number,
  minX: number,
  minY: number
): { cx: number; cy: number } {
  const { x, y } = gridToSvg(gx, gy, minX, minY);
  return { cx: x + CELL_SIZE / 2, cy: y + CELL_SIZE / 2 };
}

/** GridView — SVGで回路グリッドを描画するコンポーネント */
export function GridView({ circuit, cellStates }: GridViewProps): React.ReactNode {
  const { bounds, cells, wires } = circuit;
  const { minX, maxX, minY, maxY } = bounds;

  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const viewBoxWidth = cols * CELL_SIZE;
  const viewBoxHeight = rows * CELL_SIZE;

  const cellSet = new Set(cells.map((c) => `${c.x},${c.y}`));

  // bounds内全座標を描画対象とする
  const allCoords: { x: number; y: number }[] = [];
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gy = minY; gy <= maxY; gy++) {
      allCoords.push({ x: gx, y: gy });
    }
  }

  return (
    <div className="grid-view">
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
        preserveAspectRatio="xMidYMid meet"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <marker
            id="arrow-positive"
            markerWidth="8"
            markerHeight="6"
            refX="8"
            refY="3"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#2196F3" />
          </marker>
          <marker
            id="arrow-negative"
            markerWidth="8"
            markerHeight="6"
            refX="8"
            refY="3"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <polygon points="0 0, 8 3, 0 6" fill="#F44336" />
          </marker>
        </defs>

        {/* セル */}
        {allCoords.map(({ x: gx, y: gy }) => {
          const key = `${gx},${gy}`;
          const exists = cellSet.has(key);
          const state = cellStates.get(key) ?? false;
          const isActive = exists && state;
          const { x, y } = gridToSvg(gx, gy, minX, minY);
          const { cx, cy } = cellCenter(gx, gy, minX, minY);

          return (
            <g key={key}>
              <rect
                x={x}
                y={y}
                width={CELL_SIZE}
                height={CELL_SIZE}
                fill={isActive ? '#FFFFFF' : '#CCCCCC'}
                stroke="#333333"
                strokeWidth={1}
              />
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fontSize="10"
                fill="#666666"
              >
                {gx},{gy}
              </text>
            </g>
          );
        })}

        {/* ワイヤ（矢印） */}
        {wires.map((wire, i) => {
          const src = cellCenter(wire.src.x, wire.src.y, minX, minY);
          const dst = cellCenter(wire.dst.x, wire.dst.y, minX, minY);

          const dx = dst.cx - src.cx;
          const dy = dst.cy - src.cy;
          const len = Math.sqrt(dx * dx + dy * dy);
          if (len === 0) return null;

          const ux = dx / len;
          const uy = dy / len;

          // ワイヤはセル境界から始まり、矢頭の手前で終わる
          const x1 = src.cx + ux * (CELL_SIZE / 2);
          const y1 = src.cy + uy * (CELL_SIZE / 2);
          const x2 = dst.cx - ux * ARROW_OFFSET;
          const y2 = dst.cy - uy * ARROW_OFFSET;

          const color = wire.kind === 'positive' ? '#2196F3' : '#F44336';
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
      </svg>
    </div>
  );
}
