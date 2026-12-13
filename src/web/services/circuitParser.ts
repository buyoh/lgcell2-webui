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
import { componentTargetKeys, toUiParts } from './ui-part-operations';

/**
 * CircuitJson（1 つの回路の本体）をパースし、描画用の Circuit に変換する。
 * subPorts を渡した場合（サブ回路編集時）、ポート端子セルを cells/bounds にマージし、
 * Circuit.subPorts として付与する。
 */
export function parseCircuit(input: CircuitJson, subPorts?: SubPorts): Circuit {
  const cellSet = new Set<string>();
  const wires: Wire[] = [];

  for (const w of input.wires) {
    const src: Pos = { x: w.src[0], y: w.src[1] };
    const dst: Pos = { x: w.dst[0], y: w.dst[1] };
    cellSet.add(posKey(src.x, src.y));
    cellSet.add(posKey(dst.x, dst.y));
    wires.push({ src, dst, kind: w.kind });
  }

  // モジュールポートからセルを抽出
  const modules: ModuleView[] = [];
  (input.modules ?? []).forEach((m, index) => {
    const inputPorts: Pos[] = m.in.map(toPos);
    const outputPorts: Pos[] = m.out.map(toPos);
    for (const p of [...inputPorts, ...outputPorts]) {
      cellSet.add(posKey(p.x, p.y));
    }
    modules.push({
      index,
      def: m.def,
      name: m.name ?? null,
      inputPorts,
      outputPorts,
      box: moduleBox(m),
    });
  });

  // core はコンポーネントの target のセルを自動で登録するので、それに合わせる
  // （ワイヤにつながっていないボタンやライトも、セルとして描画・選択できるようにする）。
  // instance 付きの tester の target はインスタンスのローカル座標なので足さない
  for (const key of componentTargetKeys(input)) cellSet.add(key);

  if (subPorts) {
    for (const p of [...subPorts.inputPorts, ...subPorts.outputPorts]) {
      cellSet.add(posKey(p.x, p.y));
    }
  }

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
  return subPorts
    ? { cells, wires, bounds, modules, parts, subPorts }
    : { cells, wires, bounds, modules, parts };
}
