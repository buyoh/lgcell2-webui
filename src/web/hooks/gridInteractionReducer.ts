import type { Pos, SelectionRect, UiPartKind } from '../types/circuit';

/** グリッド操作の状態 */
export type InteractionState =
  | { kind: 'idle' }
  | { kind: 'cell-selected'; cell: Pos }
  | {
      kind: 'dragging';
      /** パンを始めたボタン（左ボタンのときだけ、離した後の click を抑える） */
      button: number;
      startX: number;
      startY: number;
      offsetX: number;
      offsetY: number;
    }
  /** additive は押した時点で追加選択のジェスチャだったか */
  | { kind: 'rectangle-selecting'; rect: SelectionRect; additive: boolean }
  /** モジュールの枠線・ラベルを押してドラッグ中。origin は押したセル、current はポインタの下のセル */
  | { kind: 'module-dragging'; index: number; origin: Pos; current: Pos }
  /**
   * UI パーツを押してドラッグ中。origin はパーツのセル、current はポインタの下のセル。
   * additive は押した時点で追加選択のジェスチャだったか（動かさずに離したときの選択に使う）
   */
  | {
      kind: 'part-dragging';
      part: UiPartKind;
      origin: Pos;
      current: Pos;
      additive: boolean;
    }
  /**
   * 浮かせた貼り付けの枠を押してドラッグ中。ずれはポインタの移動量（画面の px）をピッチで割って丸める。
   * 押したセルを座標から求めないので、座標変換のない jsdom でも動く。ピッチは開始時の値（ドラッグ中のズームで飛ばない）
   */
  | {
      kind: 'paste-dragging';
      startX: number;
      startY: number;
      pitch: number;
      delta: Pos;
    };

/** グリッド操作のアクション */
export type InteractionAction =
  /** マス（ワイヤの有無を問わない）のクリック */
  | { type: 'CELL_CLICK'; pos: Pos }
  /** 背景のクリック（マスの当たり判定の外。useGridInteraction の handleBackgroundClick を参照） */
  | { type: 'BACKGROUND_CLICK' }
  | {
      type: 'PAN_START';
      button: number;
      startX: number;
      startY: number;
      offsetX: number;
      offsetY: number;
    }
  | {
      type: 'RECT_SELECT_START';
      svgPoint: { x: number; y: number };
      additive: boolean;
    }
  | { type: 'MODULE_DRAG_START'; index: number; origin: Pos }
  | { type: 'MODULE_DRAG_MOVE'; current: Pos }
  | {
      type: 'PART_DRAG_START';
      part: UiPartKind;
      origin: Pos;
      additive: boolean;
    }
  | { type: 'PART_DRAG_MOVE'; current: Pos }
  | { type: 'PASTE_DRAG_START'; startX: number; startY: number; pitch: number }
  | { type: 'PASTE_DRAG_MOVE'; clientX: number; clientY: number }
  | { type: 'MOUSE_UP' }
  | { type: 'CLEAR' };

/** ドラッグ系の状態か（この間はクリック・Shift+mousedown を無視する） */
function isAnyDrag(state: InteractionState): boolean {
  return (
    state.kind === 'dragging' ||
    state.kind === 'rectangle-selecting' ||
    state.kind === 'module-dragging' ||
    state.kind === 'part-dragging' ||
    state.kind === 'paste-dragging'
  );
}

/** グリッド操作の状態遷移 reducer。副作用を含まない純粋関数 */
export function interactionReducer(
  state: InteractionState,
  action: InteractionAction
): InteractionState {
  switch (action.type) {
    case 'CELL_CLICK':
      if (isAnyDrag(state)) return state;
      if (state.kind === 'idle') {
        return { kind: 'cell-selected', cell: action.pos };
      }
      // cell-selected: 同じセルなら選択解除、2つ目のセルなら（副作用は呼び出し元で処理して）idle に戻す
      return { kind: 'idle' };

    case 'BACKGROUND_CLICK':
      if (isAnyDrag(state)) return state;
      return { kind: 'idle' };

    case 'PAN_START':
      if (isAnyDrag(state)) return state;
      // cell-selected 中でも dragging に遷移（始点選択を破棄）
      return {
        kind: 'dragging',
        button: action.button,
        startX: action.startX,
        startY: action.startY,
        offsetX: action.offsetX,
        offsetY: action.offsetY,
      };

    case 'RECT_SELECT_START':
      if (state.kind !== 'idle') return state;
      return {
        kind: 'rectangle-selecting',
        additive: action.additive,
        rect: {
          startX: action.svgPoint.x,
          startY: action.svgPoint.y,
          currentX: action.svgPoint.x,
          currentY: action.svgPoint.y,
        },
      };

    case 'MODULE_DRAG_START':
      if (state.kind !== 'idle' && state.kind !== 'cell-selected') {
        return state;
      }
      return {
        kind: 'module-dragging',
        index: action.index,
        origin: action.origin,
        current: action.origin,
      };

    case 'MODULE_DRAG_MOVE':
      if (state.kind !== 'module-dragging') return state;
      if (
        state.current.x === action.current.x &&
        state.current.y === action.current.y
      ) {
        return state;
      }
      return { ...state, current: action.current };

    case 'PART_DRAG_START':
      if (state.kind !== 'idle' && state.kind !== 'cell-selected') {
        return state;
      }
      return {
        kind: 'part-dragging',
        part: action.part,
        origin: action.origin,
        current: action.origin,
        additive: action.additive,
      };

    case 'PART_DRAG_MOVE':
      if (state.kind !== 'part-dragging') return state;
      if (
        state.current.x === action.current.x &&
        state.current.y === action.current.y
      ) {
        return state;
      }
      return { ...state, current: action.current };

    case 'PASTE_DRAG_START':
      if (state.kind !== 'idle' && state.kind !== 'cell-selected') {
        return state;
      }
      return {
        kind: 'paste-dragging',
        startX: action.startX,
        startY: action.startY,
        pitch: action.pitch,
        delta: { x: 0, y: 0 },
      };

    case 'PASTE_DRAG_MOVE': {
      if (state.kind !== 'paste-dragging') return state;
      // `|| 0` で -0 を 0 にする（差分を比べる・テストで等価を見るときに紛れない）
      const x = Math.round((action.clientX - state.startX) / state.pitch) || 0;
      const y = Math.round((action.clientY - state.startY) / state.pitch) || 0;
      // 丸めたずれが変わらなければ同じ state を返す（mousemove ごとに貼り付けの計算をし直さない）
      if (x === state.delta.x && y === state.delta.y) return state;
      return { ...state, delta: { x, y } };
    }

    case 'MOUSE_UP':
      return isAnyDrag(state) ? { kind: 'idle' } : state;

    case 'CLEAR':
      return { kind: 'idle' };
  }
}
