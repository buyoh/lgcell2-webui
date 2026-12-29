import { useMemo } from 'react';
import { atom, type PrimitiveAtom } from 'jotai';
import { selectAtom } from 'jotai/utils';
import type { CircuitJson } from 'lgcell2-core';
import {
  circuitRefEquals,
  type CircuitRef,
  type Pos,
  type PanelState,
} from '../types/circuit';
import type { PaneAtoms } from './PaneAtomsContext';
import { projectAtom } from '../stores/projectAtom';
import {
  circuitPanelAtom,
  isReadOnlyPanel,
  samePath,
} from '../stores/panelAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import { parseCircuit } from '../services/circuitParser';
import { instanceTesterMarkers } from '../services/ui-part-operations';
import {
  applyCircuitInput,
  resolveCircuitInput,
  resolveSubPorts,
} from '../utils/circuitResolver';
import { DEFAULT_CELL_SIZE, clampCellSize } from '../utils/gridGeometry';

/** ペインが表示する回路を決める値。offset・cellSize の変更では変わらない */
interface PaneCircuitKey {
  circuitRef: CircuitRef;
  instancePath: string[] | null;
}

function sameCircuitKey(
  a: PaneCircuitKey | null,
  b: PaneCircuitKey | null
): boolean {
  if (a === null || b === null) return a === b;
  return (
    circuitRefEquals(a.circuitRef, b.circuitRef) &&
    (a.instancePath === null || b.instancePath === null
      ? a.instancePath === b.instancePath
      : samePath(a.instancePath, b.instancePath))
  );
}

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
  // 回路の読み取りは、パネルのうち回路を決める値（circuitRef・instancePath）だけに依存させる。
  // パネル全体を読むと、パン（offset の変更）のたびに parseCircuit が走り、回路の参照が毎回新しくなる
  // （グリッドの層の memo が効かない）。selectAtom は値が同じなら前の参照を返す
  const circuitKeyAtom = useMemo(
    () =>
      selectAtom(
        circuitPanel,
        (panel): PaneCircuitKey | null =>
          panel
            ? {
                circuitRef: panel.circuitRef,
                instancePath: panel.instancePath ?? null,
              }
            : null,
        sameCircuitKey
      ),
    [circuitPanel]
  );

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
          const key = get(circuitKeyAtom);
          return key
            ? resolveCircuitInput(get(projectAtom), key.circuitRef)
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
    [circuitPanel, circuitKeyAtom]
  );

  const circuitAtom = useMemo(
    () =>
      atom((get) => {
        const key = get(circuitKeyAtom);
        const circuit = parseCircuit(
          get(circuitInputAtom),
          key ? resolveSubPorts(get(projectAtom), key.circuitRef) : undefined
        );
        // インスタンスタブの本体は定義の本体で、ルートの components を含まない。
        // instance がこのパスと一致するルートの tester を目印に足す（target はインスタンスのローカル座標）
        const path = key?.instancePath;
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
    [circuitKeyAtom, circuitInputAtom]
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
