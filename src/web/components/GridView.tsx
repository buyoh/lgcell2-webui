import React, { useEffect, useRef, useState } from 'react';
import { useAtomValue } from 'jotai';
import type {
  Circuit,
  CellStateMap,
  Pos,
  SelectionRect,
} from '../types/circuit';
import { useGridZoom } from '../hooks/useGridZoom';
import {
  viewportOffsetAtom,
} from '../stores/viewportAtom';
import { usePaneAtoms } from '../hooks/PaneAtomsContext';
import {
  getVisibleGridRange,
} from '../utils/gridGeometry';
import './styles/gridView.scss';
import { COLOR } from '../styles/colors';
import { GridCells } from './GridCells';
import { GridWires } from './GridWires';
import { GridModules } from './GridModules';
import { GridSubPorts } from './GridSubPorts';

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
  const { cells, wires, modules } = circuit;

  const paneAtoms = usePaneAtoms();
  const containerRef = useRef<HTMLDivElement>(null);
  const internalSvgRef = useRef<SVGSVGElement>(null);
  const svgRef = externalSvgRef ?? internalSvgRef;
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  useGridZoom(containerRef);
  const offsetAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const offset = useAtomValue(offsetAtom);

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
        <GridCells
          allCoords={allCoords}
          cellSet={cellSet}
          cellStates={cellStates}
          selectedSet={selectedSet}
          cellSize={cellSize}
          showLabels={showLabels}
          handleCellClick={handleCellClick}
        />

        {/* サブ回路ポート端子 */}
        {circuit.subPorts && (
          <GridSubPorts
            subPorts={circuit.subPorts}
            cellSize={cellSize}
            showLabels={showLabels}
          />
        )}

        {/* モジュール境界 */}
        <GridModules
          modules={modules}
          cellSize={cellSize}
          showLabels={showLabels}
        />

        {/* ワイヤ（矢印） */}
        <GridWires wires={wires} cellSize={cellSize} />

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
