import { describe, it, expect } from 'vitest';
import { interactionReducer } from '../../../web/hooks/gridInteractionReducer';
import type {
  InteractionState,
  InteractionAction,
} from '../../../web/hooks/gridInteractionReducer';

const idle: InteractionState = { kind: 'idle' };
const cellSelected: InteractionState = {
  kind: 'cell-selected',
  cell: { x: 0, y: 0 },
};
const dragging: InteractionState = {
  kind: 'dragging',
  button: 0,
  startX: 0,
  startY: 0,
  offsetX: 0,
  offsetY: 0,
};
const rectSelecting: InteractionState = {
  kind: 'rectangle-selecting',
  additive: false,
  rect: { startX: 0, startY: 0, currentX: 10, currentY: 10 },
};

const cellClick = (x: number, y: number): InteractionAction => ({
  type: 'CELL_CLICK',
  pos: { x, y },
});
const backgroundClick: InteractionAction = { type: 'BACKGROUND_CLICK' };
const shiftMouseDown: InteractionAction = {
  type: 'PAN_START',
  button: 0,
  startX: 100,
  startY: 200,
  offsetX: 10,
  offsetY: 20,
};
const rectSelectStart: InteractionAction = {
  type: 'RECT_SELECT_START',
  svgPoint: { x: 10, y: 20 },
  additive: false,
};
const mouseUp: InteractionAction = { type: 'MOUSE_UP' };

describe('interactionReducer', () => {
  it.each<[string, InteractionState, InteractionAction, InteractionState]>([
    [
      'idle → cell-selected: セルクリックで始点選択',
      idle,
      cellClick(1, 2),
      { kind: 'cell-selected', cell: { x: 1, y: 2 } },
    ],
    [
      'cell-selected → idle: 2つ目のセルクリック',
      cellSelected,
      cellClick(1, 1),
      idle,
    ],
    [
      'cell-selected → idle: 同じセルのクリックで選択解除',
      cellSelected,
      cellClick(0, 0),
      idle,
    ],
    [
      'cell-selected → idle: 背景のクリック',
      cellSelected,
      backgroundClick,
      idle,
    ],
    ['idle → idle: 背景のクリック', idle, backgroundClick, idle],
    [
      'idle → dragging: Shift+mousedown でドラッグ開始',
      idle,
      shiftMouseDown,
      {
        kind: 'dragging',
        button: 0,
        startX: 100,
        startY: 200,
        offsetX: 10,
        offsetY: 20,
      },
    ],
    [
      'cell-selected → dragging: 始点選択中のドラッグ開始で始点を破棄',
      cellSelected,
      shiftMouseDown,
      {
        kind: 'dragging',
        button: 0,
        startX: 100,
        startY: 200,
        offsetX: 10,
        offsetY: 20,
      },
    ],
    [
      'idle → rectangle-selecting: 矩形選択開始',
      idle,
      rectSelectStart,
      {
        kind: 'rectangle-selecting',
        additive: false,
        rect: { startX: 10, startY: 20, currentX: 10, currentY: 20 },
      },
    ],
    ['dragging → idle: MOUSE_UP でドラッグ終了', dragging, mouseUp, idle],
    [
      'rectangle-selecting → idle: MOUSE_UP で矩形選択確定',
      rectSelecting,
      mouseUp,
      idle,
    ],
  ])('%s', (_, state, action, expected) => {
    expect(interactionReducer(state, action)).toEqual(expected);
  });

  it.each<[string, InteractionState, InteractionAction]>([
    ['dragging 中の CELL_CLICK', dragging, cellClick(1, 1)],
    ['rectangle-selecting 中の CELL_CLICK', rectSelecting, cellClick(1, 1)],
    ['dragging 中の BACKGROUND_CLICK', dragging, backgroundClick],
    [
      'rectangle-selecting 中の BACKGROUND_CLICK',
      rectSelecting,
      backgroundClick,
    ],
    ['dragging 中の PAN_START', dragging, shiftMouseDown],
    ['rectangle-selecting 中の PAN_START', rectSelecting, shiftMouseDown],
    ['cell-selected 中の RECT_SELECT_START', cellSelected, rectSelectStart],
    ['idle での MOUSE_UP', idle, mouseUp],
    ['cell-selected での MOUSE_UP', cellSelected, mouseUp],
  ])('%s は無視される（同じ状態を返す）', (_, state, action) => {
    expect(interactionReducer(state, action)).toBe(state);
  });

  it('CLEAR で任意の状態から idle に戻る', () => {
    for (const state of [idle, cellSelected, dragging, rectSelecting]) {
      expect(interactionReducer(state, { type: 'CLEAR' })).toEqual(idle);
    }
  });

  describe('module-dragging', () => {
    const start = interactionReducer(idle, {
      type: 'MODULE_DRAG_START',
      index: 2,
      origin: { x: 1, y: 1 },
    });

    it('MODULE_DRAG_START で、押したセルを origin・current にしてドラッグを始める', () => {
      expect(start).toEqual({
        kind: 'module-dragging',
        index: 2,
        origin: { x: 1, y: 1 },
        current: { x: 1, y: 1 },
      });
    });

    it('MODULE_DRAG_MOVE で current を更新し、同じセルなら同じ状態を返す', () => {
      const moved = interactionReducer(start, {
        type: 'MODULE_DRAG_MOVE',
        current: { x: 3, y: 0 },
      });
      expect(moved).toMatchObject({ current: { x: 3, y: 0 } });
      expect(
        interactionReducer(moved, {
          type: 'MODULE_DRAG_MOVE',
          current: { x: 3, y: 0 },
        })
      ).toBe(moved);
    });

    it('MOUSE_UP で idle に戻り、ドラッグ中のクリック・パンは無視する', () => {
      expect(interactionReducer(start, mouseUp)).toEqual(idle);
      expect(interactionReducer(start, cellClick(0, 0))).toBe(start);
      expect(interactionReducer(start, shiftMouseDown)).toBe(start);
    });

    it('ドラッグ中でなければ MODULE_DRAG_MOVE を無視する', () => {
      expect(
        interactionReducer(idle, {
          type: 'MODULE_DRAG_MOVE',
          current: { x: 1, y: 1 },
        })
      ).toBe(idle);
    });
  });
});

describe('浮かせた貼り付けのドラッグ', () => {
  const start: InteractionAction = {
    type: 'PASTE_DRAG_START',
    startX: 100,
    startY: 100,
    pitch: 60,
  };
  const moveTo = (clientX: number, clientY: number): InteractionAction => ({
    type: 'PASTE_DRAG_MOVE',
    clientX,
    clientY,
  });

  it('idle・cell-selected から始め、ほかのドラッグ中は始めない', () => {
    expect(interactionReducer(idle, start)).toMatchObject({
      kind: 'paste-dragging',
      delta: { x: 0, y: 0 },
    });
    expect(interactionReducer(cellSelected, start).kind).toBe('paste-dragging');
    expect(interactionReducer(dragging, start)).toBe(dragging);
    expect(interactionReducer(rectSelecting, start)).toBe(rectSelecting);
  });

  it('移動量をピッチで割って丸める。丸めた値が変わらなければ同じ state を返す', () => {
    const s1 = interactionReducer(idle, start);
    const s2 = interactionReducer(s1, moveTo(100 + 89, 100 - 31));
    expect(s2).toMatchObject({ delta: { x: 1, y: -1 } });
    expect(interactionReducer(s2, moveTo(100 + 80, 100 - 40))).toBe(s2);
    // 開始位置へ戻すと 0（-0 にならない）
    expect(interactionReducer(s2, moveTo(95, 105))).toMatchObject({
      delta: { x: 0, y: 0 },
    });
  });

  it('MOUSE_UP で idle に戻り、ドラッグ中はセルのクリック・Shift の mousedown を無視する', () => {
    const s1 = interactionReducer(idle, start);
    expect(interactionReducer(s1, cellClick(1, 1))).toBe(s1);
    expect(interactionReducer(s1, shiftMouseDown)).toBe(s1);
    expect(interactionReducer(s1, { type: 'MOUSE_UP' })).toEqual(idle);
  });
});
