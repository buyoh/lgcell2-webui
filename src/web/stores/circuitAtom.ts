import { atom } from 'jotai';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import { parseCircuit } from '../services/circuitParser';
import type { Circuit } from '../types/circuit';
import { activePanelAtom } from './panelAtom';

/** 回路入力データ（アクティブパネルへの委譲） */
export const circuitInputAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).circuitInput;
  },
  (get, set, update: WasmCircuitInput) => {
    const panelAtom = get(activePanelAtom);
    set(panelAtom, (prev) => ({ ...prev, circuitInput: update }));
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
    return get(panelAtom).cellSize;
  },
  (get, set, update: number) => {
    const panelAtom = get(activePanelAtom);
    set(panelAtom, (prev) => ({ ...prev, cellSize: update }));
  }
);
