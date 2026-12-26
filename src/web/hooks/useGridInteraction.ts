import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useAtom, useSetAtom } from 'jotai';
import type React from 'react';
import type { CircuitJson } from 'lgcell2-core';
import type {
  Circuit,
  EditorMode,
  Pos,
  SelectionRect,
  WireKind,
} from '../types/circuit';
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
import {
  CELL_GAP,
  posKey,
  svgToGrid,
  viewportCenterCell,
} from '../utils/gridGeometry';
import {
  resolveKeyCommand,
  resolvePointerGesture,
  toInputModifiers,
  usesSpaceDrag,
  type KeyCommand,
  type Keymap,
} from '../utils/keymap';
import { STANDARD_KEYMAP } from '../utils/keymap-presets';
import { interactionReducer } from './gridInteractionReducer';
import type { InteractionState } from './gridInteractionReducer';

/** ワイヤを引くモード → 回路 JSON のワイヤの極性（k の値） */
const WIRE_KIND_OF_MODE: Record<
  Extract<EditorMode, 'positive' | 'negative'>,
  WireKind
> = {
  positive: 'p',
  negative: 'n',
};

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
  /** モジュールの枠線・ラベルのクリック（View・Delete モード）。選択する */
  onSelectModule?: (index: number) => void;
  /** モジュールのドラッグを離した（View モード）。動いていれば delta が 0 でない */
  onModuleDragEnd?: (index: number, delta: Pos) => void;
  /** モジュールのダブルクリック（View モード） */
  onModuleDoubleClick?: (index: number) => void;
  /** モジュールの右クリック（View モード） */
  onModuleContextMenu?: (index: number, event: React.MouseEvent) => void;
  /**
   * キーで起こした操作（グリッドにフォーカスがあるとき）。可否の判断は呼び出し側が行い、処理したら true を返す
   * （true なら既定の動作を止める）。paste には最後にポインタがあったセル（なければ表示範囲の中央）を anchor に入れて渡す
   */
  onKeyCommand?: (command: KeyCommand) => boolean;
  /** 入力と操作の対応。省略時は標準のプリセット */
  keymap?: Keymap;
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
    onKeyUp: (event: React.KeyboardEvent<HTMLElement>) => void;
    onBlur: () => void;
  };
  svgHandlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseLeave: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
}

function clientToSvg(
  event: { clientX: number; clientY: number },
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
    onSelectModule,
    onModuleDragEnd,
    onModuleDoubleClick,
    onModuleContextMenu,
    onKeyCommand,
    keymap = STANDARD_KEYMAP,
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

  // Space を押しているか（Space+ドラッグでパンするキーマップのため）
  const spaceHeldRef = useRef(false);
  // 最後にポインタがあった位置（Ctrl/⌘+V の貼り付け位置）。View のポインタ移動のたびに描き直さないよう ref で持つ。
  // 記録したときの表示（offset・cellSize）も持ち、ホイールなどで表示が動いていたら画面の座標から求め直す
  const lastPointerRef = useRef<{
    clientX: number;
    clientY: number;
    cell: Pos | null;
    offset: Pos;
    cellSize: number;
  } | null>(null);
  // Space を押したままウィンドウからフォーカスが外れると keyup が届かないので、blur で戻す
  useEffect(() => {
    const release = () => {
      spaceHeldRef.current = false;
    };
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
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
              const updated = addWire(
                circuitInput,
                src,
                dst,
                WIRE_KIND_OF_MODE[mode]
              );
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

  /** ボタンを押したときのジェスチャ（パン・矩形選択） */
  const gestureOf = useCallback(
    (event: React.MouseEvent) =>
      resolvePointerGesture(
        keymap,
        event.button,
        toInputModifiers(event),
        spaceHeldRef.current
      ),
    [keymap]
  );

  // --- コンテナ mousedown（パンの開始） ---
  const onContainerMouseDown = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      // 前のドラッグの後に click が来なかった場合のフラグを捨てる（次の正規のクリックを捨てないように）
      dragEndedRef.current = false;
      if (gestureOf(event) !== 'pan') return;
      // 中ボタンでは、ブラウザの自動スクロール（Windows）・貼り付け（Linux）も止める
      event.preventDefault();
      dispatch({
        type: 'PAN_START',
        button: event.button,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      });
    },
    [offset.x, offset.y, gestureOf]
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

    const handleMouseUp = (event: MouseEvent) => {
      // バグ修正: 以前はパンの終了で常にフラグを立てていた。左ボタン以外（中ボタン）のドラッグや、
      // グリッドの外で離した場合は後続の click が起きないのでフラグが残り、次の正規のクリック
      // （ワイヤの始点・配置）が 1 回捨てられていた。click が続く場合（左ボタンでグリッドの中で離した）だけ立てる
      const target = event.target;
      if (
        state.button === 0 &&
        target instanceof Node &&
        svgRef.current?.contains(target)
      ) {
        dragEndedRef.current = true;
      }
      dispatch({ type: 'MOUSE_UP' });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [state, setOffset, svgRef]);

  // --- SVG mousedown（矩形選択開始） ---
  const onSvgMouseDown = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      suppressContextMenuRef.current = false;
      const gesture = gestureOf(event);
      // 浮かせた貼り付け。右ボタンも扱うので、既存のモード・ボタンの判定より先に分岐する
      if (floating) {
        // パンのジェスチャはコンテナの mousedown に任せる
        if (gesture === 'pan') return;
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
      if (gesture !== 'rect-select' && gesture !== 'rect-select-add') return;
      // モジュールの枠線・ラベルの mousedown は、矩形選択を始めない（選択・ドラッグ）
      if (
        event.target instanceof Element &&
        event.target.closest('[data-module-index]')
      ) {
        return;
      }

      const svgPoint = clientToSvg(event, svgRef);
      if (!svgPoint) return;

      // 追加選択かは押した時点のジェスチャで決める（プリセットごとに追加の修飾キーが違うため）
      const additive = gesture === 'rect-select-add';
      if (!additive) setViewSelectedCells([]);
      // セルの選択（矩形選択）を始めたら、モジュールの選択をクリアする
      setSelectedModule(null);

      dispatch({ type: 'RECT_SELECT_START', svgPoint, additive });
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
      gestureOf,
    ]
  );

  // --- キー入力（グリッドのコンテナにフォーカスがあるとき） ---
  // document では受けない（Dialog / Menu の Escape と競合するため）
  const onContainerKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      // Space の押下（Space+ドラッグのパン）。UI パーツのボタンにフォーカスがあるときの Space は、ボタンを押す操作に残す
      if (event.key === ' ' && usesSpaceDrag(keymap)) {
        if (event.target === event.currentTarget) {
          spaceHeldRef.current = true;
          event.preventDefault();
        }
        return;
      }
      const command = resolveKeyCommand(
        keymap,
        {
          key: event.key,
          code: event.code,
          isComposing: event.nativeEvent.isComposing,
        },
        toInputModifiers(event)
      );
      if (!command) return;
      // グリッドの上ではページ全体のテキストを選択させない（全選択を無視した場合も）
      if (command.kind === 'select-all') event.preventDefault();

      // 浮かせた貼り付けのキーは、通常のキー操作より先に処理する
      if (floating) {
        // 枠のドラッグ中は、見えている位置（ずれを含む）と確定する位置が違うので、キーを扱わない
        if (state.kind === 'paste-dragging') return;
        switch (command.kind) {
          case 'cancel':
          case 'delete-selection':
            floating.onCancel();
            break;
          case 'confirm':
            floating.onCommit(false);
            break;
          case 'move-selection':
            floating.onMoveBy(command.delta);
            break;
          case 'paste':
          case 'open-help':
            // もう一度の貼り付け（置き換え）とヘルプは通常どおり
            if (onKeyCommand?.(withPasteAnchor(command))) {
              event.preventDefault();
            }
            return;
          default:
            // 全選択・選択の解除・コピーなどは無視する
            return;
        }
        event.preventDefault();
        return;
      }
      if (onKeyCommand?.(withPasteAnchor(command))) event.preventDefault();

      /** paste に、ポインタの下のセル（なければ表示範囲の中央）を入れる */
      function withPasteAnchor(c: KeyCommand): KeyCommand {
        if (c.kind !== 'paste') return c;
        const pointer = pointerCell();
        if (pointer) return { ...c, anchor: pointer };
        const rect = svgRef.current?.getBoundingClientRect();
        return {
          ...c,
          anchor: viewportCenterCell(
            offset,
            cellSize,
            rect?.width ?? 0,
            rect?.height ?? 0
          ),
          centered: true,
        };
      }
    },
    [keymap, floating, state.kind, onKeyCommand, svgRef, offset, cellSize]
  );

  /**
   * いまポインタの下にあるセル（グリッドの外なら null）。
   * バグ修正（レビュー指摘）: 最後に mousemove したセルをそのまま使うと、ホイールでパン・ズームした後は
   * ポインタの下ではない（画面外のこともある）セルを指していた。表示が動いていれば画面の座標から求め直す
   */
  function pointerCell(): Pos | null {
    const last = lastPointerRef.current;
    if (!last) return null;
    if (
      last.cellSize === cellSize &&
      last.offset.x === offset.x &&
      last.offset.y === offset.y
    ) {
      return last.cell;
    }
    const svgPoint = clientToSvg(last, svgRef);
    if (!svgPoint) return null;
    const { gx, gy } = svgToGrid(svgPoint.x, svgPoint.y, cellSize);
    return { x: gx, y: gy };
  }

  const onContainerKeyUp = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key === ' ') spaceHeldRef.current = false;
    },
    []
  );
  // Space を押したままフォーカスが移ると keyup がコンテナに届かないので、blur で戻す
  const onContainerBlur = useCallback(() => {
    spaceHeldRef.current = false;
  }, []);

  // --- モジュールの枠線・ラベル ---
  // 浮かせている間は当たり判定を無効にする（クリックは確定、ダブルクリックで定義を開くなども起きない）
  const moduleInteractive = (mode === 'view' || mode === 'delete') && !floating;
  const onModuleMouseDown = useCallback(
    (index: number, event: React.MouseEvent) => {
      // パンのジェスチャならモジュールのドラッグを始めない（バブリングでコンテナのパンが始まる）
      if (event.button !== 0 || gestureOf(event) === 'pan') return;
      onSelectModule?.(index);
      if (mode !== 'view' || readOnly) return;
      const origin = cellFromEvent(event, svgRef, cellSize);
      if (origin) dispatch({ type: 'MODULE_DRAG_START', index, origin });
    },
    [mode, onSelectModule, svgRef, cellSize, readOnly, gestureOf]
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

  const onSvgMouseLeave = useCallback(() => {
    lastPointerRef.current = null;
    updateHover(null);
  }, [updateHover]);

  // --- SVG mousemove（ホバー・矩形選択更新） ---
  const onSvgMouseMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      const pointerCell = cellFromEvent(event, svgRef, cellSize);
      lastPointerRef.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        cell: pointerCell,
        offset,
        cellSize,
      };
      if (mode === 'place-sub') updateHover(pointerCell);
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
    [state, svgRef, setSelectionRect, mode, cellSize, updateHover, offset]
  );

  // --- SVG mouseup（矩形選択確定） ---
  const onSvgMouseUp = useCallback(() => {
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

    if (state.additive) {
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
  }, [
    state,
    circuit,
    cellSize,
    selectionRect,
    viewSelectedCells,
    setViewSelectedCells,
    setSelectionRect,
    onModuleDragEnd,
    floating,
  ]);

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
      onKeyUp: onContainerKeyUp,
      onBlur: onContainerBlur,
    },
    svgHandlers: {
      onMouseDown: onSvgMouseDown,
      onMouseMove: onSvgMouseMove,
      onMouseUp: onSvgMouseUp,
      onMouseLeave: onSvgMouseLeave,
    },
  };
}
