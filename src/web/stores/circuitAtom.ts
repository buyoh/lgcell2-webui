import { atom } from 'jotai';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import { parseCircuit } from '../services/circuitParser';
import type { Circuit, CircuitRef } from '../types/circuit';
import { activePanelAtom } from './panelAtom';
import { projectAtom } from './projectAtom';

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
    if (ref.main) {
      return { wires: project.wires, modules: project.modules, generators: project.generators };
    }
    const sub = project.sub_circuits?.get(ref.id);
    if (!sub) return { wires: [] };
    return { wires: sub.wires };
  },
  (get, set, update: WasmCircuitInput | ((prev: WasmCircuitInput) => WasmCircuitInput)) => {
    const ref = get(activeCircuitRefAtom);
    if (!ref) return;
    const project = get(projectAtom);
    const newInput = typeof update === 'function'
      ? update(get(circuitInputAtom))
      : update;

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
        newSubs.set(ref.id, { ...existing, wires: newInput.wires });
      }
      set(projectAtom, { ...project, sub_circuits: newSubs });
    }
  }
);

/** パース済み回路データ（描画用） */
export const circuitAtom = atom<Circuit>((get) =>
  parseCircuit(get(circuitInputAtom))
);

/** セルサイズ（px）（アクティブパネルへの委譲）。デフォルト60px */
export const cellSizeAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return 60;
    return get(panelAtom).cellSize;
  },
  (get, set, update: number) => {
    const panelAtom = get(activePanelAtom);
    if (!panelAtom) return;
    set(panelAtom, (prev) => ({ ...prev, cellSize: update }));
  }
);
