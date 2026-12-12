import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { CircuitRef, SubPorts } from '../types/circuit';

/** CircuitRef に対応する回路入力データを project から解決する */
export function resolveCircuitInput(
  project: WasmCircuitInput,
  ref: CircuitRef
): WasmCircuitInput {
  if (ref.main) {
    return {
      wires: project.wires,
      modules: project.modules,
      generators: project.generators,
    };
  }
  const sub = project.sub_circuits?.get(ref.id);
  return sub ? { wires: sub.wires, modules: sub.modules } : { wires: [] };
}

/**
 * CircuitRef に対応する回路入力データを project に書き戻した新しい project を返す。
 * 存在しないサブ回路を指す場合は project をそのまま返す。
 */
export function applyCircuitInput(
  project: WasmCircuitInput,
  ref: CircuitRef,
  input: WasmCircuitInput
): WasmCircuitInput {
  if (ref.main) {
    return {
      ...project,
      wires: input.wires,
      modules: input.modules,
      generators: input.generators,
    };
  }
  const existing = project.sub_circuits?.get(ref.id);
  if (!existing) return project;
  const newSubs = new Map(project.sub_circuits);
  newSubs.set(ref.id, {
    ...existing,
    wires: input.wires,
    modules: input.modules,
  });
  return { ...project, sub_circuits: newSubs };
}

/** サブ回路参照ならポート端子座標を返す。Main 回路・存在しないサブ回路なら undefined */
export function resolveSubPorts(
  project: WasmCircuitInput,
  ref: CircuitRef
): SubPorts | undefined {
  if (ref.main) return undefined;
  const sub = project.sub_circuits?.get(ref.id);
  if (!sub) return undefined;
  return {
    inputPorts: sub.sub_input.map(([x, y]) => ({ x, y })),
    outputPorts: sub.sub_output.map(([x, y]) => ({ x, y })),
  };
}
