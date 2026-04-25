import { atom } from 'jotai';
import type {
  WasmCircuitInput,
  WasmSubCircuitInput,
} from '../libs/lgcell2-core/lgcell2_core';
import type { CircuitRef, Pos } from '../types/circuit';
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

/**
 * ポート座標を生成する。x 座標を固定し、y = 0 から連続する座標列を返す。
 * ポート列制約（同一 x、連続 y）を満たす。
 */
export function generatePortCoords(
  x: number,
  count: number
): [number, number][] {
  return Array.from({ length: count }, (_, i): [number, number] => [x, i]);
}

/** サブ回路を追加する */
export function addSubCircuit(
  project: WasmCircuitInput,
  name: string,
  inputCount: number,
  outputCount: number
): WasmCircuitInput {
  const newSubs = new Map(project.sub_circuits ?? new Map());
  newSubs.set(name, {
    wires: [],
    sub_input: generatePortCoords(0, inputCount),
    sub_output: generatePortCoords(inputCount + 1, outputCount),
  });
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

/**
 * サブ回路の入力ポート列を再配置する。
 * 指定された topLeft を先頭として、現在のポート数分の連続座標を生成する。
 */
export function relocateSubInput(
  project: WasmCircuitInput,
  subCircuitId: string,
  topLeft: Pos
): WasmCircuitInput {
  const subs = new Map(project.sub_circuits ?? new Map());
  const sub = subs.get(subCircuitId);
  if (!sub) return project;

  const count = sub.sub_input.length;
  const newInput: [number, number][] = Array.from(
    { length: count },
    (_, i): [number, number] => [topLeft.x, topLeft.y + i]
  );

  subs.set(subCircuitId, { ...sub, sub_input: newInput });
  return { ...project, sub_circuits: subs };
}

/**
 * サブ回路の出力ポート列を再配置する。
 */
export function relocateSubOutput(
  project: WasmCircuitInput,
  subCircuitId: string,
  topLeft: Pos
): WasmCircuitInput {
  const subs = new Map(project.sub_circuits ?? new Map());
  const sub = subs.get(subCircuitId);
  if (!sub) return project;

  const count = sub.sub_output.length;
  const newOutput: [number, number][] = Array.from(
    { length: count },
    (_, i): [number, number] => [topLeft.x, topLeft.y + i]
  );

  subs.set(subCircuitId, { ...sub, sub_output: newOutput });
  return { ...project, sub_circuits: subs };
}

/** ポート再配置のバリデーション。null なら有効、string ならエラーメッセージ。 */
export function validatePortRelocation(
  sub: WasmSubCircuitInput,
  portType: 'input' | 'output',
  topLeft: Pos
): string | null {
  if (portType === 'output') {
    if (sub.sub_input.length > 0 && topLeft.x <= sub.sub_input[0][0]) {
      return '出力ポートは入力ポートより右に配置してください';
    }
  }
  if (portType === 'input') {
    if (sub.sub_output.length > 0 && topLeft.x >= sub.sub_output[0][0]) {
      return '入力ポートは出力ポートより左に配置してください';
    }
  }
  return null;
}

/**
 * サブ回路の依存関係グラフにおいて、from → to の経路が存在するか。
 * 存在する場合、to の中に from を配置すると循環参照になる。
 */
export function hasCircularDependency(
  project: WasmCircuitInput,
  from: string,
  to: string
): boolean {
  const subs = project.sub_circuits;
  if (!subs) return false;

  const visited = new Set<string>();
  const queue = [to];
  while (queue.length > 0) {
    const current = queue.pop()!;
    if (current === from) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const sub = subs.get(current);
    if (!sub || !sub.modules) continue;
    for (const m of sub.modules) {
      if (m.sub_circuit) {
        queue.push(m.sub_circuit);
      }
    }
  }
  return false;
}
