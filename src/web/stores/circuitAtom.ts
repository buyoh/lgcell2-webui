import { atom } from 'jotai';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import { parseCircuit } from '../services/circuitParser';
import type { Circuit } from '../types/circuit';
import defaultCircuitJson from '../resources/default-circuit.json';

/** 回路入力データ（ソース） */
export const circuitInputAtom = atom<WasmCircuitInput>(
  defaultCircuitJson as WasmCircuitInput
);

/** パース済み回路データ（描画用） */
export const circuitAtom = atom<Circuit>((get) =>
  parseCircuit(get(circuitInputAtom))
);

/** セルサイズ（px）を管理するAtom。デフォルト60px */
export const cellSizeAtom = atom<number>(60);
