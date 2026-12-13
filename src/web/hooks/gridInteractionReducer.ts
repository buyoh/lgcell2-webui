import type { Pos, SelectionRect } from '../types/circuit';

/** グリッド操作の状態 */
export type InteractionState =
  | { kind: 'idle' }
  | { kind: 'cell-selected'; cell: Pos }
  | {
      kind: 'dragging';
      startX: number;
      startY: number;
      offsetX: number;
      offsetY: number;
    }
  | { kind: 'rectangle-selecting'; rect: SelectionRect }
  /** モジュールの枠線・ラベルを押してドラッグ中。origin は押したセル、current はポインタの下のセル */
  | { kind: 'module-dragging'; index: number; origin: Pos; current: Pos };

/** グリッド操作のアクション */
export type InteractionAction =
  | { type: 'CELL_CLICK'; pos: Pos; cellExists: boolean }
  | {
      type: 'SHIFT_MOUSE_DOWN';
      startX: number;
      startY: number;
      offsetX: number;
      offsetY: number;
    }
  | { type: 'RECT_SELECT_START'; svgPoint: { x: number; y: number } }
  | { type: 'MODULE_DRAG_START'; index: number; origin: Pos }
  | { type: 'MODULE_DRAG_MOVE'; current: Pos }
  | { type: 'MOUSE_UP' }
  | { type: 'CLEAR' };

/** グリッド操作の状態遷移 reducer。副作用を含まない純粋関数。 */
export function interactionReducer(
  state: InteractionState,
  action: InteractionAction
): InteractionState {
  switch (action.type) {
    case 'CELL_CLICK':
      // dragging / rectangle-selecting / module-dragging 中はクリックを無視
      if (
        state.kind === 'dragging' ||
        state.kind === 'rectangle-selecting' ||
        state.kind === 'module-dragging'
      ) {
        return state;
      }
      if (!action.cellExists) {
        return { kind: 'idle' };
      }
      if (state.kind === 'idle') {
        return { kind: 'cell-selected', cell: action.pos };
      }
      if (state.kind === 'cell-selected') {
        // 同じセル → 選択解除
        if (state.cell.x === action.pos.x && state.cell.y === action.pos.y) {
          return { kind: 'idle' };
        }
        // 2つ目のセル → idle に戻す（副作用は呼び出し元で処理）
        return { kind: 'idle' };
      }
      return state;

    case 'SHIFT_MOUSE_DOWN':
      // dragging / rectangle-selecting / module-dragging 中は無視
      if (
        state.kind === 'dragging' ||
        state.kind === 'rectangle-selecting' ||
        state.kind === 'module-dragging'
      ) {
        return state;
      }
      // cell-selected 中でも dragging に遷移（始点選択を破棄）
      return {
        kind: 'dragging',
        startX: action.startX,
        startY: action.startY,
        offsetX: action.offsetX,
        offsetY: action.offsetY,
      };

    case 'RECT_SELECT_START':
      if (state.kind !== 'idle') return state;
      return {
        kind: 'rectangle-selecting',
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

    case 'MOUSE_UP':
      if (state.kind === 'module-dragging') {
        return { kind: 'idle' };
      }
      if (state.kind === 'dragging') {
        return { kind: 'idle' };
      }
      if (state.kind === 'rectangle-selecting') {
        return { kind: 'idle' };
      }
      return state;

    case 'CLEAR':
      return { kind: 'idle' };

    default:
      return state;
  }
}
