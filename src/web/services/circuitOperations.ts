import type {
  WasmCircuitInput,
  WasmWireInput,
  WasmSubCircuitInput,
} from '../libs/lgcell2-core/lgcell2_core';
import type { ClipboardData, Pos, WireKind } from '../types/circuit';
import { posKey } from '../utils/gridGeometry';

export type { ClipboardData };

/** ペースト操作の結果 */
export type PasteResult =
  | { success: true; circuitInput: WasmCircuitInput }
  | { success: false; conflictingCells: Pos[] };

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

/** 選択セルの集合に基づき、両端点が選択セルであるワイヤを返す。 */
export function collectSelectedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmWireInput[] {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  return circuitInput.wires.filter(
    (w) =>
      selectedSet.has(posKey(w.src[0], w.src[1])) &&
      selectedSet.has(posKey(w.dst[0], w.dst[1]))
  );
}

/** 選択セルに関連する（どちらかの端点が選択セル）ワイヤを返す。 */
export function collectRelatedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmWireInput[] {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  return circuitInput.wires.filter(
    (w) =>
      selectedSet.has(posKey(w.src[0], w.src[1])) ||
      selectedSet.has(posKey(w.dst[0], w.dst[1]))
  );
}

/** 選択セルとワイヤからクリップボードデータを生成する。 */
export function copySelection(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): ClipboardData {
  if (selectedCells.length === 0) {
    return { cells: [], wires: [] };
  }

  const minX = Math.min(...selectedCells.map((c) => c.x));
  const minY = Math.min(...selectedCells.map((c) => c.y));

  const cells = selectedCells.map((c) => ({ x: c.x - minX, y: c.y - minY }));
  const selectedWires = collectSelectedWires(circuitInput, selectedCells);
  const wires = selectedWires.map((w) => ({
    src: [w.src[0] - minX, w.src[1] - minY] as [number, number],
    dst: [w.dst[0] - minX, w.dst[1] - minY] as [number, number],
    kind: w.kind as WireKind,
  }));

  return { cells, wires };
}

/** クリップボードデータを targetPos を左上として貼り付ける。 */
export function pasteSelection(
  circuitInput: WasmCircuitInput,
  clipboard: ClipboardData,
  targetPos: Pos
): PasteResult {
  // 既存セルの集合を構築
  const existingCells = new Set<string>();
  for (const w of circuitInput.wires) {
    existingCells.add(posKey(w.src[0], w.src[1]));
    existingCells.add(posKey(w.dst[0], w.dst[1]));
  }

  // ペースト先のセル座標と重複チェック
  const conflictingCells: Pos[] = [];
  for (const c of clipboard.cells) {
    const px = c.x + targetPos.x;
    const py = c.y + targetPos.y;
    if (existingCells.has(posKey(px, py))) {
      conflictingCells.push({ x: px, y: py });
    }
  }

  if (conflictingCells.length > 0) {
    return { success: false, conflictingCells };
  }

  // ワイヤを追加
  const newWires: WasmWireInput[] = clipboard.wires.map((w) => ({
    src: [w.src[0] + targetPos.x, w.src[1] + targetPos.y] as [number, number],
    dst: [w.dst[0] + targetPos.x, w.dst[1] + targetPos.y] as [number, number],
    kind: w.kind,
  }));

  return {
    success: true,
    circuitInput: {
      ...circuitInput,
      wires: [...circuitInput.wires, ...newWires],
    },
  };
}

/** 両端点が選択セルであるワイヤを削除する。削除する Wire が無い場合は null を返す。 */
export function deleteSelectedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmCircuitInput | null {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        selectedSet.has(posKey(w.src[0], w.src[1])) &&
        selectedSet.has(posKey(w.dst[0], w.dst[1]))
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;
  return { ...circuitInput, wires: filtered };
}

/** どちらかの端点が選択セルであるワイヤを削除する。削除する Wire が無い場合は null を返す。 */
export function deleteRelatedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmCircuitInput | null {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        selectedSet.has(posKey(w.src[0], w.src[1])) ||
        selectedSet.has(posKey(w.dst[0], w.dst[1]))
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;
  return { ...circuitInput, wires: filtered };
}

/** サブ回路のポート定義から配置セル座標を算出する */
export function computeModulePorts(
  subCircuit: WasmSubCircuitInput,
  topLeft: Pos
): {
  input: [number, number][];
  output: [number, number][];
  occupiedCells: [number, number][];
} {
  const inputCount = subCircuit.sub_input.length;
  const outputCount = subCircuit.sub_output.length;
  const height = Math.max(inputCount, outputCount);

  const input: [number, number][] = subCircuit.sub_input.map((_, i) => [
    topLeft.x,
    topLeft.y + i,
  ]);
  const output: [number, number][] = subCircuit.sub_output.map((_, i) => [
    topLeft.x + 1,
    topLeft.y + i,
  ]);

  // 2 × max(inputCount, outputCount) の全セル
  const occupiedCells: [number, number][] = [];
  for (let dy = 0; dy < height; dy++) {
    occupiedCells.push([topLeft.x, topLeft.y + dy]);
    occupiedCells.push([topLeft.x + 1, topLeft.y + dy]);
  }

  return { input, output, occupiedCells };
}

/** 配置バリデーション。null なら有効、string ならエラーメッセージ */
export function validateModulePlacement(
  circuitInput: WasmCircuitInput,
  subCircuit: WasmSubCircuitInput,
  topLeft: Pos
): string | null {
  if (subCircuit.sub_input.length + subCircuit.sub_output.length === 0) {
    return 'サブ回路にポートが定義されていません';
  }

  const ports = computeModulePorts(subCircuit, topLeft);

  // 占有領域全体で重複チェック
  const allNewCells = new Set(
    ports.occupiedCells.map(([x, y]) => posKey(x, y))
  );

  // 既存モジュールポートとの重複チェック
  for (const m of circuitInput.modules ?? []) {
    for (const p of [...m.input, ...m.output]) {
      if (allNewCells.has(posKey(p[0], p[1]))) {
        return '他のモジュールと重複しています';
      }
    }
  }

  // 既存ワイヤの端点が占有領域内にないかチェック
  for (const w of circuitInput.wires) {
    // 出力ポートへの入力ワイヤは特にエラーメッセージを区別
    const outputPortSet = new Set(ports.output.map(([x, y]) => posKey(x, y)));
    if (outputPortSet.has(posKey(w.dst[0], w.dst[1]))) {
      return '出力ポートに入力ワイヤが接続されています';
    }
    if (
      allNewCells.has(posKey(w.src[0], w.src[1])) ||
      allNewCells.has(posKey(w.dst[0], w.dst[1]))
    ) {
      return '既存のワイヤと重複しています';
    }
  }

  return null;
}

/** モジュールを回路に追加する */
export function addModule(
  circuitInput: WasmCircuitInput,
  subCircuitName: string,
  subCircuit: WasmSubCircuitInput,
  topLeft: Pos
): WasmCircuitInput {
  const ports = computeModulePorts(subCircuit, topLeft);
  const newModule = {
    type: 'sub',
    sub_circuit: subCircuitName,
    input: ports.input,
    output: ports.output,
  };
  return {
    ...circuitInput,
    modules: [...(circuitInput.modules ?? []), newModule],
  };
}
