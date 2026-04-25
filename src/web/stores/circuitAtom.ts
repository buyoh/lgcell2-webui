import { atom } from 'jotai';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import { parseCircuit } from '../services/circuitParser';
import type { Circuit, CircuitRef, GridBounds, Pos } from '../types/circuit';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { activePanelAtom } from './panelAtom';
import { projectAtom } from './projectAtom';
import { posKey } from '../utils/gridGeometry';

/** アクティブパネルの回路参照（タブが無い場合は null） */
export const activeCircuitRefAtom = atom<CircuitRef | null>((get) => {
  const panelAtom = get(activePanelAtom);
  if (!panelAtom) return null;
  return get(panelAtom).circuitRef;
});

/**
 * 回路入力データ（アクティブパネルの回路参照に基づき projectAtom から派生）。
 *
 * 読み取り: activeCircuitRef に対応するワイヤ群を返す。タブが0個なら空の回路。
 * 書き込み: projectAtom の該当部分を更新する。タブが0個なら無視。
 */
export const circuitInputAtom = atom(
  (get): WasmCircuitInput => {
    const project = get(projectAtom);
    const ref = get(activeCircuitRefAtom);
    if (!ref) return { wires: [] };
    return resolveCircuitInput(project, ref);
  },
  (
    get,
    set,
    update: WasmCircuitInput | ((prev: WasmCircuitInput) => WasmCircuitInput)
  ) => {
    const ref = get(activeCircuitRefAtom);
    if (!ref) return;
    const project = get(projectAtom);
    const newInput =
      typeof update === 'function' ? update(get(circuitInputAtom)) : update;

    if (ref.main) {
      set(projectAtom, {
        ...project,
        wires: newInput.wires,
        modules: newInput.modules,
        generators: newInput.generators,
      });
    } else {
      const newSubs = new Map(project.sub_circuits ?? new Map());
      const existing = newSubs.get(ref.id);
      if (existing) {
        newSubs.set(ref.id, {
          ...existing,
          wires: newInput.wires,
          modules: newInput.modules,
        });
      }
      set(projectAtom, { ...project, sub_circuits: newSubs });
    }
  }
);

/** bounds を再計算する */
function computeBounds(cells: Pos[]): GridBounds {
  if (cells.length === 0) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const cell of cells) {
    if (cell.x < minX) minX = cell.x;
    if (cell.x > maxX) maxX = cell.x;
    if (cell.y < minY) minY = cell.y;
    if (cell.y > maxY) maxY = cell.y;
  }
  return { minX, maxX, minY, maxY };
}

/** パース済み回路データ（描画用） */
export const circuitAtom = atom<Circuit>((get) => {
  const circuitInput = get(circuitInputAtom);
  const parsed = parseCircuit(circuitInput);

  // サブ回路編集時は subPorts を付与し、ポートセルを cells/bounds にマージ
  const ref = get(activeCircuitRefAtom);
  if (ref && !ref.main) {
    const project = get(projectAtom);
    const sub = project.sub_circuits?.get(ref.id);
    if (sub) {
      const subPorts = {
        inputPorts: sub.sub_input.map(([x, y]) => ({ x, y })),
        outputPorts: sub.sub_output.map(([x, y]) => ({ x, y })),
      };
      const portCells = [...subPorts.inputPorts, ...subPorts.outputPorts];
      const cellSet = new Set(parsed.cells.map((c) => posKey(c.x, c.y)));
      for (const pc of portCells) {
        cellSet.add(posKey(pc.x, pc.y));
      }
      const allCells = Array.from(cellSet).map((k) => {
        const [x, y] = k.split(',').map(Number);
        return { x, y };
      });
      return {
        ...parsed,
        cells: allCells,
        bounds: computeBounds(allCells),
        subPorts,
      };
    }
  }
  return parsed;
});
