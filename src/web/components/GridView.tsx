import React, { useEffect, useRef, useState } from 'react';
import type { Circuit, CellStateMap, Pos } from '../types/circuit';
import { useGridDrag } from '../hooks/useGridDrag';
import './styles/gridView.scss';

const CELL_SIZE = 60;
const CELL_GAP = 0;
const PADDING = 0;
const ARROW_OFFSET = CELL_SIZE / 2 + 4; // セル境界からの余白（矢頭用）

export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  selectedCells: Pos[];
  onCellClick: (pos: Pos, cellExists: boolean) => void;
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
export function GridView({ circuit, cellStates, selectedCells, onCellClick }: GridViewProps): React.ReactNode {
  const { bounds, cells, wires } = circuit;
  const { minX, maxX, minY, maxY } = bounds;

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const { offset, isDragging, adjustOffset, handlers } = useGridDrag();

  // bounds の minX/minY が変化した際にオフセットを補正してスクロール位置を維持する
  // バグ修正: Wire 追加で bounds が変わると gridToSvg のセル位置がシフトするが、
  // offset は変わらないため見た目のスクロール位置がズレていた。
  const prevBoundsRef = useRef({ minX, minY });
  useEffect(() => {
    const dx = (prevBoundsRef.current.minX - minX) * (CELL_SIZE + CELL_GAP);
    const dy = (prevBoundsRef.current.minY - minY) * (CELL_SIZE + CELL_GAP);
    if (dx !== 0 || dy !== 0) {
      adjustOffset(dx, dy);
    }
    prevBoundsRef.current = { minX, minY };
  }, [minX, minY, adjustOffset]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      setContainerSize({ width: rect.width, height: rect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const viewWidth = Math.max(containerSize.width, 1);
  const viewHeight = Math.max(containerSize.height, 1);

  const cellSet = new Set(cells.map((c) => `${c.x},${c.y}`));
  const selectedSet = new Set(selectedCells.map((c) => `${c.x},${c.y}`));

  const startGx = minX + Math.floor(offset.x / CELL_SIZE) - 1;
  const startGy = minY + Math.floor(offset.y / CELL_SIZE) - 1;
  const visibleCols = Math.ceil(viewWidth / CELL_SIZE) + 3;
  const visibleRows = Math.ceil(viewHeight / CELL_SIZE) + 3;

  // viewBox内とその周辺のみ描画対象とする
  const allCoords: { x: number; y: number }[] = [];
  for (let gx = startGx; gx < startGx + visibleCols; gx++) {
    for (let gy = startGy; gy < startGy + visibleRows; gy++) {
      allCoords.push({ x: gx, y: gy });
    }
  }

  return (
    <div
      className={`grid-view${isDragging ? ' grid-view--dragging' : ''}`}
      ref={containerRef}
      onMouseDown={handlers.onMouseDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`${offset.x} ${offset.y} ${viewWidth} ${viewHeight}`}
        xmlns="http://www.w3.org/2000/svg"
        onClick={() => onCellClick({ x: 0, y: 0 }, false)}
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
          const isSelected = selectedSet.has(key);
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
                stroke={isSelected ? '#FFD700' : '#333333'}
                strokeWidth={isSelected ? 3 : 1}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  // rect がクリックされた = グリッド上の座標なので常に true
                  onCellClick({ x: gx, y: gy }, true);
                }}
              />
              <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fontSize="10"
                fill="#666666"
                draggable={false}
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
