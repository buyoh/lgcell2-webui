import { atom } from 'jotai';
import type { CircuitJson, DefJson } from '../libs/lgcell2-core/lgcell2_core';
import type { CircuitRef, Pos } from '../types/circuit';
import { MAIN_CIRCUIT_REF } from '../types/circuit';
import defaultCircuitJson from '../resources/default-circuit.json';
import { posKey } from '../utils/gridGeometry';
import {
  defNames,
  deleteDef,
  getDef,
  hasDef,
  setDef,
} from '../utils/circuitDefs';

const defaultProject = defaultCircuitJson as CircuitJson;

/**
 * プロジェクト全体のデータ（Main 回路 + サブ回路定義）。
 * lgcell2-core の回路 JSON（スキーマ v2）と同じ形で持つ。サブ回路は `defs` の定義、
 * 配置したサブ回路は `modules` のモジュールである
 */
export const projectAtom = atom<CircuitJson>(defaultProject);

/** プロジェクト内の回路参照一覧（Main + サブ回路） */
export const circuitRefsAtom = atom<CircuitRef[]>((get) => {
  const project = get(projectAtom);
  const subRefs: CircuitRef[] = defNames(project).map((id) => ({
    main: false as const,
    id,
  }));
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
  project: CircuitJson,
  name: string,
  inputCount: number,
  outputCount: number
): CircuitJson {
  return setDef(project, name, {
    wires: [],
    in: generatePortCoords(0, inputCount),
    out: generatePortCoords(inputCount + 1, outputCount),
  });
}

/** サブ回路を削除する */
export function removeSubCircuit(
  project: CircuitJson,
  name: string
): CircuitJson {
  return deleteDef(project, name);
}

/** サブ回路識別子のバリデーション。null = 有効、string = エラーメッセージ */
export function validateSubCircuitName(
  project: CircuitJson,
  name: string
): string | null {
  if (name.trim() === '') return '識別子を入力してください';
  if (hasDef(project, name)) return '同名のサブ回路が既に存在します';
  return null;
}

/**
 * サブ回路のポート列を再配置する。
 * 指定された topLeft を先頭として、現在のポート数分の連続座標を生成する。
 * 旧ポート座標に接続されていたワイヤの端点は、同じインデックスの新ポート座標へ追従させる。
 */
function relocateSubPorts(
  project: CircuitJson,
  subCircuitId: string,
  portType: 'input' | 'output',
  topLeft: Pos
): CircuitJson {
  const sub = getDef(project, subCircuitId);
  if (!sub) return project;

  const oldPorts = portType === 'input' ? sub.in : sub.out;
  const newPorts: [number, number][] = oldPorts.map(
    (_, i): [number, number] => [topLeft.x, topLeft.y + i]
  );

  // 旧ポート座標 → 新ポート座標（全端点に同時適用するため、旧座標で引く）
  const moveMap = new Map<string, [number, number]>();
  oldPorts.forEach(([x, y], i) => moveMap.set(posKey(x, y), newPorts[i]));
  const move = (p: [number, number]): [number, number] =>
    moveMap.get(posKey(p[0], p[1])) ?? p;
  const wires = sub.wires.map((w) => ({
    ...w,
    src: move(w.src),
    dst: move(w.dst),
  }));

  return setDef(project, subCircuitId, {
    ...sub,
    wires,
    ...(portType === 'input' ? { in: newPorts } : { out: newPorts }),
  });
}

/** サブ回路の入力ポート列を再配置する（接続ワイヤの端点も追従する） */
export function relocateSubInput(
  project: CircuitJson,
  subCircuitId: string,
  topLeft: Pos
): CircuitJson {
  return relocateSubPorts(project, subCircuitId, 'input', topLeft);
}

/** サブ回路の出力ポート列を再配置する（接続ワイヤの端点も追従する） */
export function relocateSubOutput(
  project: CircuitJson,
  subCircuitId: string,
  topLeft: Pos
): CircuitJson {
  return relocateSubPorts(project, subCircuitId, 'output', topLeft);
}

/**
 * ポート再配置のバリデーション。null なら有効、string ならエラーメッセージ。
 * - 入力ポート列は出力ポート列より左
 * - 再配置先がサブ回路内のモジュールの占有矩形（GridModules の描画範囲）と重ならない
 * - 再配置先が既存ワイヤの端点（同じ種別の旧ポートを除く）と重ならない。
 *   重なると、ワイヤ追従によって自己ループや重複ワイヤが生じ、コアに拒否される回路になり得るため
 */
export function validatePortRelocation(
  sub: DefJson,
  portType: 'input' | 'output',
  topLeft: Pos
): string | null {
  if (portType === 'output') {
    if (sub.in.length > 0 && topLeft.x <= sub.in[0][0]) {
      return '出力ポートは入力ポートより右に配置してください';
    }
  }
  if (portType === 'input') {
    if (sub.out.length > 0 && topLeft.x >= sub.out[0][0]) {
      return '入力ポートは出力ポートより左に配置してください';
    }
  }

  const oldPorts = portType === 'input' ? sub.in : sub.out;
  const newCells = oldPorts.map((_, i) => ({
    x: topLeft.x,
    y: topLeft.y + i,
  }));

  for (const m of sub.modules ?? []) {
    const ports = [...m.in, ...m.out];
    if (ports.length === 0) continue;
    const xs = ports.map(([x]) => x);
    const ys = ports.map(([, y]) => y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    if (
      newCells.some(
        (c) => c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY
      )
    ) {
      return 'ポートがモジュールと重複しています';
    }
  }

  // 旧ポートは移動対象のため、旧ポート位置への再配置（ずらし移動）は許可する
  const oldPortSet = new Set(oldPorts.map(([x, y]) => posKey(x, y)));
  const wireEndpoints = new Set<string>();
  for (const w of sub.wires) {
    for (const [x, y] of [w.src, w.dst]) {
      const key = posKey(x, y);
      if (!oldPortSet.has(key)) wireEndpoints.add(key);
    }
  }
  if (newCells.some((c) => wireEndpoints.has(posKey(c.x, c.y)))) {
    return 'ポートが既存のワイヤと重複しています';
  }
  return null;
}

/**
 * サブ回路の依存関係グラフにおいて、from → to の経路が存在するか。
 * 存在する場合、to の中に from を配置すると循環参照になる。
 */
export function hasCircularDependency(
  project: CircuitJson,
  from: string,
  to: string
): boolean {
  const visited = new Set<string>();
  const queue = [to];
  while (queue.length > 0) {
    const current = queue.pop()!;
    if (current === from) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const sub = getDef(project, current);
    if (!sub || !sub.modules) continue;
    for (const m of sub.modules) {
      queue.push(m.def);
    }
  }
  return false;
}
