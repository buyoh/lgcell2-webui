import { atom } from 'jotai';
import type { CircuitJson, DefJson, ModuleJson } from 'lgcell2-core';
import type { CircuitRef, Pos } from '../types/circuit';
import { MAIN_CIRCUIT_REF, circuitRefDisplayName } from '../types/circuit';
import defaultCircuitJson from '../resources/default-circuit.json';
import { posKey } from '../utils/gridGeometry';
import {
  defNames,
  deleteDef,
  getDef,
  hasDef,
  mapModulesInProject,
  setDef,
} from '../utils/circuitDefs';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { portColumn } from '../utils/module-geometry';
import {
  color3BlankKeys,
  componentCellKeys,
} from '../services/ui-part-operations';

/** 起動時のプロジェクト（default-circuit.json）。savedProjectAtom の初期値と参照を共有する */
export const defaultProject = defaultCircuitJson as CircuitJson;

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

/** 新しい定義の出力列の x。入力列 x=0 との間に 2 列の帯ができる */
const NEW_DEF_OUTPUT_X = 3;

/** サブ回路を追加する。入力列 x=0、出力列 x=3、どちらも y=0 から */
export function addSubCircuit(
  project: CircuitJson,
  name: string,
  inputCount: number,
  outputCount: number
): CircuitJson {
  return setDef(project, name, {
    wires: [],
    in: generatePortCoords(0, inputCount),
    out: generatePortCoords(NEW_DEF_OUTPUT_X, outputCount),
  });
}

/** サブ回路を削除する */
export function removeSubCircuit(
  project: CircuitJson,
  name: string
): CircuitJson {
  return deleteDef(project, name);
}

/** 定義 name を削除し、name を使っているモジュールをすべての本体から取り除く。ワイヤは残す */
export function removeDefWithModules(
  project: CircuitJson,
  name: string
): CircuitJson {
  return mapModulesInProject(deleteDef(project, name), (m) =>
    m.def === name ? null : m
  );
}

/** 定義 from を to に改名し、すべての modules[].def の参照を書き換える。defs のキーの順序は保つ */
export function renameDef(
  project: CircuitJson,
  from: string,
  to: string
): CircuitJson {
  // 改名先がすでにあると fromEntries で後の方が勝ち、定義が 1 つ黙って消えるので何もしない
  if (from === to || !hasDef(project, from) || hasDef(project, to)) {
    return project;
  }
  // キーの順序を保ち、`__proto__` を安全に扱うため fromEntries で作り直す
  const renamed: CircuitJson = {
    ...project,
    defs: Object.fromEntries(
      Object.entries(project.defs!).map(([key, def]) => [
        key === from ? to : key,
        def,
      ])
    ),
  };
  return mapModulesInProject(renamed, (m) =>
    m.def === from ? { ...m, def: to } : m
  );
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

// ===== ポート数の変更 =====

/** ポート数の変更の結果。追加先にセルがあれば、拒否の理由を列挙する */
export type SetPortCountResult =
  | { ok: true; project: CircuitJson }
  | { ok: false; reasons: string[] };

/**
 * 列 column の末尾に n 個のセルを足す位置。列が空なら反対側の列の先頭から、入力なら x-2、出力なら x+2 に置く。
 * 反対側も空なら (0,0)（入力）/ (2,0)（出力）
 */
function extensionCells(
  column: [number, number][],
  opposite: [number, number][],
  side: 'in' | 'out',
  n: number
): [number, number][] {
  let start: [number, number];
  if (column.length > 0) {
    const [x, y] = column[column.length - 1];
    start = [x, y + 1];
  } else if (opposite.length > 0) {
    const [x, y] = opposite[0];
    start = [side === 'in' ? x - 2 : x + 2, y];
  } else {
    start = side === 'in' ? [0, 0] : [2, 0];
  }
  return Array.from({ length: n }, (_, i): [number, number] => [
    start[0],
    start[1] + i,
  ]);
}

/**
 * 本体のセル（ワイヤの端点・モジュールのポート・コンポーネントが作るセル）と cell_color3_light の右下のマス、
 * 追加で数えるセルのキーの集合。
 *
 * バグ修正: 旧実装はコンポーネントの target だけを足していた（セルの規則の 3 つ目の写し）。
 * cell_color3_light の G・B の端子と右下のマスが空きとみなされ、ポート数を増やすと新しいポートがそこに乗り、
 * 端子を黙ってポートに取り込んだり core の color-light-blank-occupied になったりした。
 * componentCellKeys・color3BlankKeys（ui-part-operations の 1 か所の規則）から求める
 */
function occupiedKeys(
  body: CircuitJson,
  extra: [number, number][] = []
): Set<string> {
  const keys = new Set<string>();
  const add = ([x, y]: [number, number]) => keys.add(posKey(x, y));
  for (const w of body.wires) {
    add(w.s);
    add(w.d);
  }
  for (const m of body.modules ?? []) [...m.in, ...m.out].forEach(add);
  for (const key of componentCellKeys(body)) keys.add(key);
  for (const key of color3BlankKeys(body)) keys.add(key);
  extra.forEach(add);
  return keys;
}

/**
 * 定義 name の入力（または出力）ポート数を count にする。末尾に追加・末尾から削除する。
 * 定義を使っているすべてのモジュール（Main と各定義の本体）の同じ側のポート列も、同じ数に揃える。
 *
 * 追加先にすでにセルがあれば拒否する（黙ってポートとして取り込むと回路の意味が変わり、
 * モジュールの出力列なら module-output-has-incoming-wires が確定するため）。
 * 削除したポートのセルにつながるワイヤは消さない（普通のセルになる）
 */
export function setDefPortCount(
  project: CircuitJson,
  name: string,
  side: 'in' | 'out',
  count: number
): SetPortCountResult {
  const def = getDef(project, name);
  if (!def) return { ok: true, project };
  const opposite = side === 'in' ? 'out' : 'in';
  const current = def[side];
  if (count === current.length) return { ok: true, project };

  if (count < current.length) {
    const shrunk = setDef(project, name, {
      ...def,
      [side]: current.slice(0, count),
    });
    return {
      ok: true,
      project: mapModulesInProject(shrunk, (m) =>
        m.def === name && m[side].length > count
          ? { ...m, [side]: m[side].slice(0, count) }
          : m
      ),
    };
  }

  const n = count - current.length;
  const reasons: string[] = [];
  const defAdded = extensionCells(current, def[opposite], side, n);
  const defCells = occupiedKeys(
    resolveCircuitInput(project, { main: false, id: name }),
    def[opposite]
  );
  for (const [x, y] of defAdded) {
    if (defCells.has(posKey(x, y))) {
      reasons.push(
        `追加先 (${x}, ${y}) にセルがあります。ポート列を移動してから追加してください`
      );
    }
  }

  const sideLabel = side === 'in' ? '入力列' : '出力列';
  const hostCells = new Map<string, Set<string>>();
  const cellsOf = (host: CircuitRef): Set<string> => {
    const key = host.main ? '' : `def:${host.id}`;
    let cells = hostCells.get(key);
    if (!cells) {
      const hostDef = host.main ? undefined : getDef(project, host.id);
      cells = occupiedKeys(
        resolveCircuitInput(project, host),
        hostDef ? [...hostDef.in, ...hostDef.out] : []
      );
      hostCells.set(key, cells);
    }
    return cells;
  };
  const updated = mapModulesInProject(project, (m, host) => {
    if (m.def !== name) return m;
    const missing = count - m[side].length;
    if (missing <= 0) return m;
    const added = extensionCells(m[side], m[opposite], side, missing);
    const cells = cellsOf(host);
    for (const [x, y] of added) {
      if (cells.has(posKey(x, y))) {
        reasons.push(
          `${m.name ?? m.def}（${circuitRefDisplayName(host)}）の${sideLabel}の追加先 (${x}, ${y}) にセルがあります`
        );
      }
    }
    return { ...m, [side]: [...m[side], ...added] };
  });
  if (reasons.length > 0) return { ok: false, reasons };

  const grownDef = getDef(updated, name)!;
  return {
    ok: true,
    project: setDef(updated, name, {
      ...grownDef,
      [side]: [...current, ...defAdded],
    }),
  };
}

// ===== ポート列の再配置 =====

type PortType = 'input' | 'output';

function sideOf(portType: PortType): 'in' | 'out' {
  return portType === 'input' ? 'in' : 'out';
}

/** 旧ポート列の先頭から topLeft への移動量 */
function portDelta(oldPorts: [number, number][], topLeft: Pos): Pos {
  return { x: topLeft.x - oldPorts[0][0], y: topLeft.y - oldPorts[0][1] };
}

/** followers（添字）のモジュールの side の列を delta だけ動かす */
function shiftFollowers(
  modules: ModuleJson[],
  followers: number[],
  side: 'in' | 'out',
  delta: Pos
): ModuleJson[] {
  const followerSet = new Set(followers);
  return modules.map((m, i) =>
    followerSet.has(i)
      ? {
          ...m,
          [side]: m[side].map(([x, y]): [number, number] => [
            x + delta.x,
            y + delta.y,
          ]),
        }
      : m
  );
}

/**
 * 定義ポートと同じ向きに重ねた中のモジュール（定義の入力 = 中のモジュールの入力など）の分類。
 * - followers: 同じ側の列がすべて旧定義ポートと重なるモジュールの添字（ポート列と一緒に動かす）
 * - partial: 列の一部だけが旧定義ポートと重なるモジュールの添字（動かすと列が途切れるので移動を拒否する）
 */
function classifyInnerModules(
  sub: DefJson,
  portType: PortType
): { followers: number[]; partial: number[] } {
  const side = sideOf(portType);
  const oldKeys = new Set(sub[side].map(([x, y]) => posKey(x, y)));
  const followers: number[] = [];
  const partial: number[] = [];
  (sub.modules ?? []).forEach((m, i) => {
    const column = m[side];
    const hits = column.filter(([x, y]) => oldKeys.has(posKey(x, y))).length;
    if (hits === 0) return;
    if (hits === column.length) followers.push(i);
    else partial.push(i);
  });
  return { followers, partial };
}

/**
 * サブ回路のポート列を再配置する。
 * 指定された topLeft を先頭として、現在のポート数分の連続座標を生成する。
 * 旧ポート座標に接続されていたワイヤの端点は、同じインデックスの新ポート座標へ追従させる。
 *
 * バグ修正: ワイヤだけを追従させると、定義ポートと同じ向きに重ねた中のモジュールのポートが旧位置に残り、
 * つながりが黙って切れていた。同じ側の列がすべて旧定義ポートと重なる中のモジュールは、その列も同じ量だけ動かす
 */
function relocateSubPorts(
  project: CircuitJson,
  subCircuitId: string,
  portType: PortType,
  topLeft: Pos
): CircuitJson {
  const sub = getDef(project, subCircuitId);
  if (!sub) return project;

  const side = sideOf(portType);
  const oldPorts = sub[side];
  if (oldPorts.length === 0) return project;
  const newPorts = portColumn(topLeft, oldPorts.length);

  // 旧ポート座標 → 新ポート座標（全端点に同時適用するため、旧座標で引く）
  const moveMap = new Map<string, [number, number]>();
  oldPorts.forEach(([x, y], i) => moveMap.set(posKey(x, y), newPorts[i]));
  const move = (p: [number, number]): [number, number] =>
    moveMap.get(posKey(p[0], p[1])) ?? p;
  const wires = sub.wires.map((w) => ({
    ...w,
    s: move(w.s),
    d: move(w.d),
  }));

  const { followers } = classifyInnerModules(sub, portType);
  const modules =
    sub.modules &&
    shiftFollowers(sub.modules, followers, side, portDelta(oldPorts, topLeft));

  return setDef(project, subCircuitId, {
    ...sub,
    wires,
    ...(modules !== undefined && { modules }),
    [side]: newPorts,
  });
}

/** サブ回路の入力ポート列を再配置する（接続ワイヤと、同じ向きに重ねた中のモジュールも追従する） */
export function relocateSubInput(
  project: CircuitJson,
  subCircuitId: string,
  topLeft: Pos
): CircuitJson {
  return relocateSubPorts(project, subCircuitId, 'input', topLeft);
}

/** サブ回路の出力ポート列を再配置する（接続ワイヤと、同じ向きに重ねた中のモジュールも追従する） */
export function relocateSubOutput(
  project: CircuitJson,
  subCircuitId: string,
  topLeft: Pos
): CircuitJson {
  return relocateSubPorts(project, subCircuitId, 'output', topLeft);
}

/**
 * ポート再配置のバリデーション。null なら有効、string ならエラーメッセージ。
 * - 入力ポート列は出力ポート列より左（sub-output-before-sub-input を作らない）
 * - 再配置先が既存ワイヤの端点（同じ種別の旧ポートを除く）と重ならない。
 *   重なると、ワイヤ追従によって自己ループや重複ワイヤが生じ、コアに拒否される回路になり得るため
 * - 再配置先が中のモジュールのポートと重なるなら、同じ向き（定義の入力 ↔ 中のモジュールの入力、
 *   定義の出力 ↔ 中のモジュールの出力）に限る。逆向きは帯の違反になる
 * - 追従させた中のモジュールが、追従後も出力列の x > 入力列の x を満たし、ほかのモジュールの出力と重ならない
 * - 列の一部だけが定義ポートと重なる中のモジュールがあれば拒否する（動かすと列が途切れる）
 *
 * 移動の結果、帯の外にセルが出ることは止めない（問題として表示する）
 */
export function validatePortRelocation(
  sub: DefJson,
  portType: PortType,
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

  const side = sideOf(portType);
  const oldPorts = sub[side];
  if (oldPorts.length === 0) return null;
  const newCells = portColumn(topLeft, oldPorts.length);
  const newKeys = new Set(newCells.map(([x, y]) => posKey(x, y)));
  const modules = sub.modules ?? [];
  const label = (i: number) => modules[i].name ?? modules[i].def;

  const { followers, partial } = classifyInnerModules(sub, portType);
  if (partial.length > 0) {
    return `中のモジュール ${label(partial[0])} のポート列の一部が定義ポートと重なっているため移動できません`;
  }

  // 旧ポートは移動対象のため、旧ポート位置への再配置（ずらし移動）は許可する
  const oldPortSet = new Set(oldPorts.map(([x, y]) => posKey(x, y)));
  const wireEndpoints = new Set<string>();
  for (const w of sub.wires) {
    for (const [x, y] of [w.s, w.d]) {
      const key = posKey(x, y);
      if (!oldPortSet.has(key)) wireEndpoints.add(key);
    }
  }
  if (newCells.some(([x, y]) => wireEndpoints.has(posKey(x, y)))) {
    return 'ポートが既存のワイヤと重複しています';
  }

  const moved = shiftFollowers(
    modules,
    followers,
    side,
    portDelta(oldPorts, topLeft)
  );

  // 逆向きの重なり（定義の入力に中のモジュールの出力など）は拒否する
  const oppositeSide = side === 'in' ? 'out' : 'in';
  for (const m of moved) {
    if (m[oppositeSide].some(([x, y]) => newKeys.has(posKey(x, y)))) {
      return side === 'in'
        ? '入力ポートを中のモジュールの出力ポートに重ねることはできません'
        : '出力ポートを中のモジュールの入力ポートに重ねることはできません';
    }
  }

  for (const i of followers) {
    const m = moved[i];
    if (m.in.length > 0 && m.out.length > 0 && m.out[0][0] <= m.in[0][0]) {
      return `中のモジュール ${label(i)} の出力列が入力列より右でなくなるため移動できません`;
    }
    if (side === 'out') {
      const outKeys = new Set(m.out.map(([x, y]) => posKey(x, y)));
      const overlaps = moved.some(
        (other, j) =>
          j !== i && other.out.some(([x, y]) => outKeys.has(posKey(x, y)))
      );
      if (overlaps) {
        return `中のモジュール ${label(i)} の出力がほかのモジュールの出力と重なるため移動できません`;
      }
    }
  }
  return null;
}
