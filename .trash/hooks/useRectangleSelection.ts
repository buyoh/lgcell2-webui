import { useAtom } from 'jotai';
import { useCallback } from 'react';
import type React from 'react';
import type { Circuit, EditorMode, Pos, SelectionRect } from '../types/circuit';
import { viewSelectedCellsAtom, selectionRectAtom } from '../stores/selectionAtom';
import { svgToGrid, CELL_GAP } from '../utils/gridGeometry';
import { posKey } from '../utils/gridGeometry';

export interface UseRectangleSelectionResult {
  /** ドラッグ中の矩形（SVG 座標系） */
  selectionRect: SelectionRect | null;
  /** 選択中のセル */
  selectedCells: Pos[];
  handlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
  clearSelection: () => void;
}

function clientToSvg(
  event: React.MouseEvent,
  svgRef: React.RefObject<SVGSVGElement | null>
): { x: number; y: number } | null {
  const svg = svgRef.current;
  if (!svg) return null;
  const pt = svg.createSVGPoint();
  pt.x = event.clientX;
  pt.y = event.clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const svgPt = pt.matrixTransform(ctm.inverse());
  return { x: svgPt.x, y: svgPt.y };
}

/** useRectangleSelection — View モードでの矩形ドラッグ選択を管理するカスタムフック。 */
export function useRectangleSelection(
  mode: EditorMode,
  circuit: Circuit,
  svgRef: React.RefObject<SVGSVGElement | null>,
  cellSize: number
): UseRectangleSelectionResult {
  const [selectionRect, setSelectionRect] = useAtom(selectionRectAtom);
  const [selectedCells, setSelectedCells] = useAtom(viewSelectedCellsAtom);

  const clearSelection = useCallback(() => {
    setSelectedCells([]);
    setSelectionRect(null);
  }, [setSelectedCells, setSelectionRect]);

  const onMouseDown = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (mode !== 'view') return;
      if (event.button !== 0) return;
      if (event.shiftKey) return; // shift+左ドラッグはviewport移動用

      const svgPoint = clientToSvg(event, svgRef);
      if (!svgPoint) return;

      setSelectionRect({
        startX: svgPoint.x,
        startY: svgPoint.y,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });

      if (!event.ctrlKey && !event.metaKey) {
        setSelectedCells([]);
      }
    },
    [mode, svgRef, setSelectionRect, setSelectedCells]
  );

  const onMouseMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (selectionRect === null) return;

      const svgPoint = clientToSvg(event, svgRef);
      if (!svgPoint) return;

      setSelectionRect({
        ...selectionRect,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });
    },
    [selectionRect, svgRef, setSelectionRect]
  );

  const onMouseUp = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (selectionRect === null) return;

      const { minX, minY } = circuit.bounds;
      const pitch = cellSize + CELL_GAP;

      // SVG 座標系での矩形範囲
      const rx1 = Math.min(selectionRect.startX, selectionRect.currentX);
      const ry1 = Math.min(selectionRect.startY, selectionRect.currentY);
      const rx2 = Math.max(selectionRect.startX, selectionRect.currentX);
      const ry2 = Math.max(selectionRect.startY, selectionRect.currentY);

      // 矩形範囲内のセルを検索
      const newCells: Pos[] = [];
      for (const cell of circuit.cells) {
        // セル中心の SVG 座標
        const cx = (cell.x - minX) * pitch + cellSize / 2;
        const cy = (cell.y - minY) * pitch + cellSize / 2;

        if (cx >= rx1 && cx <= rx2 && cy >= ry1 && cy <= ry2) {
          newCells.push(cell);
        }
      }

      // Ctrl/Meta キーで既存選択に追加
      if (event.ctrlKey || event.metaKey) {
        const existingKeys = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
        const merged = [...selectedCells];
        for (const c of newCells) {
          if (!existingKeys.has(posKey(c.x, c.y))) {
            merged.push(c);
          }
        }
        setSelectedCells(merged);
      } else {
        setSelectedCells(newCells);
      }

      setSelectionRect(null);
    },
    [selectionRect, circuit, cellSize, selectedCells, setSelectedCells, setSelectionRect]
  );

  return {
    selectionRect,
    selectedCells,
    handlers: { onMouseDown, onMouseMove, onMouseUp },
    clearSelection,
  };
}
