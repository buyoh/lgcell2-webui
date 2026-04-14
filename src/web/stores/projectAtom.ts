import { atom } from 'jotai';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { CircuitRef } from '../types/circuit';
import { MAIN_CIRCUIT_REF } from '../types/circuit';
import defaultCircuitJson from '../resources/default-circuit.json';

const defaultProject = defaultCircuitJson as WasmCircuitInput;

/** プロジェクト全体のデータ（Main 回路 + サブ回路定義） */
export const projectAtom = atom<WasmCircuitInput>(defaultProject);

/** プロジェクト内の回路参照一覧（Main + サブ回路） */
export const circuitRefsAtom = atom<CircuitRef[]>((get) => {
  const project = get(projectAtom);
  const subRefs: CircuitRef[] = project.sub_circuits
    ? Array.from(project.sub_circuits.keys()).map((id) => ({
        main: false as const,
        id,
      }))
    : [];
  return [MAIN_CIRCUIT_REF, ...subRefs];
});

/** サブ回路を追加する */
export function addSubCircuit(
  project: WasmCircuitInput,
  name: string
): WasmCircuitInput {
  const newSubs = new Map(project.sub_circuits ?? new Map());
  newSubs.set(name, { wires: [], sub_input: [], sub_output: [] });
  return { ...project, sub_circuits: newSubs };
}

/** サブ回路を削除する */
export function removeSubCircuit(
  project: WasmCircuitInput,
  name: string
): WasmCircuitInput {
  const newSubs = new Map(project.sub_circuits ?? new Map());
  newSubs.delete(name);
  return { ...project, sub_circuits: newSubs };
}

/** サブ回路識別子のバリデーション。null = 有効、string = エラーメッセージ */
export function validateSubCircuitName(
  project: WasmCircuitInput,
  name: string
): string | null {
  if (name.trim() === '') return '識別子を入力してください';
  if (project.sub_circuits?.has(name)) return '同名のサブ回路が既に存在します';
  return null;
}
