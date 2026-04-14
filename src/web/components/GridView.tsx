import React, { useEffect, useRef, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import type {
  Circuit,
  CellStateMap,
  Pos,
  SelectionRect,
} from '../types/circuit';
import { useGridZoom } from '../hooks/useGridZoom';
import {
  syncViewportWithBoundsAtom,
  viewportOffsetAtom,
} from '../stores/viewportAtom';
import { usePaneAtoms } from '../hooks/PaneAtomsContext';
import {
  cellCenter,
  getVisibleGridRange,
  gridToSvg,
} from '../utils/gridGeometry';
import './styles/gridView.scss';
import { COLOR } from '../styles/colors';

export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  selectedCells: Pos[];
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  cellSize: number;
  selectionRect?: SelectionRect | null;
  isDragging: boolean;
  containerHandlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  };
  svgHandlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
  svgRef?: React.RefObject<SVGSVGElement>;
  onContextMenu?: (event: React.MouseEvent) => void;
}

/** GridView — SVGで回路グリッドを描画するコンポーネント */
export function GridView({
  circuit,
  cellStates,
  selectedCells,
  handleCellClick,
  cellSize,
  selectionRect,
  isDragging,
  containerHandlers,
  svgHandlers,
  svgRef: externalSvgRef,
  onContextMenu,
}: GridViewProps): React.ReactNode {
  const { bounds, cells, wires, modules } = circuit;
  const { minX, minY } = bounds;

  const paneAtoms = usePaneAtoms();
  const containerRef = useRef<HTMLDivElement>(null);
  const internalSvgRef = useRef<SVGSVGElement>(null);
  const svgRef = externalSvgRef ?? internalSvgRef;
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  useGridZoom(containerRef);
  const offsetAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const syncAtom = paneAtoms?.syncBoundsAtom ?? syncViewportWithBoundsAtom;
  const offset = useAtomValue(offsetAtom);
  const syncViewportWithBounds = useSetAtom(syncAtom);

  useEffect(() => {
    syncViewportWithBounds({ minX, minY });
  }, [minX, minY, syncViewportWithBounds]);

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

  const { startGx, startGy, visibleCols, visibleRows } = getVisibleGridRange(
    offset,
    { width: viewWidth, height: viewHeight },
    { minX, minY },
    cellSize
  );

  // viewBox内とその周辺のみ描画対象とする
  const allCoords: { x: number; y: number }[] = [];
  for (let gx = startGx; gx < startGx + visibleCols; gx++) {
    for (let gy = startGy; gy < startGy + visibleRows; gy++) {
      allCoords.push({ x: gx, y: gy });
    }
  }

  // 座標ラベル表示制御の閾値
  const showLabels = cellSize > 24;

  return (
    <div
      className={`grid-view${isDragging ? ' grid-view--dragging' : ''}`}
      ref={containerRef}
      onMouseDown={containerHandlers.onMouseDown}
      onContextMenu={onContextMenu ?? ((e) => e.preventDefault())}
    >
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        viewBox={`${offset.x} ${offset.y} ${viewWidth} ${viewHeight}`}
        xmlns="http://www.w3.org/2000/svg"
        onClick={() => handleCellClick({ x: 0, y: 0 }, false)} // cellExists=false: セル外クリック、座標はダミー値
        onMouseDown={svgHandlers.onMouseDown}
        onMouseMove={svgHandlers.onMouseMove}
        onMouseUp={svgHandlers.onMouseUp}
      >
        <defs>
          <marker
            id="arrow-positive"
            markerWidth="16"
            markerHeight="12"
            refX="8"
            refY="6"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <polygon points="0 0, 16 6, 0 12" fill={COLOR.positive} />
          </marker>
          <marker
            id="arrow-negative"
            markerWidth="16"
            markerHeight="12"
            refX="8"
            refY="6"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <polygon points="0 0, 16 6, 0 12" fill={COLOR.negative} />
          </marker>
        </defs>

        {/* セル */}
        {allCoords.map(({ x: gx, y: gy }) => {
          const key = `${gx},${gy}`;
          const exists = cellSet.has(key);
          const state = cellStates.get(key) ?? false;
          const isActive = exists && state;
          const isSelected = selectedSet.has(key);
          const { x, y } = gridToSvg(gx, gy, minX, minY, cellSize);
          const { cx, cy } = cellCenter(gx, gy, minX, minY, cellSize);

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

        {/* モジュール境界 */}
        {modules.map((mod, i) => {
          const allPorts = [...mod.inputPorts, ...mod.outputPorts];
          if (allPorts.length === 0) return null;
          const xs = allPorts.map((p) => p.x);
          const ys = allPorts.map((p) => p.y);
          const modMinX = Math.min(...xs);
          const modMaxX = Math.max(...xs);
          const modMinY = Math.min(...ys);
          const modMaxY = Math.max(...ys);
          const topLeft = gridToSvg(modMinX, modMinY, minX, minY, cellSize);
          const rectW = (modMaxX - modMinX + 1) * cellSize;
          const rectH = (modMaxY - modMinY + 1) * cellSize;
          return (
            <g key={`module-${i}`}>
              <rect
                x={topLeft.x}
                y={topLeft.y}
                width={rectW}
                height={rectH}
                fill="rgba(139, 92, 246, 0.08)"
                stroke="#8b5cf6"
                strokeWidth={2}
                pointerEvents="none"
              />
              {showLabels && (
                <text
                  x={topLeft.x + rectW / 2}
                  y={topLeft.y - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#8b5cf6"
                >
                  {mod.subCircuit}
                </text>
              )}
            </g>
          );
        })}

        {/* ワイヤ（矢印） */}
        {wires.map((wire, i) => {
          const src = cellCenter(wire.src.x, wire.src.y, minX, minY, cellSize);
          const dst = cellCenter(wire.dst.x, wire.dst.y, minX, minY, cellSize);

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

        {/* 矩形選択オーバーレイ */}
        {selectionRect && (
          <rect
            x={Math.min(selectionRect.startX, selectionRect.currentX)}
            y={Math.min(selectionRect.startY, selectionRect.currentY)}
            width={Math.abs(selectionRect.currentX - selectionRect.startX)}
            height={Math.abs(selectionRect.currentY - selectionRect.startY)}
            fill="rgba(66, 133, 244, 0.15)"
            stroke="rgba(66, 133, 244, 0.6)"
            strokeWidth={1}
            strokeDasharray="4 2"
            pointerEvents="none"
          />
        )}
      </svg>
    </div>
  );
}
