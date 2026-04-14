import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { CircuitRef } from '../types/circuit';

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
