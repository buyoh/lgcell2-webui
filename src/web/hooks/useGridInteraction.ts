import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useAtom } from 'jotai';
import type React from 'react';
import type { CircuitJson } from 'lgcell2-core';
import type { Circuit, EditorMode, Pos, SelectionRect } from '../types/circuit';
import {
  viewSelectedCellsAtom,
  selectionRectAtom,
} from '../stores/selectionAtom';
import {
  addWire,
  removeWire,
  validateWireAddition,
} from '../services/circuitOperations';
import { CELL_GAP, posKey, svgToGrid } from '../utils/gridGeometry';
import { interactionReducer } from './gridInteractionReducer';
import type { InteractionState } from './gridInteractionReducer';

export interface UseGridInteractionParams {
  mode: EditorMode;
  circuitInput: CircuitJson;
  setCircuitInput: (input: CircuitJson) => void;
  circuit: Circuit;
  svgRef: React.RefObject<SVGSVGElement | null>;
  cellSize: number;
  offset: Pos;
  setOffset: (offset: Pos) => void;
  onPlaceModule?: (pos: Pos) => void;
  onPlaceInputPort?: (pos: Pos) => void;
  onPlaceOutputPort?: (pos: Pos) => void;
  /** place-part モードでクリックしたセルに UI パーツを置く */
  onPlacePart?: (pos: Pos) => void;
  /** 編集を拒否した理由を伝える（ErrorPopup に出す） */
  onEditError?: (message: string) => void;
  /** Escape キー（グリッドにフォーカスがあるとき）。モードは変えられないので、親が View モードにする */
  onEscape?: () => void;
}

export interface UseGridInteractionResult {
  interactionState: InteractionState;
  isDragging: boolean;
  selectedCells: Pos[];
  selectionRect: SelectionRect | null;
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  clearSelection: () => void;
  /** place-sub モードでホバー中のセル。SVG の外では null */
  hoverCell: Pos | null;
  containerHandlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  };
  svgHandlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseLeave: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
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

/**
 * ポインタの下のセル。セルの当たり判定（data-cell）の上ならそのセル、それ以外は座標から求める。
 * jsdom には getScreenCTM がないので、当たり判定の属性を先に使う
 */
export function cellFromEvent(
  event: React.MouseEvent,
  svgRef: React.RefObject<SVGSVGElement | null>,
  cellSize: number
): Pos | null {
  const target = event.target;
  if (target instanceof Element) {
    const key = target.closest('[data-cell]')?.getAttribute('data-cell');
    if (key) {
      const [x, y] = key.split(',').map(Number);
      return { x, y };
    }
  }
  const svgPoint = clientToSvg(event, svgRef);
  if (!svgPoint) return null;
  const { gx, gy } = svgToGrid(svgPoint.x, svgPoint.y, cellSize);
  return { x: gx, y: gy };
}

/** useGridInteraction — セル選択・ドラッグパン・矩形選択を統合管理するカスタムフック。 */
export function useGridInteraction(
  params: UseGridInteractionParams
): UseGridInteractionResult {
  const {
    mode,
    circuitInput,
    setCircuitInput,
    circuit,
    svgRef,
    cellSize,
    offset,
    setOffset,
    onPlaceModule,
    onPlaceInputPort,
    onPlaceOutputPort,
    onPlacePart,
    onEditError,
    onEscape,
  } = params;

  const [state, dispatch] = useReducer(interactionReducer, { kind: 'idle' });
  const [viewSelectedCells, setViewSelectedCells] = useAtom(
    viewSelectedCellsAtom
  );
  const [selectionRect, setSelectionRect] = useAtom(selectionRectAtom);

  // ドラッグ直後のクリック抑制用フラグ
  const dragEndedRef = useRef(false);

  // ホバー中のセル（配置プレビュー用）
  const [hover, setHover] = useState<Pos | null>(null);
  const updateHover = useCallback((cell: Pos | null) => {
    // GridView は描画のたびに可視セルの配列を作り直すため、セルが変わらない mousemove で再描画しない
    setHover((prev) =>
      prev === cell ||
      (prev !== null && cell !== null && prev.x === cell.x && prev.y === cell.y)
        ? prev
        : cell
    );
  }, []);

  // --- セルクリック ---
  const handleCellClick = useCallback(
    (pos: Pos, cellExists: boolean) => {
      // ドラッグ直後のクリックを抑制
      if (dragEndedRef.current) {
        dragEndedRef.current = false;
        return;
      }

      if (mode === 'view') return;

      if (mode === 'place-sub') {
        onPlaceModule?.(pos);
        return;
      }

      if (mode === 'place-input-port') {
        onPlaceInputPort?.(pos);
        return;
      }

      if (mode === 'place-output-port') {
        onPlaceOutputPort?.(pos);
        return;
      }

      if (mode === 'place-part') {
        onPlacePart?.(pos);
        return;
      }

      if (state.kind === 'dragging') return;

      // cell-selected 状態で 2 つ目のセルが選択された場合、Wire 操作を実行
      if (state.kind === 'cell-selected' && cellExists) {
        const src = state.cell;
        const dst = pos;
        if (!(src.x === dst.x && src.y === dst.y)) {
          if (mode === 'positive' || mode === 'negative') {
            const error = validateWireAddition(circuitInput, dst);
            if (error !== null) {
              onEditError?.(error);
            } else {
              const updated = addWire(circuitInput, src, dst, mode);
              if (updated !== null) setCircuitInput(updated);
            }
          } else if (mode === 'delete') {
            const updated = removeWire(circuitInput, src, dst);
            if (updated !== null) setCircuitInput(updated);
          }
        }
      }

      dispatch({ type: 'CELL_CLICK', pos, cellExists });
    },
    // BUG FIX: onPlaceInputPort / onPlaceOutputPort が deps に無く、
    // 親が新しいコールバックを渡しても古いもの（古い project を捕捉）が呼ばれ得た。
    // 呼び出す全コールバックを deps に含める。
    [
      state,
      mode,
      circuitInput,
      setCircuitInput,
      onPlaceModule,
      onPlaceInputPort,
      onPlaceOutputPort,
      onPlacePart,
      onEditError,
    ]
  );

  // --- 選択クリア ---
  const clearSelection = useCallback(() => {
    dispatch({ type: 'CLEAR' });
    setViewSelectedCells([]);
    setSelectionRect(null);
  }, [setViewSelectedCells, setSelectionRect]);

  // --- コンテナ mousedown（Shift+ドラッグ開始） ---
  const onContainerMouseDown = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      if (event.button !== 0 || !event.shiftKey) return;
      event.preventDefault();
      dispatch({
        type: 'SHIFT_MOUSE_DOWN',
        startX: event.clientX,
        startY: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      });
    },
    [offset.x, offset.y]
  );

  // --- global mousemove/mouseup（ドラッグ中） ---
  useEffect(() => {
    if (state.kind !== 'dragging') return;

    const handleMouseMove = (event: MouseEvent) => {
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      setOffset({
        x: state.offsetX - dx,
        y: state.offsetY - dy,
      });
    };

    const handleMouseUp = () => {
      dragEndedRef.current = true;
      dispatch({ type: 'MOUSE_UP' });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [state, setOffset]);

  // --- SVG mousedown（矩形選択開始） ---
  const onSvgMouseDown = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (mode !== 'view') return;
      if (event.button !== 0) return;
      if (event.shiftKey) return;

      const svgPoint = clientToSvg(event, svgRef);
      if (!svgPoint) return;

      if (!event.ctrlKey && !event.metaKey) {
        setViewSelectedCells([]);
      }

      dispatch({ type: 'RECT_SELECT_START', svgPoint });
      setSelectionRect({
        startX: svgPoint.x,
        startY: svgPoint.y,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });
    },
    [mode, svgRef, setSelectionRect, setViewSelectedCells]
  );

  // --- キー入力（グリッドのコンテナにフォーカスがあるとき） ---
  // document では受けない（Dialog / Menu の Escape と競合するため）
  const onContainerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape' && mode !== 'view') {
        event.preventDefault();
        onEscape?.();
      }
    },
    [mode, onEscape]
  );

  // --- SVG mouseleave（ホバーの解除） ---
  const onSvgMouseLeave = useCallback(() => updateHover(null), [updateHover]);

  // --- SVG mousemove（ホバー・矩形選択更新） ---
  const onSvgMouseMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (mode === 'place-sub') {
        updateHover(cellFromEvent(event, svgRef, cellSize));
      }
      if (state.kind !== 'rectangle-selecting') return;

      const svgPoint = clientToSvg(event, svgRef);
      if (!svgPoint) return;

      setSelectionRect({
        startX: state.rect.startX,
        startY: state.rect.startY,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });
    },
    [state, svgRef, setSelectionRect, mode, cellSize, updateHover]
  );

  // --- SVG mouseup（矩形選択確定） ---
  const onSvgMouseUp = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (state.kind !== 'rectangle-selecting') return;

      const pitch = cellSize + CELL_GAP;
      const rect = state.rect;

      const rx1 = Math.min(
        rect.startX,
        selectionRect?.currentX ?? rect.currentX
      );
      const ry1 = Math.min(
        rect.startY,
        selectionRect?.currentY ?? rect.currentY
      );
      const rx2 = Math.max(
        rect.startX,
        selectionRect?.currentX ?? rect.currentX
      );
      const ry2 = Math.max(
        rect.startY,
        selectionRect?.currentY ?? rect.currentY
      );

      const newCells: Pos[] = [];
      for (const cell of circuit.cells) {
        const cx = cell.x * pitch + cellSize / 2;
        const cy = cell.y * pitch + cellSize / 2;
        if (cx >= rx1 && cx <= rx2 && cy >= ry1 && cy <= ry2) {
          newCells.push(cell);
        }
      }

      if (event.ctrlKey || event.metaKey) {
        const existingKeys = new Set(
          viewSelectedCells.map((c) => posKey(c.x, c.y))
        );
        const merged = [...viewSelectedCells];
        for (const c of newCells) {
          if (!existingKeys.has(posKey(c.x, c.y))) {
            merged.push(c);
          }
        }
        setViewSelectedCells(merged);
      } else {
        setViewSelectedCells(newCells);
      }

      setSelectionRect(null);
      dispatch({ type: 'MOUSE_UP' });
    },
    [
      state,
      circuit,
      cellSize,
      selectionRect,
      viewSelectedCells,
      setViewSelectedCells,
      setSelectionRect,
    ]
  );

  // --- 選択中のセル ---
  const selectedCells: Pos[] =
    mode === 'view'
      ? viewSelectedCells
      : state.kind === 'cell-selected'
        ? [state.cell]
        : [];

  return {
    interactionState: state,
    isDragging: state.kind === 'dragging',
    selectedCells,
    selectionRect,
    handleCellClick,
    clearSelection,
    hoverCell: mode === 'place-sub' ? hover : null,
    containerHandlers: {
      onMouseDown: onContainerMouseDown,
      onKeyDown: onContainerKeyDown,
    },
    svgHandlers: {
      onMouseDown: onSvgMouseDown,
      onMouseMove: onSvgMouseMove,
      onMouseUp: onSvgMouseUp,
      onMouseLeave: onSvgMouseLeave,
    },
  };
}
