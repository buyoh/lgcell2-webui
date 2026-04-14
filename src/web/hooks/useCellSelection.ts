import { useCallback, useState } from 'react';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { EditorMode, Pos } from '../types/circuit';
import { addWire, removeWire } from '../services/circuitOperations';

export interface UseCellSelectionResult {
  selectedCells: Pos[];
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  clearSelection: () => void;
}

/** useCellSelection — セル選択状態と Wire 操作ロジックを管理するカスタムフック。 */
export function useCellSelection(
  mode: EditorMode,
  circuitInput: WasmCircuitInput,
  setCircuitInput: (input: WasmCircuitInput) => void,
  options?: {
    onPlaceModule?: (pos: Pos) => void;
  }
): UseCellSelectionResult {
  const [selectedCells, setSelectedCells] = useState<Pos[]>([]);

  const clearSelection = useCallback(() => {
    setSelectedCells([]);
  }, []);

  const handleCellClick = useCallback(
    (pos: Pos, cellExists: boolean) => {
      if (mode === 'view') return;

      if (mode === 'place-sub') {
        options?.onPlaceModule?.(pos);
        return;
      }

      if (!cellExists) {
        setSelectedCells([]);
        return;
      }

      // 既に選択されているセルをクリック → 選択解除
      const alreadySelected = selectedCells.some(
        (p) => p.x === pos.x && p.y === pos.y
      );
      if (alreadySelected) {
        setSelectedCells(selectedCells.filter((p) => !(p.x === pos.x && p.y === pos.y)));
        return;
      }

      if (selectedCells.length === 0) {
        setSelectedCells([pos]);
        return;
      }

      // 2つ目のセルが選択された → Wire 操作を実行してクリア
      // バグ修正: 副作用（setCircuitInput）を setState updater の外で実行する。
      // updater 内で副作用を呼ぶと React StrictMode で2回呼ばれる可能性がある。
      const src = selectedCells[0];
      const dst = pos;

      if (mode === 'positive' || mode === 'negative') {
        const updated = addWire(circuitInput, src, dst, mode);
        if (updated !== null) {
          setCircuitInput(updated);
        }
      } else if (mode === 'delete') {
        const updated = removeWire(circuitInput, src, dst);
        if (updated !== null) {
          setCircuitInput(updated);
        }
      }

      setSelectedCells([]);
    },
    [mode, circuitInput, setCircuitInput, selectedCells, options]
  );

  return { selectedCells, handleCellClick, clearSelection };
}
