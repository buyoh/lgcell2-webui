import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import type React from 'react';
import type { CircuitJson } from 'lgcell2-core';
import type { Circuit, EditorMode, Pos, SelectionRect } from '../types/circuit';
import {
  viewSelectedCellsAtom,
  selectionRectAtom,
  selectedModuleAtom,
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
  /** モジュールの枠線・ラベルのクリック（View・Delete モード）。選択する */
  onSelectModule?: (index: number) => void;
  /** モジュールのドラッグを離した（View モード）。動いていれば delta が 0 でない */
  onModuleDragEnd?: (index: number, delta: Pos) => void;
  /** モジュールのダブルクリック（View モード） */
  onModuleDoubleClick?: (index: number) => void;
  /** モジュールの右クリック（View モード） */
  onModuleContextMenu?: (index: number, event: React.MouseEvent) => void;
  /** 選択中のモジュールへのキー操作。処理したら true を返す */
  onModuleKey?: (command: ModuleKeyCommand) => boolean;
  /** 読み取り専用（インスタンスタブ）。モジュールのドラッグを始めない（選択・ダブルクリックはできる） */
  readOnly?: boolean;
  /**
   * 浮かせた貼り付け（このパネルで浮かせているとき）。null なら通常の操作。
   * 浮かせている間は、枠のドラッグ・確定・取り消し・キーが通常の操作より先に処理される
   */
  floating?: FloatingPasteHandlers | null;
}

/** 浮かせた貼り付けへの操作 */
export interface FloatingPasteHandlers {
  /** ドラッグの確定・矢印キーで動かす */
  onMoveBy: (delta: Pos) => void;
  /** 確定する。fromClick は枠の外のクリック（置けなければ理由を ErrorPopup に出す） */
  onCommit: (fromClick: boolean) => void;
  onCancel: () => void;
}

/** 選択中のモジュールへのキー操作 */
export type ModuleKeyCommand =
  | { kind: 'delete' }
  | { kind: 'move'; delta: Pos };

/** モジュールの当たり判定（枠線・ラベル）のイベント */
export interface ModuleHandlers {
  onMouseDown: (index: number, event: React.MouseEvent) => void;
  onDoubleClick: (index: number, event: React.MouseEvent) => void;
  onContextMenu: (index: number, event: React.MouseEvent) => void;
}

const ARROW_DELTA: Record<string, Pos | undefined> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

export interface UseGridInteractionResult {
  interactionState: InteractionState;
  isDragging: boolean;
  selectedCells: Pos[];
  selectionRect: SelectionRect | null;
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  clearSelection: () => void;
  /** place-sub モードでホバー中のセル。SVG の外では null */
  hoverCell: Pos | null;
  /** モジュールの当たり判定のイベント。当たり判定のないモード（Positive など）では null */
  moduleHandlers: ModuleHandlers | null;
  /** ドラッグ中のモジュールと移動量 */
  moduleDrag: { index: number; delta: Pos } | null;
  /** 浮かせた貼り付けのドラッグ中のずれ（セル単位）。ドラッグ中でなければ null */
  pasteDrag: Pos | null;
  /**
   * 直前の mousedown を浮かせた貼り付けが処理したか（読むと false に戻す）。
   * true なら、続く contextmenu でメニューを開かない（右クリック・macOS の Ctrl+クリックで取り消した直後）
   */
  consumeContextMenuSuppression: () => boolean;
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
  // jsdom には createSVGPoint / getScreenCTM がない。座標を求められなければ null を返す
  if (!svg || typeof svg.createSVGPoint !== 'function') return null;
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

function moduleDragDelta(
  state: Extract<InteractionState, { kind: 'module-dragging' }>
): Pos {
  return {
    x: state.current.x - state.origin.x,
    y: state.current.y - state.origin.y,
  };
}

/** セル選択・ドラッグパン・矩形選択・モジュールのドラッグを統合管理するフック */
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
    onSelectModule,
    onModuleDragEnd,
    onModuleDoubleClick,
    onModuleContextMenu,
    onModuleKey,
    readOnly = false,
    floating = null,
  } = params;

  const [state, dispatch] = useReducer(interactionReducer, { kind: 'idle' });
  const [viewSelectedCells, setViewSelectedCells] = useAtom(
    viewSelectedCellsAtom
  );
  const [selectionRect, setSelectionRect] = useAtom(selectionRectAtom);
  const setSelectedModule = useSetAtom(selectedModuleAtom);

  // ドラッグ直後のクリック抑制用フラグ
  const dragEndedRef = useRef(false);
  // 浮かせた貼り付けが直前の mousedown を処理した（続く contextmenu でメニューを開かない）
  const suppressContextMenuRef = useRef(false);
  const consumeContextMenuSuppression = useCallback(() => {
    const suppressed = suppressContextMenuRef.current;
    suppressContextMenuRef.current = false;
    return suppressed;
  }, []);

  // 配置プレビュー用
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
    // バグ修正: onPlaceInputPort / onPlaceOutputPort が deps に無く、古い project を捕捉したものが呼ばれ得た。
    // 呼び出す全コールバックを deps に含める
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
      suppressContextMenuRef.current = false;
      // 浮かせた貼り付け。右ボタンも扱うので、既存のモード・ボタンの判定より先に分岐する
      if (floating) {
        // Shift+左はパン（コンテナの mousedown に任せる）。中ボタンなどは何もしない
        if (event.button === 0 && event.shiftKey) return;
        if (event.button === 2 || (event.button === 0 && event.ctrlKey)) {
          // 右クリック・macOS の Ctrl+クリックは取り消し（浮かせている間に Ctrl+左の用途はない）
          suppressContextMenuRef.current = true;
          floating.onCancel();
          return;
        }
        if (event.button !== 0) return;
        // 左ボタンの後には contextmenu が来ないので、抑止のフラグは立てない（残って後のメニューを止めないように）
        if (
          event.target instanceof Element &&
          event.target.closest('[data-paste-area]')
        ) {
          dispatch({
            type: 'PASTE_DRAG_START',
            startX: event.clientX,
            startY: event.clientY,
            pitch: cellSize + CELL_GAP,
          });
          return;
        }
        // 枠の外は確定。View モードの click は handleCellClick が先頭で return するので、
        // dragEndedRef でクリックを抑える必要はない（立てると残って後の正規のクリックを捨てうる）
        floating.onCommit(true);
        return;
      }
      if (mode !== 'view') return;
      if (event.button !== 0) return;
      if (event.shiftKey) return;
      // モジュールの枠線・ラベルの mousedown は、矩形選択を始めない（選択・ドラッグ）
      if (
        event.target instanceof Element &&
        event.target.closest('[data-module-index]')
      ) {
        return;
      }

      const svgPoint = clientToSvg(event, svgRef);
      if (!svgPoint) return;

      if (!event.ctrlKey && !event.metaKey) {
        setViewSelectedCells([]);
      }
      // セルの選択（矩形選択）を始めたら、モジュールの選択をクリアする
      setSelectedModule(null);

      dispatch({ type: 'RECT_SELECT_START', svgPoint });
      setSelectionRect({
        startX: svgPoint.x,
        startY: svgPoint.y,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });
    },
    [
      mode,
      svgRef,
      setSelectionRect,
      setViewSelectedCells,
      setSelectedModule,
      floating,
      cellSize,
    ]
  );

  // --- キー入力（グリッドのコンテナにフォーカスがあるとき） ---
  // document では受けない（Dialog / Menu の Escape と競合するため）
  const onContainerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      // 浮かせた貼り付けのキーは、通常のキー操作より先に処理する
      if (floating) {
        // 枠のドラッグ中は、見えている位置（ずれを含む）と確定する位置が違うので、キーを扱わない。
        // 修飾キー付きのキー（Ctrl+Enter など）も扱わない
        if (
          state.kind === 'paste-dragging' ||
          event.ctrlKey ||
          event.metaKey ||
          event.altKey
        ) {
          return;
        }
        const delta = ARROW_DELTA[event.key];
        if (
          event.key === 'Escape' ||
          event.key === 'Delete' ||
          event.key === 'Backspace'
        ) {
          floating.onCancel();
        } else if (event.key === 'Enter') {
          floating.onCommit(false);
        } else if (delta) {
          floating.onMoveBy(delta);
        } else {
          return;
        }
        event.preventDefault();
        return;
      }
      if (event.key === 'Escape' && mode !== 'view') {
        event.preventDefault();
        onEscape?.();
        return;
      }
      let command: ModuleKeyCommand | null = null;
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        (mode === 'view' || mode === 'delete')
      ) {
        command = { kind: 'delete' };
      } else if (mode === 'view') {
        const delta = ARROW_DELTA[event.key];
        if (delta) command = { kind: 'move', delta };
      }
      if (command && onModuleKey?.(command)) event.preventDefault();
    },
    [mode, onEscape, onModuleKey, floating, state.kind]
  );

  // --- モジュールの枠線・ラベル ---
  // 浮かせている間は当たり判定を無効にする（クリックは確定、ダブルクリックで定義を開くなども起きない）
  const moduleInteractive = (mode === 'view' || mode === 'delete') && !floating;
  const onModuleMouseDown = useCallback(
    (index: number, event: React.MouseEvent) => {
      if (event.button !== 0 || event.shiftKey) return;
      onSelectModule?.(index);
      if (mode !== 'view' || readOnly) return;
      const origin = cellFromEvent(event, svgRef, cellSize);
      if (origin) dispatch({ type: 'MODULE_DRAG_START', index, origin });
    },
    [mode, onSelectModule, svgRef, cellSize, readOnly]
  );
  const onModuleDoubleClickHandler = useCallback(
    (index: number) => {
      if (mode === 'view') onModuleDoubleClick?.(index);
    },
    [mode, onModuleDoubleClick]
  );
  const onModuleContextMenuHandler = useCallback(
    (index: number, event: React.MouseEvent) => {
      // バグ修正: 浮かせた貼り付けを右クリックの mousedown で取り消すと、contextmenu が届く時点では
      // モジュールの当たり判定が有効に戻っており、取り消したうえでモジュールのメニューが開いていた。
      // 直前の mousedown を浮かせた貼り付けが処理していれば、メニューを開かない
      if (consumeContextMenuSuppression()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (mode !== 'view') return;
      // コンテナのセル用メニューを開かない
      event.preventDefault();
      event.stopPropagation();
      onSelectModule?.(index);
      onModuleContextMenu?.(index, event);
    },
    [mode, onSelectModule, onModuleContextMenu, consumeContextMenuSuppression]
  );

  // ドラッグ中に SVG の外で離したら取り消す（浮かせた貼り付けは、ドラッグだけを取り消して元の位置に残す）
  useEffect(() => {
    if (state.kind !== 'module-dragging' && state.kind !== 'paste-dragging') {
      return;
    }
    const cancel = () => dispatch({ type: 'MOUSE_UP' });
    window.addEventListener('mouseup', cancel);
    return () => window.removeEventListener('mouseup', cancel);
  }, [state.kind]);

  const onSvgMouseLeave = useCallback(() => updateHover(null), [updateHover]);

  // --- SVG mousemove（ホバー・矩形選択更新） ---
  const onSvgMouseMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      if (mode === 'place-sub') {
        updateHover(cellFromEvent(event, svgRef, cellSize));
      }
      if (state.kind === 'module-dragging') {
        const cell = cellFromEvent(event, svgRef, cellSize);
        if (cell) dispatch({ type: 'MODULE_DRAG_MOVE', current: cell });
        return;
      }
      if (state.kind === 'paste-dragging') {
        dispatch({
          type: 'PASTE_DRAG_MOVE',
          clientX: event.clientX,
          clientY: event.clientY,
        });
        return;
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
      if (state.kind === 'module-dragging') {
        const delta = moduleDragDelta(state);
        if (delta.x !== 0 || delta.y !== 0) {
          // 離した後の click（SVG のセル外クリック）を抑制する
          dragEndedRef.current = true;
          onModuleDragEnd?.(state.index, delta);
        }
        dispatch({ type: 'MOUSE_UP' });
        return;
      }
      if (state.kind === 'paste-dragging') {
        const { delta } = state;
        if (delta.x !== 0 || delta.y !== 0) floating?.onMoveBy(delta);
        dispatch({ type: 'MOUSE_UP' });
        return;
      }
      if (state.kind !== 'rectangle-selecting') return;

      const pitch = cellSize + CELL_GAP;
      const { startX, startY } = state.rect;
      const currentX = selectionRect?.currentX ?? state.rect.currentX;
      const currentY = selectionRect?.currentY ?? state.rect.currentY;
      const rx1 = Math.min(startX, currentX);
      const ry1 = Math.min(startY, currentY);
      const rx2 = Math.max(startX, currentX);
      const ry2 = Math.max(startY, currentY);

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
      onModuleDragEnd,
      floating,
    ]
  );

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
    moduleHandlers: moduleInteractive
      ? {
          onMouseDown: onModuleMouseDown,
          onDoubleClick: onModuleDoubleClickHandler,
          onContextMenu: onModuleContextMenuHandler,
        }
      : null,
    moduleDrag:
      state.kind === 'module-dragging'
        ? { index: state.index, delta: moduleDragDelta(state) }
        : null,
    pasteDrag: state.kind === 'paste-dragging' ? state.delta : null,
    consumeContextMenuSuppression,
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
