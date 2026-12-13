import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import type { EditorMode, Circuit } from '../../../web/types/circuit';
import { useGridInteraction } from '../../../web/hooks/useGridInteraction';
import type { UseGridInteractionParams } from '../../../web/hooks/useGridInteraction';

const baseCircuit: CircuitJson = {
  wires: [
    { src: [0, 0], dst: [1, 0], kind: 'positive' },
    { src: [1, 0], dst: [2, 0], kind: 'negative' },
  ],
};

const parsedCircuit: Circuit = {
  bounds: { minX: 0, minY: 0, maxX: 2, maxY: 0 },
  cells: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ],
  wires: [
    { src: { x: 0, y: 0 }, dst: { x: 1, y: 0 }, kind: 'positive' },
    { src: { x: 1, y: 0 }, dst: { x: 2, y: 0 }, kind: 'negative' },
  ],
  modules: [],
  parts: [],
};

function createWrapper(
  store = createStore()
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

function setup(
  mode: EditorMode,
  overrides?: Partial<UseGridInteractionParams>,
  store = createStore()
) {
  const setCircuitInput = vi.fn();
  const setOffset = vi.fn();
  const svgRef = { current: null };

  const params: UseGridInteractionParams = {
    mode,
    circuitInput: baseCircuit,
    setCircuitInput,
    circuit: parsedCircuit,
    svgRef,
    cellSize: 60,
    offset: { x: 0, y: 0 },
    setOffset,
    ...overrides,
  };

  const { result, rerender } = renderHook(
    (props: UseGridInteractionParams) => useGridInteraction(props),
    { wrapper: createWrapper(store), initialProps: params }
  );

  return { result, rerender, setCircuitInput, setOffset, params, store };
}

describe('useGridInteraction', () => {
  describe('セル選択（edit モード）', () => {
    it('初期状態は idle で selectedCells が空', () => {
      const { result } = setup('positive');
      expect(result.current.interactionState).toEqual({ kind: 'idle' });
      expect(result.current.selectedCells).toEqual([]);
    });

    it('view モードではセルクリックが無視される', () => {
      const { result, setCircuitInput } = setup('view');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).not.toHaveBeenCalled();
    });

    it('1つ目のセルが選択される', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);
      expect(result.current.interactionState.kind).toBe('cell-selected');
    });

    it('存在しないセルをクリックすると選択がクリアされる', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 99, y: 99 }, false);
      });

      expect(result.current.selectedCells).toEqual([]);
    });

    it('同じセルを再度クリックすると選択が解除される', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
    });

    it('2つ目のセル選択で positive Wire が追加される', () => {
      const { result, setCircuitInput } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 5, y: 5 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 6, y: 5 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).toHaveBeenCalledTimes(1);
      const called = setCircuitInput.mock.calls[0][0] as CircuitJson;
      expect(called.wires).toContainEqual({
        src: [5, 5],
        dst: [6, 5],
        kind: 'positive',
      });
    });

    it('2つ目のセル選択で negative Wire が追加される', () => {
      const { result, setCircuitInput } = setup('negative');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 3, y: 0 }, true);
      });

      const called = setCircuitInput.mock.calls[0][0] as CircuitJson;
      expect(called.wires).toContainEqual({
        src: [0, 0],
        dst: [3, 0],
        kind: 'negative',
      });
    });

    it('既存 Wire と同じ src/dst/kind の場合は Wire が増えない', () => {
      const { result, setCircuitInput } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 1, y: 0 }, true);
      });

      expect(setCircuitInput).not.toHaveBeenCalled();
      expect(result.current.selectedCells).toEqual([]);
    });

    it('delete モードで Wire が削除される', () => {
      const { result, setCircuitInput } = setup('delete');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 1, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).toHaveBeenCalledTimes(1);
      const called = setCircuitInput.mock.calls[0][0] as CircuitJson;
      expect(called.wires).not.toContainEqual(
        expect.objectContaining({ src: [0, 0], dst: [1, 0] })
      );
    });

    it('存在しない Wire を削除しようとしても setCircuitInput は呼ばれない', () => {
      const { result, setCircuitInput } = setup('delete');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 2, y: 2 }, true);
      });

      expect(setCircuitInput).not.toHaveBeenCalled();
    });

    it('clearSelection で選択がクリアされる', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.clearSelection();
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(result.current.interactionState).toEqual({ kind: 'idle' });
    });

    it('place-sub モードで onPlaceModule が呼ばれる', () => {
      const onPlaceModule = vi.fn();
      const { result } = setup('place-sub', { onPlaceModule });

      act(() => {
        result.current.handleCellClick({ x: 3, y: 4 }, true);
      });

      expect(onPlaceModule).toHaveBeenCalledWith({ x: 3, y: 4 });
      expect(result.current.selectedCells).toEqual([]);
    });

    it('place-part モードでは、セルの有無を問わず onPlacePart が呼ばれる', () => {
      const onPlacePart = vi.fn();
      const { result } = setup('place-part', { onPlacePart });

      act(() => {
        result.current.handleCellClick({ x: 7, y: 8 }, false);
      });

      expect(onPlacePart).toHaveBeenCalledWith({ x: 7, y: 8 });
    });

    it('Positive モードでボタンのセルを dst にすると onEditError が呼ばれ、回路は変わらない', () => {
      const onEditError = vi.fn();
      const { result, setCircuitInput } = setup('positive', {
        onEditError,
        circuitInput: {
          ...baseCircuit,
          components: [{ type: 'toggle_btn', target: [5, 5] }],
        },
      });

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });
      act(() => {
        result.current.handleCellClick({ x: 5, y: 5 }, true);
      });

      expect(onEditError).toHaveBeenCalledWith(
        'ボタン・ジェネレータのセルにはワイヤを入力できません'
      );
      expect(setCircuitInput).not.toHaveBeenCalled();
    });
  });

  describe('ドラッグパン', () => {
    it('shift+左クリックで dragging 状態になる', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 100,
          clientY: 120,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      expect(result.current.isDragging).toBe(true);
      expect(result.current.interactionState.kind).toBe('dragging');
    });

    it('shift なしの左クリックではドラッグが開始されない', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: false,
          clientX: 100,
          clientY: 120,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      expect(result.current.isDragging).toBe(false);
    });

    it('右クリックではドラッグが開始されない', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 2,
          shiftKey: true,
          clientX: 100,
          clientY: 120,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      expect(result.current.isDragging).toBe(false);
    });

    it('ドラッグ中に mousemove で setOffset が呼ばれる', () => {
      const { result, setOffset } = setup('positive');

      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 100,
          clientY: 120,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 80, clientY: 90 })
        );
      });

      expect(setOffset).toHaveBeenCalledWith({ x: 20, y: 30 });
    });

    it('mouseup でドラッグが終了し idle に戻る', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 40,
          clientY: 50,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 10, clientY: 20 })
        );
      });

      act(() => {
        window.dispatchEvent(new MouseEvent('mouseup'));
      });

      expect(result.current.isDragging).toBe(false);
      expect(result.current.interactionState.kind).toBe('idle');
    });

    it('mouseup 後の mousemove で setOffset が呼ばれない', () => {
      const { result, setOffset } = setup('positive');

      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 40,
          clientY: 50,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 10, clientY: 20 })
        );
      });

      act(() => {
        window.dispatchEvent(new MouseEvent('mouseup'));
      });

      setOffset.mockClear();

      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 0, clientY: 0 })
        );
      });

      expect(setOffset).not.toHaveBeenCalled();
    });
  });

  describe('バグ修正: ドラッグ後のクリック抑制', () => {
    it('ドラッグ中にセルクリックが無視される', () => {
      const { result, setCircuitInput } = setup('positive');

      // 始点を選択
      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });
      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);

      // ドラッグ開始（始点選択は破棄される）
      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 100,
          clientY: 100,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });
      expect(result.current.interactionState.kind).toBe('dragging');
      expect(result.current.selectedCells).toEqual([]);

      // ドラッグ中にセルクリック → 無視される
      act(() => {
        result.current.handleCellClick({ x: 1, y: 0 }, true);
      });
      expect(setCircuitInput).not.toHaveBeenCalled();
    });

    it('始点選択中にドラッグ開始でセル選択が破棄される', () => {
      const { result } = setup('positive');

      // 始点を選択
      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });
      expect(result.current.interactionState.kind).toBe('cell-selected');

      // Shift+mousedown → dragging に遷移
      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 100,
          clientY: 100,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });
      expect(result.current.interactionState.kind).toBe('dragging');

      // mouseup → idle（始点セルの情報は消失）
      act(() => {
        window.dispatchEvent(new MouseEvent('mouseup'));
      });
      expect(result.current.interactionState.kind).toBe('idle');
      expect(result.current.selectedCells).toEqual([]);
    });

    it('ドラッグ直後のクリックが dragEndedRef により抑制される', () => {
      const { result, setCircuitInput } = setup('positive');

      // 始点を選択
      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      // ドラッグ開始
      act(() => {
        result.current.containerHandlers.onMouseDown({
          button: 0,
          shiftKey: true,
          clientX: 100,
          clientY: 100,
          preventDefault: vi.fn(),
        } as unknown as React.MouseEvent<HTMLElement>);
      });

      // mouseup（dragEndedRef = true）
      act(() => {
        window.dispatchEvent(new MouseEvent('mouseup'));
      });

      // mouseup 直後のクリック → 抑制される
      act(() => {
        result.current.handleCellClick({ x: 2, y: 0 }, true);
      });

      expect(setCircuitInput).not.toHaveBeenCalled();
      // 抑制後は通常の操作に戻る
      expect(result.current.interactionState.kind).toBe('idle');
    });

    it('ドラッグなしの通常操作は抑制されない', () => {
      const { result, setCircuitInput } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 5, y: 5 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 6, y: 5 }, true);
      });

      expect(setCircuitInput).toHaveBeenCalledTimes(1);
    });
  });
});
