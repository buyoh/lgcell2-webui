import { useMemo } from 'react';
import { atom, type PrimitiveAtom } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import type { Pos, PanelState } from '../types/circuit';
import type { PaneAtoms } from './PaneAtomsContext';
import { projectAtom } from '../stores/projectAtom';
import { isReadOnlyPanel } from '../stores/panelAtom';
import { parseCircuit } from '../services/circuitParser';
import {
  applyCircuitInput,
  resolveCircuitInput,
  resolveSubPorts,
} from '../utils/circuitResolver';
import { clampCellSize } from '../utils/gridGeometry';

/**
 * パネル状態Atomから、ペイン内で使う派生Atom群を生成する。
 * 回路入力は panel.circuitRef を起点に projectAtom から読み書きするため、
 * アクティブかどうかに関わらずペイン自身の回路を扱う
 */
export function usePaneScopedAtoms(
  panelAtom: PrimitiveAtom<PanelState>
): PaneAtoms {
  const viewportOffsetAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).viewportOffset,
        (_get, set, update: Pos | ((prev: Pos) => Pos)) => {
          set(panelAtom, (prev) => ({
            ...prev,
            viewportOffset:
              typeof update === 'function'
                ? update(prev.viewportOffset)
                : update,
          }));
        }
      ),
    [panelAtom]
  );

  const cellSizeAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).cellSize,
        (_get, set, update: number) => {
          // バグ修正: NaN や範囲外の値がそのまま cellSize に入りえた。有限値だけを受け付け、範囲内に収める
          const size = clampCellSize(update);
          if (size === null) return;
          set(panelAtom, (prev) => ({ ...prev, cellSize: size }));
        }
      ),
    [panelAtom]
  );

  const circuitInputAtom = useMemo(
    () =>
      atom(
        (get) =>
          resolveCircuitInput(get(projectAtom), get(panelAtom).circuitRef),
        (get, set, update: CircuitJson) => {
          // 最後の砦: インスタンスタブの circuitRef は定義を指すので、そのままでは定義に書けてしまう
          const panel = get(panelAtom);
          if (isReadOnlyPanel(panel)) return;
          set(
            projectAtom,
            applyCircuitInput(get(projectAtom), panel.circuitRef, update)
          );
        }
      ),
    [panelAtom]
  );

  const circuitAtom = useMemo(
    () =>
      atom((get) =>
        parseCircuit(
          get(circuitInputAtom),
          resolveSubPorts(get(projectAtom), get(panelAtom).circuitRef)
        )
      ),
    [panelAtom, circuitInputAtom]
  );

  return useMemo(
    () => ({
      viewportOffsetAtom,
      cellSizeAtom,
      circuitInputAtom,
      circuitAtom,
    }),
    [viewportOffsetAtom, cellSizeAtom, circuitInputAtom, circuitAtom]
  );
}
