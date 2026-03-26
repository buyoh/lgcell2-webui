import { useCallback, useState } from 'react';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { EditorMode, Pos } from '../types/circuit';

export interface UseCellSelectionResult {
  selectedCells: Pos[];
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  clearSelection: () => void;
}

function addWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos,
  kind: 'positive' | 'negative'
): WasmCircuitInput | null {
  const exists = circuitInput.wires.some(
    (w) =>
      w.src[0] === src.x &&
      w.src[1] === src.y &&
      w.dst[0] === dst.x &&
      w.dst[1] === dst.y &&
      w.kind === kind
  );
  if (exists) return null;

  return {
    ...circuitInput,
    wires: [
      ...circuitInput.wires,
      { src: [src.x, src.y], dst: [dst.x, dst.y], kind },
    ],
  };
}

function removeWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos
): WasmCircuitInput | null {
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        w.src[0] === src.x &&
        w.src[1] === src.y &&
        w.dst[0] === dst.x &&
        w.dst[1] === dst.y
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;

  return { ...circuitInput, wires: filtered };
}

/** useCellSelection — セル選択状態と Wire 操作ロジックを管理するカスタムフック。 */
export function useCellSelection(
  mode: EditorMode,
  circuitInput: WasmCircuitInput,
  setCircuitInput: (input: WasmCircuitInput) => void
): UseCellSelectionResult {
  const [selectedCells, setSelectedCells] = useState<Pos[]>([]);

  const clearSelection = useCallback(() => {
    setSelectedCells([]);
  }, []);

  const handleCellClick = useCallback(
    (pos: Pos, cellExists: boolean) => {
      if (mode === 'view') return;

      if (!cellExists) {
        setSelectedCells([]);
        return;
      }

      setSelectedCells((prev) => {
        // 既に選択されているセルをクリック → 選択解除
        const alreadySelected = prev.some(
          (p) => p.x === pos.x && p.y === pos.y
        );
        if (alreadySelected) {
          return prev.filter((p) => !(p.x === pos.x && p.y === pos.y));
        }

        if (prev.length === 0) {
          return [pos];
        }

        // 2つ目のセルが選択された → Wire 操作を実行してクリア
        const src = prev[0];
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

        return [];
      });
    },
    [mode, circuitInput, setCircuitInput]
  );

  return { selectedCells, handleCellClick, clearSelection };
}
