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
 * ビューポート同期・回路入力の読み書きをコンポーネントから分離するためのフック。
 * 回路入力は panel.circuitRef を起点に projectAtom から読み書きするため、
 * アクティブかどうかに関わらずペイン自身の回路を扱う。
 */
export function usePaneScopedAtoms(
  panelAtom: PrimitiveAtom<PanelState>
): PaneAtoms {
  const viewportOffsetAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).viewportOffset,
        (get, set, update: Pos | ((prev: Pos) => Pos)) => {
          if (typeof update === 'function') {
            set(panelAtom, (prev) => ({
              ...prev,
              viewportOffset: update(prev.viewportOffset),
            }));
          } else {
            set(panelAtom, (prev) => ({ ...prev, viewportOffset: update }));
          }
        }
      ),
    [panelAtom]
  );

  const cellSizeAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).cellSize,
        (_get, set, update: number) => {
          // バグ修正: ガードがなく、NaN や範囲外の値がそのまま cellSize に入りえた。
          // stores/viewportAtom.ts の cellSizeAtom と同じく、有限値だけを受け付けて範囲内に収める。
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
          // 最後の砦: インスタンスタブの circuitRef は定義を指すので、そのままでは定義に書けてしまう。
          // 読み取り専用のパネルへの書き込みは何もしない
          if (isReadOnlyPanel(get(panelAtom))) return;
          const ref = get(panelAtom).circuitRef;
          set(projectAtom, applyCircuitInput(get(projectAtom), ref, update));
        }
      ),
    [panelAtom]
  );

  const circuitAtom = useMemo(
    () =>
      atom((get) => {
        const project = get(projectAtom);
        const ref = get(panelAtom).circuitRef;
        return parseCircuit(
          get(circuitInputAtom),
          resolveSubPorts(project, ref)
        );
      }),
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
