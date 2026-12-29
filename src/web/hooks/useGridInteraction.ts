import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useLatest } from './useLatest';
import { useAtom, useSetAtom } from 'jotai';
import type React from 'react';
import type { CircuitJson } from 'lgcell2-core';
import type {
  Circuit,
  EditorMode,
  Pos,
  SelectionRect,
  UiPartKind,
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
  clientToSvgPoint,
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

/**
 * 矩形選択とみなすポインタの移動量（SVG 座標）。これより小さければクリックとして扱い、
 * 矩形選択で選択を置き換えずに、click（handleCellClick）でセルの選択を切り替える
 */
const RECT_SELECT_MIN_DRAG = 4;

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
  /** UI パーツのドラッグを離した（View モード・編集できるとき）。動いていれば delta が 0 でない */
  onPartDragEnd?: (kind: UiPartKind, from: Pos, delta: Pos) => void;
  /**
   * キーで起こした操作（グリッドにフォーカスがあるとき）。可否の判断は呼び出し側が行い、処理したら true を返す
   * （true なら既定の動作を止める）。paste には最後にポインタがあったセル（なければ表示範囲の中央）を anchor に入れて渡す
   */
  onKeyCommand?: (command: KeyCommand) => boolean;
  /** 入力と操作の対応。省略時は標準のプリセット */
  keymap?: Keymap;
  /**
   * 編集できない（インスタンスタブ・シミュレーション中）。モジュール・UI パーツのドラッグを始めない
   * （選択・ダブルクリックはできる）
   */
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

/** ドラッグ中の UI パーツ（種類・元のセル）と移動量 */
export interface PartDrag {
  kind: UiPartKind;
  pos: Pos;
  delta: Pos;
}

/** UI パーツの当たり判定のイベント */
export interface PartHandlers {
  onMouseDown: (kind: UiPartKind, pos: Pos, event: React.MouseEvent) => void;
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
  /** マス（ワイヤの有無を問わない）のクリック。GridCellHitArea の目印のマスの当たり判定から呼ぶ */
  handleCellClick: (pos: Pos) => void;
  /**
   * 背景のクリック（handleBackgroundClick のコメントを参照）。GridView の <svg> の onClick と、
   * 押したマスと離したマスが違う地のクリック（handleSurfaceClick）から呼ぶ
   */
  handleBackgroundClick: () => void;
  /** 地（表示範囲を覆う当たり判定）のクリック。ポインタの座標からマスを求める。GridView の onSurfaceClick に渡す */
  handleSurfaceClick: (event: React.MouseEvent) => void;
  clearSelection: () => void;
  /** place-sub モードでホバー中のセル。SVG の外では null */
  hoverCell: Pos | null;
  /** モジュールの当たり判定のイベント。当たり判定のないモード（Positive など）では null */
  moduleHandlers: ModuleHandlers | null;
  /** ドラッグ中のモジュールと移動量 */
  moduleDrag: { index: number; delta: Pos } | null;
  /** UI パーツの当たり判定のイベント。ドラッグで動かせないとき（View 以外・編集できない）は null */
  partHandlers: PartHandlers | null;
  /** ドラッグ中の UI パーツ（種類・元のセル）と移動量 */
  partDrag: PartDrag | null;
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

/**
 * 画面の座標を SVG の座標（offset を含む）に変換する。viewBox は要素の大きさで固定し、
 * 中身を offset の分だけ動かしているので、getScreenCTM ではなく要素の矩形と offset から求める
 */
function clientToSvg(
  event: { clientX: number; clientY: number },
  svgRef: React.RefObject<SVGSVGElement | null>,
  offset: Pos
): { x: number; y: number } | null {
  const svg = svgRef.current;
  if (!svg) return null;
  return clientToSvgPoint(event, svg.getBoundingClientRect(), offset);
}

/**
 * ポインタの下のセル。セルの当たり判定（data-cell）の上ならそのセル、それ以外は座標から求める。
 * offset は表示範囲の左上（SVG 座標）
 */
export function cellFromEvent(
  event: React.MouseEvent,
  svgRef: React.RefObject<SVGSVGElement | null>,
  cellSize: number,
  offset: Pos
): Pos | null {
  const target = event.target;
  if (target instanceof Element) {
    const key = target.closest('[data-cell]')?.getAttribute('data-cell');
    if (key) {
      const [x, y] = key.split(',').map(Number);
      return { x, y };
    }
  }
  const svgPoint = clientToSvg(event, svgRef, offset);
  if (!svgPoint) return null;
  const { gx, gy } = svgToGrid(svgPoint.x, svgPoint.y, cellSize);
  return { x: gx, y: gy };
}

function dragDelta(
  state: Extract<
    InteractionState,
    { kind: 'module-dragging' } | { kind: 'part-dragging' }
  >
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
    onPartDragEnd,
    onKeyCommand,
    keymap = STANDARD_KEYMAP,
    readOnly = false,
    floating = null,
  } = params;

  const [state, dispatch] = useReducer(interactionReducer, { kind: 'idle' });
  // イベントのときにだけ座標を求めるコールバックは、offset を deps に入れずにこの ref で読む
  // （deps に入れると、パンのたびにコールバックが変わり、層の memo が効かなくなる）
  const offsetRef = useLatest(offset);
  const [viewSelectedCells, setViewSelectedCells] = useAtom(
    viewSelectedCellsAtom
  );
  const [selectionRect, setSelectionRect] = useAtom(selectionRectAtom);
  const setSelectedModule = useSetAtom(selectedModuleAtom);

  // ドラッグ直後のクリック抑制用フラグ
  const dragEndedRef = useRef(false);
  // 浮かせた貼り付けが直前の mousedown を処理した（続く click でセルの選択を切り替えない）。
  // dragEndedRef はコンテナの mousedown（SVG の mousedown の後に届く）で戻るので、別に持つ
  const floatingClickRef = useRef(false);
  // 直前の矩形選択が動かさずに離した追加選択のジェスチャだった（続く click でマスを選択に足す・外す）。
  // バグ修正（レビュー指摘）: これがないと Ctrl/⌘+クリックが選択を置き換え、複数のセルの選択が消えていた
  const additiveClickRef = useRef(false);
  // 直前の左ボタンの mousedown で押したマス。地のクリックで、押したマスと離したマスが違えば背景のクリックにする。
  // click を受けたら消す（次の click の mousedown がまた記録する）
  const pressedCellRef = useRef<Pos | null>(null);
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
    // セルが変わらない mousemove で再描画しない（ホバーのたびにグリッド全体を描き直さない）
    setHover((prev) =>
      prev === cell ||
      (prev !== null && cell !== null && prev.x === cell.x && prev.y === cell.y)
        ? prev
        : cell
    );
  }, []);

  /**
   * View モードのクリック。そのマスだけを選択する。そのマスだけを選択していれば選択を解除する。
   * 追加選択のジェスチャ（additive）なら、ほかの選択を残してそのマスを選択に足す・外す
   */
  const toggleViewSelection = useCallback(
    (pos: Pos, additive = false) => {
      setSelectedModule(null);
      setViewSelectedCells((prev) => {
        const selected = prev.some((c) => c.x === pos.x && c.y === pos.y);
        if (additive) {
          return selected
            ? prev.filter((c) => !(c.x === pos.x && c.y === pos.y))
            : [...prev, pos];
        }
        return selected && prev.length === 1 ? [] : [pos];
      });
    },
    [setSelectedModule, setViewSelectedCells]
  );

  /**
   * click を受けたときに最初に呼ぶ。ドラッグ・浮かせた貼り付けの直後の click なら null（捨てる）。
   * そうでなければ、押した時点で追加選択のジェスチャだったかを返す。どちらの場合もフラグを戻す
   */
  const takeClick = useCallback((): { additive: boolean } | null => {
    if (dragEndedRef.current) {
      dragEndedRef.current = false;
      return null;
    }
    if (floatingClickRef.current) {
      floatingClickRef.current = false;
      return null;
    }
    const additive = additiveClickRef.current;
    additiveClickRef.current = false;
    return { additive };
  }, []);

  // --- マスのクリック ---
  /** マス（ワイヤの有無を問わない）のクリック。pos は当たり判定で受けたマス */
  const handleCellClick = useCallback(
    (pos: Pos) => {
      const click = takeClick();
      if (click === null) return;

      // pos は当たり判定で受けたマス（背景のクリックは handleBackgroundClick）
      switch (mode) {
        case 'view':
          toggleViewSelection(pos, click.additive);
          return;
        case 'place-sub':
          onPlaceModule?.(pos);
          return;
        case 'place-input-port':
          onPlaceInputPort?.(pos);
          return;
        case 'place-output-port':
          onPlaceOutputPort?.(pos);
          return;
        case 'place-part':
          onPlacePart?.(pos);
          return;
        case 'positive':
        case 'negative':
        case 'delete':
          break;
        default: {
          const exhaustive: never = mode;
          return exhaustive;
        }
      }

      if (state.kind === 'dragging') return;

      // cell-selected 状態で 2 つ目のセルが選択された場合、Wire 操作を実行
      if (state.kind === 'cell-selected') {
        const src = state.cell;
        const dst = pos;
        if (!(src.x === dst.x && src.y === dst.y)) {
          if (mode === 'positive' || mode === 'negative') {
            const error = validateWireAddition(circuitInput, src, dst);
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

      dispatch({ type: 'CELL_CLICK', pos });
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
      toggleViewSelection,
      takeClick,
    ]
  );

  // --- 背景のクリック ---
  /**
   * 背景のクリック。マスとして扱わない click で、座標を持たない。
   * <svg> に届いた click（SVG の余白、上の層の要素（モジュールの枠線・ラベル、UI パーツ）の click）と、
   * マスで押して別のマスで離した地の click（handleSurfaceClick が回す）を含む
   */
  const handleBackgroundClick = useCallback(() => {
    pressedCellRef.current = null;
    if (takeClick() === null) return;

    switch (mode) {
      case 'view':
        // 選択を変えない。モジュールの枠線のクリックも <svg> に届くので、ここで選択を解除すると、
        // 選んだばかりのモジュールの選択が消える
        return;
      case 'place-sub':
      case 'place-part':
      case 'place-input-port':
      case 'place-output-port':
        // バグ修正: 背景のクリックを、ダミーの座標 (0, 0) と cellExists = false で handleCellClick に渡していた。
        // 配置モードではマスを押して別のマスで離すと click が共通の祖先の SVG に届くため、ドラッグするだけで (0, 0) に
        // パーツを置く・外す、あるいは「ボタンのセルにはワイヤを入力できません」を出していた。
        // 背景のクリックを座標を持たない handleBackgroundClick に分け、配置モードでは何もしない。
        // （今は地が 1 枚の rect なので、マスをまたぐ click は handleSurfaceClick が押したマスと比べてここに回す）
        return;
      case 'positive':
      case 'negative':
      case 'delete':
        // 選んだ 1 つ目のセルを解除する
        dispatch({ type: 'BACKGROUND_CLICK' });
        return;
      default: {
        const exhaustive: never = mode;
        return exhaustive;
      }
    }
  }, [mode, takeClick]);

  // --- 地のクリック ---
  /**
   * 地（表示範囲を覆う 1 枚の当たり判定）のクリック。ポインタの座標からマスを求めて handleCellClick に渡す。
   * マスで押して別のマスで離した click は、背景のクリックにする。マスごとに当たり判定があった頃は、
   * click が共通の祖先の <svg> に届いて背景のクリックになっていた。1 枚の rect ではその rect に届くので、
   * 押したマスを覚えておいて比べ、配置モードでドラッグするだけで置く・ワイヤを足すことを防ぐ
   */
  const handleSurfaceClick = useCallback(
    (event: React.MouseEvent) => {
      const pressed = pressedCellRef.current;
      pressedCellRef.current = null;
      const pos = cellFromEvent(event, svgRef, cellSize, offsetRef.current);
      // 座標が求まらないときは何もしない（rect の上の click は背景のクリックではない）
      if (!pos) return;
      if (pressed !== null && (pressed.x !== pos.x || pressed.y !== pos.y)) {
        handleBackgroundClick();
        return;
      }
      handleCellClick(pos);
    },
    [svgRef, cellSize, offsetRef, handleCellClick, handleBackgroundClick]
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
      floatingClickRef.current = false;
      additiveClickRef.current = false;
      // click が起きるのは左ボタンだけ。ほかのボタンでは押したマスを残さない
      pressedCellRef.current =
        event.button === 0
          ? cellFromEvent(event, svgRef, cellSize, offsetRef.current)
          : null;
      const gesture = gestureOf(event);
      // 浮かせた貼り付け。右ボタンも扱うので、既存のモード・ボタンの判定より先に分岐する
      if (floating) {
        // パンのジェスチャはコンテナの mousedown に任せる
        if (gesture === 'pan') return;
        // 続く click でセルの選択を切り替えない（確定・取り消し・枠のドラッグのクリック）
        floatingClickRef.current = true;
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
        // 枠の外は確定。続く click は floatingClickRef で抑える
        floating.onCommit(true);
        return;
      }
      if (mode !== 'view') return;
      if (gesture !== 'rect-select' && gesture !== 'rect-select-add') return;
      // モジュールの枠線・ラベル、ドラッグできる UI パーツの mousedown は、矩形選択を始めない（選択・ドラッグ）
      if (
        event.target instanceof Element &&
        event.target.closest('[data-module-index], [data-part-draggable]')
      ) {
        return;
      }

      const svgPoint = clientToSvg(event, svgRef, offsetRef.current);
      if (!svgPoint) return;

      // 追加選択かは押した時点のジェスチャで決める（プリセットごとに追加の修飾キーが違うため）。
      // 選択の置き換え・モジュールの選択のクリアは、離した時点で矩形選択だったとき（動かした）に行う。
      // 動かさずに離したら click としてマスの選択を切り替える（押した時点で消すと、切り替えの元が分からない）
      const additive = gesture === 'rect-select-add';

      dispatch({ type: 'RECT_SELECT_START', svgPoint, additive });
      setSelectionRect({
        startX: svgPoint.x,
        startY: svgPoint.y,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });
    },
    [mode, svgRef, setSelectionRect, floating, cellSize, gestureOf, offsetRef]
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
    const svgPoint = clientToSvg(last, svgRef, offset);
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
      const origin = cellFromEvent(event, svgRef, cellSize, offsetRef.current);
      if (origin) dispatch({ type: 'MODULE_DRAG_START', index, origin });
    },
    [mode, onSelectModule, svgRef, cellSize, readOnly, gestureOf, offsetRef]
  );
  // --- UI パーツ ---
  // View モードで編集できるときだけドラッグで動かす。シミュレーション中はボタンを押す操作に使う（readOnly）
  const partInteractive =
    mode === 'view' && !readOnly && !floating && onPartDragEnd !== undefined;
  const onPartMouseDown = useCallback(
    (kind: UiPartKind, pos: Pos, event: React.MouseEvent) => {
      // パンのジェスチャならドラッグを始めない（バブリングでコンテナのパンが始まる）
      const gesture = gestureOf(event);
      if (event.button !== 0 || gesture === 'pan') return;
      dispatch({
        type: 'PART_DRAG_START',
        part: kind,
        origin: pos,
        additive: gesture === 'rect-select-add',
      });
    },
    [gestureOf]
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
    if (
      state.kind !== 'module-dragging' &&
      state.kind !== 'part-dragging' &&
      state.kind !== 'paste-dragging'
    ) {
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
      const viewOffset = offsetRef.current;
      const pointerCell = cellFromEvent(event, svgRef, cellSize, viewOffset);
      lastPointerRef.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        cell: pointerCell,
        offset: viewOffset,
        cellSize,
      };
      if (mode === 'place-sub') updateHover(pointerCell);
      if (state.kind === 'module-dragging') {
        if (pointerCell) {
          dispatch({ type: 'MODULE_DRAG_MOVE', current: pointerCell });
        }
        return;
      }
      if (state.kind === 'part-dragging') {
        if (pointerCell) {
          dispatch({ type: 'PART_DRAG_MOVE', current: pointerCell });
        }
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

      const svgPoint = clientToSvg(event, svgRef, viewOffset);
      if (!svgPoint) return;

      setSelectionRect({
        startX: state.rect.startX,
        startY: state.rect.startY,
        currentX: svgPoint.x,
        currentY: svgPoint.y,
      });
    },
    [state, svgRef, setSelectionRect, mode, cellSize, updateHover, offsetRef]
  );

  // --- SVG mouseup（矩形選択確定） ---
  const onSvgMouseUp = useCallback(() => {
    if (state.kind === 'module-dragging') {
      const delta = dragDelta(state);
      if (delta.x !== 0 || delta.y !== 0) {
        // 離した後の click（背景のクリック。handleBackgroundClick）を抑制する
        dragEndedRef.current = true;
        onModuleDragEnd?.(state.index, delta);
      }
      dispatch({ type: 'MOUSE_UP' });
      return;
    }
    if (state.kind === 'part-dragging') {
      const delta = dragDelta(state);
      // 離した後の click（SVG の背景のクリック）を抑制する。動かしていなければ、パーツのマスのクリックとして
      // 選択を切り替える（パーツがマスの当たり判定を覆うので、マスの click は届かない）
      dragEndedRef.current = true;
      if (delta.x !== 0 || delta.y !== 0) {
        onPartDragEnd?.(state.part, state.origin, delta);
      } else {
        toggleViewSelection(state.origin, state.additive);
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
    setSelectionRect(null);
    dispatch({ type: 'MOUSE_UP' });
    // 動かさずに離したらクリック。選択は続く click（handleCellClick）で切り替える
    if (
      Math.abs(currentX - startX) < RECT_SELECT_MIN_DRAG &&
      Math.abs(currentY - startY) < RECT_SELECT_MIN_DRAG
    ) {
      additiveClickRef.current = state.additive;
      return;
    }
    // 矩形選択を確定した。離した後の click でマスの選択を切り替えない
    dragEndedRef.current = true;
    // セルの選択（矩形選択）をしたら、モジュールの選択をクリアする
    setSelectedModule(null);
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
  }, [
    state,
    circuit,
    cellSize,
    selectionRect,
    viewSelectedCells,
    setViewSelectedCells,
    setSelectionRect,
    setSelectedModule,
    onModuleDragEnd,
    onPartDragEnd,
    toggleViewSelection,
    floating,
  ]);

  // 層（GridSelection・GridModules・GridParts）は React.memo なので、値が変わらない限り同じ参照を渡す
  const selectedCell = state.kind === 'cell-selected' ? state.cell : null;
  const selectedCells = useMemo<Pos[]>(
    () =>
      mode === 'view'
        ? viewSelectedCells
        : selectedCell !== null
          ? [selectedCell]
          : [],
    [mode, viewSelectedCells, selectedCell]
  );
  const moduleHandlers = useMemo<ModuleHandlers | null>(
    () =>
      moduleInteractive
        ? {
            onMouseDown: onModuleMouseDown,
            onDoubleClick: onModuleDoubleClickHandler,
            onContextMenu: onModuleContextMenuHandler,
          }
        : null,
    [
      moduleInteractive,
      onModuleMouseDown,
      onModuleDoubleClickHandler,
      onModuleContextMenuHandler,
    ]
  );
  const partHandlers = useMemo<PartHandlers | null>(
    () => (partInteractive ? { onMouseDown: onPartMouseDown } : null),
    [partInteractive, onPartMouseDown]
  );

  return {
    interactionState: state,
    isDragging: state.kind === 'dragging',
    selectedCells,
    selectionRect,
    handleCellClick,
    handleBackgroundClick,
    handleSurfaceClick,
    clearSelection,
    hoverCell: mode === 'place-sub' ? hover : null,
    moduleHandlers,
    moduleDrag:
      state.kind === 'module-dragging'
        ? { index: state.index, delta: dragDelta(state) }
        : null,
    partHandlers,
    partDrag:
      state.kind === 'part-dragging'
        ? { kind: state.part, pos: state.origin, delta: dragDelta(state) }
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
