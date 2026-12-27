import type { CircuitJson } from 'lgcell2-core';
import type {
  Circuit,
  GridBounds,
  ModuleView,
  Pos,
  SubPorts,
  Wire,
} from '../types/circuit';
import { posKey } from '../utils/gridGeometry';
import { moduleBox, toPos } from '../utils/module-geometry';
import {
  componentCellKeys,
  toComponentMarkers,
  toUiParts,
} from './ui-part-operations';

/**
 * 回路の本体にあるセルのキー（"x,y"）の集合。グリッドに描くセルと同じ。
 * ワイヤの端点、モジュールの入出力ポート、コンポーネントが作るセル（componentCells）、subPorts を渡せば定義の入出力ポート。
 * cell_color3_light の右下のマスはセルではないので入れない（core とずれる）。
 * 描画（parseCircuit）と貼り付けの判定（validatePaste）で共有し、両者がずれないようにする
 */
export function existingCellKeys(
  input: CircuitJson,
  subPorts?: SubPorts
): Set<string> {
  const cellSet = new Set<string>();
  for (const w of input.wires) {
    cellSet.add(posKey(w.s[0], w.s[1]));
    cellSet.add(posKey(w.d[0], w.d[1]));
  }
  for (const m of input.modules ?? []) {
    for (const [x, y] of [...m.in, ...m.out]) cellSet.add(posKey(x, y));
  }
  // core はコンポーネントが作るセル（target、cell_color3_light は 3 端子）を自動で登録するので、それに合わせる
  // （ワイヤにつながっていないボタンやライトも、セルとして描画・選択できるようにする）。
  // instance 付きの tester の target はインスタンスのローカル座標なので足さない
  for (const key of componentCellKeys(input)) cellSet.add(key);
  if (subPorts) {
    for (const p of [...subPorts.inputPorts, ...subPorts.outputPorts]) {
      cellSet.add(posKey(p.x, p.y));
    }
  }
  return cellSet;
}

/**
 * CircuitJson（1 つの回路の本体）をパースし、描画用の Circuit に変換する。
 * subPorts を渡した場合（サブ回路編集時）、ポート端子セルを cells/bounds にマージし、
 * Circuit.subPorts として付与する。
 */
export function parseCircuit(input: CircuitJson, subPorts?: SubPorts): Circuit {
  const cellSet = existingCellKeys(input, subPorts);
  const wires: Wire[] = input.wires.map((w) => ({
    src: { x: w.s[0], y: w.s[1] },
    dst: { x: w.d[0], y: w.d[1] },
    kind: w.k,
  }));

  const modules: ModuleView[] = (input.modules ?? []).map((m, index) => ({
    index,
    def: m.def,
    name: m.name ?? null,
    inputPorts: m.in.map(toPos),
    outputPorts: m.out.map(toPos),
    box: moduleBox(m),
  }));

  const cells: Pos[] = Array.from(cellSet).map((key) => {
    const [x, y] = key.split(',').map(Number);
    return { x, y };
  });

  let bounds: GridBounds;
  if (cells.length === 0) {
    bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  } else {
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
    bounds = { minX, maxX, minY, maxY };
  }

  const parts = toUiParts(input);
  const markers = toComponentMarkers(input);
  return subPorts
    ? { cells, wires, bounds, modules, parts, markers, subPorts }
    : { cells, wires, bounds, modules, parts, markers };
}
