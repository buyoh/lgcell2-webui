import { describe, it, expect } from 'vitest';
import { interactionReducer } from '../../../web/hooks/gridInteractionReducer';
import type {
  InteractionState,
  InteractionAction,
} from '../../../web/hooks/gridInteractionReducer';

const idle: InteractionState = { kind: 'idle' };

describe('interactionReducer', () => {
  describe('CELL_CLICK', () => {
    it('idle → cell-selected: セルクリックで始点選択', () => {
      const action: InteractionAction = {
        type: 'CELL_CLICK',
        pos: { x: 1, y: 2 },
        cellExists: true,
      };
      const next = interactionReducer(idle, action);
      expect(next).toEqual({ kind: 'cell-selected', cell: { x: 1, y: 2 } });
    });

    it('cell-selected → idle: 2つ目のセルクリックで idle に戻る', () => {
      const state: InteractionState = {
        kind: 'cell-selected',
        cell: { x: 0, y: 0 },
      };
      const action: InteractionAction = {
        type: 'CELL_CLICK',
        pos: { x: 1, y: 1 },
        cellExists: true,
      };
      const next = interactionReducer(state, action);
      expect(next).toEqual({ kind: 'idle' });
    });

    it('cell-selected + 同セル → idle: 同じセルクリックで選択解除', () => {
      const state: InteractionState = {
        kind: 'cell-selected',
        cell: { x: 3, y: 4 },
      };
      const action: InteractionAction = {
        type: 'CELL_CLICK',
        pos: { x: 3, y: 4 },
        cellExists: true,
      };
      const next = interactionReducer(state, action);
      expect(next).toEqual({ kind: 'idle' });
    });

    it('cellExists=false → idle に戻る', () => {
      const state: InteractionState = {
        kind: 'cell-selected',
        cell: { x: 0, y: 0 },
      };
      const action: InteractionAction = {
        type: 'CELL_CLICK',
        pos: { x: 99, y: 99 },
        cellExists: false,
      };
      const next = interactionReducer(state, action);
      expect(next).toEqual({ kind: 'idle' });
    });

    it('dragging 中の CELL_CLICK は無視される', () => {
      const state: InteractionState = {
        kind: 'dragging',
        startX: 0,
        startY: 0,
        offsetX: 0,
        offsetY: 0,
      };
      const action: InteractionAction = {
        type: 'CELL_CLICK',
        pos: { x: 1, y: 1 },
        cellExists: true,
      };
      const next = interactionReducer(state, action);
      expect(next).toBe(state);
    });

    it('rectangle-selecting 中の CELL_CLICK は無視される', () => {
      const state: InteractionState = {
        kind: 'rectangle-selecting',
        rect: { startX: 0, startY: 0, currentX: 10, currentY: 10 },
      };
      const action: InteractionAction = {
        type: 'CELL_CLICK',
        pos: { x: 1, y: 1 },
        cellExists: true,
      };
      const next = interactionReducer(state, action);
      expect(next).toBe(state);
    });
  });

  describe('SHIFT_MOUSE_DOWN', () => {
    it('idle → dragging: Shift+mousedown でドラッグ開始', () => {
      const action: InteractionAction = {
        type: 'SHIFT_MOUSE_DOWN',
        startX: 100,
        startY: 200,
        offsetX: 10,
        offsetY: 20,
      };
      const next = interactionReducer(idle, action);
      expect(next).toEqual({
        kind: 'dragging',
        startX: 100,
        startY: 200,
        offsetX: 10,
        offsetY: 20,
      });
    });

    it('cell-selected → dragging: 始点選択中にドラッグ開始（始点破棄）', () => {
      const state: InteractionState = {
        kind: 'cell-selected',
        cell: { x: 5, y: 5 },
      };
      const action: InteractionAction = {
        type: 'SHIFT_MOUSE_DOWN',
        startX: 100,
        startY: 200,
        offsetX: 0,
        offsetY: 0,
      };
      const next = interactionReducer(state, action);
      expect(next.kind).toBe('dragging');
    });

    it('dragging 中の SHIFT_MOUSE_DOWN は無視される', () => {
      const state: InteractionState = {
        kind: 'dragging',
        startX: 0,
        startY: 0,
        offsetX: 0,
        offsetY: 0,
      };
      const action: InteractionAction = {
        type: 'SHIFT_MOUSE_DOWN',
        startX: 50,
        startY: 50,
        offsetX: 0,
        offsetY: 0,
      };
      const next = interactionReducer(state, action);
      expect(next).toBe(state);
    });

    it('rectangle-selecting 中の SHIFT_MOUSE_DOWN は無視される', () => {
      const state: InteractionState = {
        kind: 'rectangle-selecting',
        rect: { startX: 0, startY: 0, currentX: 10, currentY: 10 },
      };
      const action: InteractionAction = {
        type: 'SHIFT_MOUSE_DOWN',
        startX: 50,
        startY: 50,
        offsetX: 0,
        offsetY: 0,
      };
      const next = interactionReducer(state, action);
      expect(next).toBe(state);
    });
  });

  describe('RECT_SELECT_START', () => {
    it('idle → rectangle-selecting: 矩形選択開始', () => {
      const action: InteractionAction = {
        type: 'RECT_SELECT_START',
        svgPoint: { x: 10, y: 20 },
      };
      const next = interactionReducer(idle, action);
      expect(next).toEqual({
        kind: 'rectangle-selecting',
        rect: { startX: 10, startY: 20, currentX: 10, currentY: 20 },
      });
    });

    it('cell-selected 中の RECT_SELECT_START は無視される', () => {
      const state: InteractionState = {
        kind: 'cell-selected',
        cell: { x: 0, y: 0 },
      };
      const action: InteractionAction = {
        type: 'RECT_SELECT_START',
        svgPoint: { x: 10, y: 20 },
      };
      const next = interactionReducer(state, action);
      expect(next).toBe(state);
    });
  });

  describe('MOUSE_UP', () => {
    it('dragging → idle: ドラッグ終了', () => {
      const state: InteractionState = {
        kind: 'dragging',
        startX: 0,
        startY: 0,
        offsetX: 0,
        offsetY: 0,
      };
      const next = interactionReducer(state, { type: 'MOUSE_UP' });
      expect(next).toEqual({ kind: 'idle' });
    });

    it('rectangle-selecting → idle: 矩形選択確定', () => {
      const state: InteractionState = {
        kind: 'rectangle-selecting',
        rect: { startX: 0, startY: 0, currentX: 50, currentY: 50 },
      };
      const next = interactionReducer(state, { type: 'MOUSE_UP' });
      expect(next).toEqual({ kind: 'idle' });
    });

    it('idle での MOUSE_UP は状態を変えない', () => {
      const next = interactionReducer(idle, { type: 'MOUSE_UP' });
      expect(next).toBe(idle);
    });

    it('cell-selected での MOUSE_UP は状態を変えない', () => {
      const state: InteractionState = {
        kind: 'cell-selected',
        cell: { x: 0, y: 0 },
      };
      const next = interactionReducer(state, { type: 'MOUSE_UP' });
      expect(next).toBe(state);
    });
  });

  describe('CLEAR', () => {
    it('任意の状態から idle に戻る', () => {
      const states: InteractionState[] = [
        { kind: 'idle' },
        { kind: 'cell-selected', cell: { x: 0, y: 0 } },
        { kind: 'dragging', startX: 0, startY: 0, offsetX: 0, offsetY: 0 },
        {
          kind: 'rectangle-selecting',
          rect: { startX: 0, startY: 0, currentX: 10, currentY: 10 },
        },
      ];
      for (const state of states) {
        expect(interactionReducer(state, { type: 'CLEAR' })).toEqual({
          kind: 'idle',
        });
      }
    });
  });
});
