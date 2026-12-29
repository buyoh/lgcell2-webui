import { useMemo } from 'react';
import { atom, type PrimitiveAtom } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import type { Pos, PanelState } from '../types/circuit';
import type { PaneAtoms } from './PaneAtomsContext';
import { projectAtom } from '../stores/projectAtom';
import { circuitPanelAtom, isReadOnlyPanel } from '../stores/panelAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import { parseCircuit } from '../services/circuitParser';
import { instanceTesterMarkers } from '../services/ui-part-operations';
import {
  applyCircuitInput,
  resolveCircuitInput,
  resolveSubPorts,
} from '../utils/circuitResolver';
import { DEFAULT_CELL_SIZE, clampCellSize } from '../utils/gridGeometry';

/**
 * パネル状態Atomから、ペイン内で使う派生Atom群を生成する。
 * 回路入力は panel.circuitRef を起点に projectAtom から読み書きするため、
 * アクティブかどうかに関わらずペイン自身の回路を扱う。
 * 回路のパネルだけを対象にする（circuitPanelAtom で絞る）。コンソールのパネルなら、読み取りは既定値・書き込みは無視
 */
export function usePaneScopedAtoms(
  panelAtom: PrimitiveAtom<PanelState>
): PaneAtoms {
  const circuitPanel = useMemo(() => circuitPanelAtom(panelAtom), [panelAtom]);

  const viewportOffsetAtom = useMemo(
    () =>
      atom(
        (get) => get(circuitPanel)?.viewportOffset ?? { x: 0, y: 0 },
        (_get, set, update: Pos | ((prev: Pos) => Pos)) => {
          set(circuitPanel, (prev) => ({
            ...prev,
            viewportOffset:
              typeof update === 'function'
                ? update(prev.viewportOffset)
                : update,
          }));
        }
      ),
    [circuitPanel]
  );

  const cellSizeAtom = useMemo(
    () =>
      atom(
        (get) => get(circuitPanel)?.cellSize ?? DEFAULT_CELL_SIZE,
        (_get, set, update: number) => {
          // バグ修正: NaN や範囲外の値がそのまま cellSize に入りえた。有限値だけを受け付け、範囲内に収める
          const size = clampCellSize(update);
          if (size === null) return;
          set(circuitPanel, (prev) => ({ ...prev, cellSize: size }));
        }
      ),
    [circuitPanel]
  );

  const circuitInputAtom = useMemo(
    () =>
      atom(
        (get): CircuitJson => {
          const panel = get(circuitPanel);
          return panel
            ? resolveCircuitInput(get(projectAtom), panel.circuitRef)
            : { wires: [] };
        },
        (get, set, update: CircuitJson) => {
          // 最後の砦: インスタンスタブの circuitRef は定義を指すので、そのままでは定義に書けてしまう。
          // シミュレーション中の拒否は editProjectAtom が行う。ペインはシミュレーション中は View として扱われ
          // 編集の書き込みに届かないので、拒否の理由は捨てる
          const panel = get(circuitPanel);
          if (!panel || isReadOnlyPanel(panel)) return;
          set(editProjectAtom, (p) =>
            applyCircuitInput(p, panel.circuitRef, update)
          );
        }
      ),
    [circuitPanel]
  );

  const circuitAtom = useMemo(
    () =>
      atom((get) => {
        const panel = get(circuitPanel);
        const circuit = parseCircuit(
          get(circuitInputAtom),
          panel
            ? resolveSubPorts(get(projectAtom), panel.circuitRef)
            : undefined
        );
        // インスタンスタブの本体は定義の本体で、ルートの components を含まない。
        // instance がこのパスと一致するルートの tester を目印に足す（target はインスタンスのローカル座標）
        const path = panel?.instancePath;
        return path
          ? {
              ...circuit,
              markers: [
                ...circuit.markers,
                ...instanceTesterMarkers(get(projectAtom), path),
              ],
            }
          : circuit;
      }),
    [circuitPanel, circuitInputAtom]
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
