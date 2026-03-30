import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { Pos } from '../types/circuit';

/** Wire を追加する。同一 src/dst/kind が既に存在する場合は null を返す。 */
export function addWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos,
  kind: 'positive' | 'negative'
): WasmCircuitInput | null {
  const exists = circuitInput.wires.some(
    (w) =>
      w.src[0] === src.x &&
      w.src[1] === src.y &&
      w.dst[0] === dst.x &&
      w.dst[1] === dst.y &&
      w.kind === kind
  );
  if (exists) return null;

  return {
    ...circuitInput,
    wires: [
      ...circuitInput.wires,
      { src: [src.x, src.y], dst: [dst.x, dst.y], kind },
    ],
  };
}

/** Wire を削除する。対象の Wire が存在しない場合は null を返す。 */
export function removeWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos
): WasmCircuitInput | null {
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        w.src[0] === src.x &&
        w.src[1] === src.y &&
        w.dst[0] === dst.x &&
        w.dst[1] === dst.y
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;

  return { ...circuitInput, wires: filtered };
}
