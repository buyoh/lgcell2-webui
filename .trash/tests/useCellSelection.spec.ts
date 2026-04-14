import { act, renderHook } from '@testing-library/react';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';
import type { EditorMode } from '../../web/types/circuit';
import { useCellSelection } from '../../web/hooks/useCellSelection';

const baseCircuit: WasmCircuitInput = {
  wires: [
    { src: [0, 0], dst: [1, 0], kind: 'positive' },
    { src: [1, 0], dst: [2, 0], kind: 'negative' },
  ],
};

function setup(mode: EditorMode, circuit = baseCircuit) {
  const setCircuitInput = jest.fn((input: WasmCircuitInput) => input);
  const { result } = renderHook(() =>
    useCellSelection(mode, circuit, setCircuitInput)
  );
  return { result, setCircuitInput };
}

function setupWithOptions(mode: EditorMode, options: { onPlaceModule?: (pos: { x: number; y: number }) => void }, circuit = baseCircuit) {
  const setCircuitInput = jest.fn((input: WasmCircuitInput) => input);
  const { result } = renderHook(() =>
    useCellSelection(mode, circuit, setCircuitInput, options)
  );
  return { result, setCircuitInput };
}

describe('useCellSelection', () => {
  describe('view モード', () => {
    it('セルクリックしても何も起きない', () => {
      const { result, setCircuitInput } = setup('view');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).not.toHaveBeenCalled();
    });
  });

  describe('positive モード', () => {
    it('1つ目のセルが選択される', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([{ x: 0, y: 0 }]);
    });

    it('Wire未接続のセル（cellExists=true）も選択できる', () => {
      const { result } = setup('positive');

      // Wire未接続の座標（baseCircuit には含まれていない位置）
      act(() => {
        result.current.handleCellClick({ x: 5, y: 5 }, true);
      });

      expect(result.current.selectedCells).toEqual([{ x: 5, y: 5 }]);
    });

    it('Wire未接続の2セルを選択してWireが追加される', () => {
      const { result, setCircuitInput } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 5, y: 5 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 6, y: 5 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).toHaveBeenCalledTimes(1);
      const called = setCircuitInput.mock.calls[0][0] as WasmCircuitInput;
      expect(called.wires).toContainEqual({
        src: [5, 5],
        dst: [6, 5],
        kind: 'positive',
      });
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

    it('2つ目のセル選択でWireが追加されて選択がクリアされる', () => {
      const { result, setCircuitInput } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 2, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).toHaveBeenCalledTimes(1);
      const called = setCircuitInput.mock.calls[0][0] as WasmCircuitInput;
      expect(called.wires).toContainEqual({
        src: [0, 0],
        dst: [2, 0],
        kind: 'positive',
      });
    });

    it('既存Wireと同じsrc/dst/kindの場合はWireが増えない', () => {
      const { result, setCircuitInput } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 1, y: 0 }, true);
      });

      // setCircuitInput は呼ばれない（重複のため）
      expect(setCircuitInput).not.toHaveBeenCalled();
      expect(result.current.selectedCells).toEqual([]);
    });
  });

  describe('negative モード', () => {
    it('2つ目のセル選択でnegative Wireが追加される', () => {
      const { result, setCircuitInput } = setup('negative');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 3, y: 0 }, true);
      });

      const called = setCircuitInput.mock.calls[0][0] as WasmCircuitInput;
      expect(called.wires).toContainEqual({
        src: [0, 0],
        dst: [3, 0],
        kind: 'negative',
      });
    });
  });

  describe('delete モード', () => {
    it('2つ目のセル選択でsrc→dstのWireが削除される（kindを問わない）', () => {
      const { result, setCircuitInput } = setup('delete');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 1, y: 0 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
      expect(setCircuitInput).toHaveBeenCalledTimes(1);
      const called = setCircuitInput.mock.calls[0][0] as WasmCircuitInput;
      expect(called.wires).not.toContainEqual(
        expect.objectContaining({ src: [0, 0], dst: [1, 0] })
      );
    });

    it('存在しないWireを削除しようとしても何も変わらない（setCircuitInputが呼ばれない）', () => {
      const { result, setCircuitInput } = setup('delete');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.handleCellClick({ x: 2, y: 2 }, true);
      });

      // Wire が存在しないため setCircuitInput は呼ばれない
      expect(setCircuitInput).not.toHaveBeenCalled();
      expect(result.current.selectedCells).toEqual([]);
    });
  });

  describe('clearSelection', () => {
    it('clearSelection で選択がクリアされる', () => {
      const { result } = setup('positive');

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, true);
      });

      act(() => {
        result.current.clearSelection();
      });

      expect(result.current.selectedCells).toEqual([]);
    });
  });

  describe('place-sub モード', () => {
    it('onPlaceModule コールバックが呼ばれる', () => {
      const onPlaceModule = jest.fn();
      const { result } = setupWithOptions('place-sub', { onPlaceModule });

      act(() => {
        result.current.handleCellClick({ x: 3, y: 4 }, true);
      });

      expect(onPlaceModule).toHaveBeenCalledTimes(1);
      expect(onPlaceModule).toHaveBeenCalledWith({ x: 3, y: 4 });
    });

    it('onPlaceModule が未設定でもエラーにならない', () => {
      const { result } = setupWithOptions('place-sub', {});

      act(() => {
        result.current.handleCellClick({ x: 3, y: 4 }, true);
      });

      expect(result.current.selectedCells).toEqual([]);
    });

    it('cellExists が false でも onPlaceModule が呼ばれる', () => {
      const onPlaceModule = jest.fn();
      const { result } = setupWithOptions('place-sub', { onPlaceModule });

      act(() => {
        result.current.handleCellClick({ x: 0, y: 0 }, false);
      });

      expect(onPlaceModule).toHaveBeenCalledTimes(1);
    });
  });
});
