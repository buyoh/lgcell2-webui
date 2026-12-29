import type {
  CircuitJson,
  ConsoleComponentJson,
  ModuleJson,
  WireJson,
} from 'lgcell2-core';
import type {
  CircuitRef,
  ClipboardData,
  Pos,
  WireKind,
} from '../types/circuit';
import { posKey } from '../utils/gridGeometry';
import { getDef, hasCircularDependency } from '../utils/circuitDefs';
import {
  applyCircuitInput,
  parseInstancePath,
  renameInstanceInPath,
  resolveCircuitInput,
  resolveSubPorts,
} from '../utils/circuitResolver';
import { mapConsoles } from '../utils/console-store';
import {
  bandOf,
  isInsideBand,
  portsFromLayout,
  toPos,
  type ModuleLayout,
  type ModulePorts,
} from '../utils/module-geometry';
import {
  COLOR3_BLANK_ERROR,
  color3BlankKeys,
  componentCellKeys,
  inputTargetKeys,
} from './ui-part-operations';
import { existingCellKeys } from './circuitParser';

export type { ClipboardData };

/** Wire を追加する。同一 src/dst/kind のワイヤが既に存在する場合は null を返す。 */
export function addWire(
  circuitInput: CircuitJson,
  src: Pos,
  dst: Pos,
  kind: WireKind
): CircuitJson | null {
  const exists = circuitInput.wires.some(
    (w) =>
      w.s[0] === src.x &&
      w.s[1] === src.y &&
      w.d[0] === dst.x &&
      w.d[1] === dst.y &&
      w.k === kind
  );
  if (exists) return null;

  return {
    ...circuitInput,
    wires: [
      ...circuitInput.wires,
      { s: [src.x, src.y], d: [dst.x, dst.y], k: kind },
    ],
  };
}

/**
 * ワイヤの追加の検証。
 * - dst が入力コンポーネント（generator・ボタン・rand_in・clock）の target ならエラーを返す。
 *   入力コンポーネントを置いた後でワイヤを入れると、core がシミュレータの生成を拒否する（input-target-has-incoming-wires）ため
 * - src / dst が cell_color3_light の右下のマスならエラーを返す（core の color-light-blank-occupied）
 *
 * バグ修正: 旧実装は dst だけを受け取り、generator とボタンの target しか確かめなかった。
 * rand_in / clock の target にワイヤを引け、cell_color3_light の右下のマス（セルではないので既存の判定に掛からない）を
 * 端点にできた。入力コンポーネントの集合を広げ（INPUT_COMPONENT_TYPES）、src も受け取って右下のマスを確かめる
 */
export function validateWireAddition(
  circuitInput: CircuitJson,
  src: Pos,
  dst: Pos
): string | null {
  const blank = color3BlankKeys(circuitInput);
  if (blank.has(posKey(src.x, src.y)) || blank.has(posKey(dst.x, dst.y))) {
    return COLOR3_BLANK_ERROR;
  }
  if (inputTargetKeys(circuitInput).has(posKey(dst.x, dst.y))) {
    return '入力コンポーネントのセルにはワイヤを入力できません';
  }
  return null;
}

/** Wire を削除する。対象の Wire が存在しない場合は null を返す。 */
export function removeWire(
  circuitInput: CircuitJson,
  src: Pos,
  dst: Pos
): CircuitJson | null {
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        w.s[0] === src.x &&
        w.s[1] === src.y &&
        w.d[0] === dst.x &&
        w.d[1] === dst.y
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;

  return { ...circuitInput, wires: filtered };
}

/** 選択セルの集合に基づき、両端点が選択セルであるワイヤを返す。 */
export function collectSelectedWires(
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): WireJson[] {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  return circuitInput.wires.filter(
    (w) =>
      selectedSet.has(posKey(w.s[0], w.s[1])) &&
      selectedSet.has(posKey(w.d[0], w.d[1]))
  );
}

/** 選択セルに関連する（どちらかの端点が選択セル）ワイヤを返す。 */
export function collectRelatedWires(
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): WireJson[] {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  return circuitInput.wires.filter(
    (w) =>
      selectedSet.has(posKey(w.s[0], w.s[1])) ||
      selectedSet.has(posKey(w.d[0], w.d[1]))
  );
}

/**
 * 選択セルとワイヤからクリップボードデータを生成する。
 * cells はコピーするワイヤ（両端が選択の中）の端点だけにし、左上もそのセルから求める。
 *
 * バグ修正: 旧実装は選択セルをすべて cells に入れていた。貼り付けで回路に足すのはワイヤだけなので、
 * ワイヤのないセルは貼り付け後に存在しないのに、重なりの判定には使われ、実在しない重なりで失敗していた。
 * コピーするワイヤがなければ空のクリップボードを返す（呼び出し側はクリップボードを変えない）
 */
export function copySelection(
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): ClipboardData {
  const selectedWires = collectSelectedWires(circuitInput, selectedCells);
  if (selectedWires.length === 0) return { cells: [], wires: [] };

  const keys = new Set<string>();
  const endpoints: Pos[] = [];
  for (const w of selectedWires) {
    for (const [x, y] of [w.s, w.d]) {
      const key = posKey(x, y);
      if (keys.has(key)) continue;
      keys.add(key);
      endpoints.push({ x, y });
    }
  }
  const minX = Math.min(...endpoints.map((c) => c.x));
  const minY = Math.min(...endpoints.map((c) => c.y));

  const cells = endpoints.map((c) => ({ x: c.x - minX, y: c.y - minY }));
  const wires = selectedWires.map((w) => ({
    s: [w.s[0] - minX, w.s[1] - minY] as [number, number],
    d: [w.d[0] - minX, w.d[1] - minY] as [number, number],
    k: w.k,
  }));

  return { cells, wires };
}

/** 貼り付けの計算結果。ゴースト（描画）と確定の両方で使う */
export interface PastePlan {
  /** 置く位置のセル（クリップボードの cells をアンカーだけずらしたもの） */
  cells: Pos[];
  /** 置く位置のワイヤ */
  wires: WireJson[];
  /** 外接矩形（ゴーストの枠・当たり判定に使う） */
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  /** 置けるか。置けないときは理由と強調するセル */
  check: PlacementCheck;
}

/** clipboard の左上を anchor に置いたときのセル・ワイヤと、置けるかどうか */
export function planPaste(
  project: CircuitJson,
  host: CircuitRef,
  clipboard: ClipboardData,
  anchor: Pos
): PastePlan {
  const cells = clipboard.cells.map((c) => ({
    x: c.x + anchor.x,
    y: c.y + anchor.y,
  }));
  const wires: WireJson[] = clipboard.wires.map((w) => ({
    s: [w.s[0] + anchor.x, w.s[1] + anchor.y],
    d: [w.d[0] + anchor.x, w.d[1] + anchor.y],
    k: w.k,
  }));
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const bounds =
    cells.length === 0
      ? { minX: anchor.x, minY: anchor.y, maxX: anchor.x, maxY: anchor.y }
      : {
          minX: Math.min(...xs),
          minY: Math.min(...ys),
          maxX: Math.max(...xs),
          maxY: Math.max(...ys),
        };
  return {
    cells,
    wires,
    bounds,
    check: validatePaste(project, host, cells),
  };
}

/**
 * 貼り付けの可否を、host の本体だけを見て判定する。
 * 方針: 貼り付けでは既存のセルにつながない。既存のセル（グリッドに描くセルと同じ。モジュール・定義のポートを含む）と
 * 重なる位置には置けない。ポートへのワイヤには仕様上合法なものもあるが、貼り付けで意図せずつながると気付きにくく、
 * 出力ポートへの入力ワイヤなどは core のエラーになるため。定義の中では帯の外にも置けない。
 * cell_color3_light の右下のマス（セルではない）にも置けない。
 * 最終的な正しさは CircuitValidator（core）が判定する
 *
 * バグ修正: 旧実装は既存のセルとの重なりだけを見ていた。cell_color3_light の右下のマスはセルではないので、
 * そこへ貼り付けられ、core の color-light-blank-occupied になった。右下のマス（color3BlankKeys）との重なりも拒否する
 */
export function validatePaste(
  project: CircuitJson,
  host: CircuitRef,
  cells: Pos[]
): PlacementCheck {
  const body = resolveCircuitInput(project, host);
  const existing = existingCellKeys(body, resolveSubPorts(project, host));
  const overlapping = cells.filter((c) => existing.has(posKey(c.x, c.y)));
  if (overlapping.length > 0) {
    const [first] = overlapping;
    return rejected(
      `(${first.x}, ${first.y}) には既にセルがあります`,
      overlapping
    );
  }
  const blank = color3BlankKeys(body);
  const onBlank = cells.filter((c) => blank.has(posKey(c.x, c.y)));
  if (onBlank.length > 0) return rejected(COLOR3_BLANK_ERROR, onBlank);

  if (!host.main) {
    const def = getDef(project, host.id);
    if (def) {
      const band = bandOf(def);
      const outside = cells.filter((c) => !isInsideBand(band, c));
      if (outside.length > 0) {
        const [first] = outside;
        return rejected(`(${first.x}, ${first.y}) が帯の外です`, outside);
      }
    }
  }
  return { ok: true };
}

/** 判定済みの貼り付け（planPaste の結果）のワイヤを足す。ここでは判定しない */
export function applyPaste(
  circuitInput: CircuitJson,
  plan: PastePlan
): CircuitJson {
  return { ...circuitInput, wires: [...circuitInput.wires, ...plan.wires] };
}

/** 両端点が選択セルであるワイヤを削除する。削除する Wire が無い場合は null を返す。 */
export function deleteSelectedWires(
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): CircuitJson | null {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        selectedSet.has(posKey(w.s[0], w.s[1])) &&
        selectedSet.has(posKey(w.d[0], w.d[1]))
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;
  return { ...circuitInput, wires: filtered };
}

/** どちらかの端点が選択セルであるワイヤを削除する。削除する Wire が無い場合は null を返す。 */
export function deleteRelatedWires(
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): CircuitJson | null {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  const filtered = circuitInput.wires.filter(
    (w) =>
      !(
        selectedSet.has(posKey(w.s[0], w.s[1])) ||
        selectedSet.has(posKey(w.d[0], w.d[1]))
      )
  );
  if (filtered.length === circuitInput.wires.length) return null;
  return { ...circuitInput, wires: filtered };
}

/** 配置・移動・形の変更の可否。置けないときは理由と、強調するセル */
export type PlacementCheck =
  | { ok: true }
  | { ok: false; reason: string; cells: Pos[] };

function rejected(reason: string, cells: Pos[] = []): PlacementCheck {
  return { ok: false, reason, cells };
}

function formatPos([x, y]: [number, number]): string {
  return `(${x}, ${y})`;
}

/**
 * 配置・移動・形の変更の可否を、host の本体だけを見て判定する。
 * core の検証とは別に持つのは、core が最初の 1 件しか返さず既存の問題に結果が左右されることと、
 * ホバーのたびに WASM で構築すると重いため。最終的な正しさは CircuitValidator（core）が判定する。
 *
 * 仕様の「ポートセルの重なり」と「モジュールのポートセル」の表だけを検査する。
 * 入力の共有・連鎖（出力 → 別モジュールの入力）・入力ポートへのワイヤ・出力ポートからのワイヤ・箱の重なりは許可する
 */
export function validateModulePlacement(
  project: CircuitJson,
  host: CircuitRef,
  defName: string,
  ports: ModulePorts,
  options?: {
    /** 移動・形の変更のとき、自分自身（host の modules の添字）を除外する */
    ignoreModuleIndex?: number;
  }
): PlacementCheck {
  const def = getDef(project, defName);
  if (!def) return rejected(`定義 ${defName} がありません`);
  if (def.in.length === 0 || def.out.length === 0) {
    return rejected('入力・出力ポートが両方ある定義だけを配置できます');
  }
  if (!host.main && hasCircularDependency(project, host.id, defName)) {
    return rejected('循環参照になるため配置できません');
  }

  const body = resolveCircuitInput(project, host);
  const outKeys = ports.out.map(([x, y]) => posKey(x, y));

  // #4 出力ポートへの入力ワイヤ（module-output-has-incoming-wires）
  const wireDsts = new Set(body.wires.map((w) => posKey(w.d[0], w.d[1])));
  for (const [i, key] of outKeys.entries()) {
    if (wireDsts.has(key)) {
      return rejected(
        `出力ポート ${i} ${formatPos(ports.out[i])} にワイヤが入っています`,
        [toPos(ports.out[i])]
      );
    }
  }

  // #5 ほかのモジュールの出力との重複（duplicate-module-output）
  const otherOutputs = new Map<string, string>();
  (body.modules ?? []).forEach((m, index) => {
    if (index === options?.ignoreModuleIndex) return;
    for (const [x, y] of m.out) otherOutputs.set(posKey(x, y), m.name ?? m.def);
  });
  for (const [i, key] of outKeys.entries()) {
    const other = otherOutputs.get(key);
    if (other !== undefined) {
      return rejected(
        `出力ポート ${i} ${formatPos(ports.out[i])} は ${other} の出力と重なっています`,
        [toPos(ports.out[i])]
      );
    }
  }

  // #6 入力コンポーネント（generator・ボタン・rand_in・clock）の target（module-output-is-input-target）
  const inputTargets = inputTargetKeys(body);
  for (const [i, key] of outKeys.entries()) {
    if (inputTargets.has(key)) {
      return rejected(
        `出力ポート ${i} ${formatPos(ports.out[i])} は入力コンポーネントの出力先です`,
        [toPos(ports.out[i])]
      );
    }
  }

  // cell_color3_light の右下のマス（color-light-blank-occupied）。
  // バグ修正: 右下のマスはセルではないので、旧実装ではどのポートの判定にも掛からず置けた。ポートが乗れば拒否する
  const blank = color3BlankKeys(body);
  const onBlank = [...ports.in, ...ports.out].find(([x, y]) =>
    blank.has(posKey(x, y))
  );
  if (onBlank) return rejected(COLOR3_BLANK_ERROR, [toPos(onBlank)]);

  // #7・#8 定義の中では帯の中に置く（sub-cell-outside-band）。
  // 中のモジュールの入力を定義の入力に、出力を定義の出力にする重なり（同じ向き）だけは帯の外でも許可する
  if (!host.main) {
    const hostDef = getDef(project, host.id);
    if (hostDef) {
      const band = bandOf(hostDef);
      const hostIn = new Set(hostDef.in.map(([x, y]) => posKey(x, y)));
      const hostOut = new Set(hostDef.out.map(([x, y]) => posKey(x, y)));
      const check = (
        list: [number, number][],
        sameSide: Set<string>,
        label: string
      ): PlacementCheck | null => {
        for (const [i, p] of list.entries()) {
          if (sameSide.has(posKey(p[0], p[1]))) continue;
          if (isInsideBand(band, toPos(p))) continue;
          return rejected(`${label} ${i} ${formatPos(p)} が帯の外です`, [
            toPos(p),
          ]);
        }
        return null;
      };
      const inError = check(ports.in, hostIn, '入力ポート');
      if (inError) return inError;
      const outError = check(ports.out, hostOut, '出力ポート');
      if (outError) return outError;
    }
  }

  return { ok: true };
}

/** モジュールを回路に追加する。name を先頭に置き、値が undefined のキーを作らない */
export function addModule(
  circuitInput: CircuitJson,
  defName: string,
  ports: ModulePorts,
  name?: string
): CircuitJson {
  const newModule: ModuleJson = {
    ...(name !== undefined && { name }),
    def: defName,
    in: ports.in,
    out: ports.out,
  };
  return {
    ...circuitInput,
    modules: [...(circuitInput.modules ?? []), newModule],
  };
}

// ===== 置いたモジュールの操作（移動・形の変更・削除・名前の変更） =====

/**
 * index のモジュールのポートセルのうち、ほかのものと共有しているセルの集合（posKey）。
 * 共有の相手: ほかのモジュールのポート、コンポーネントが作るセル（componentCells。cell_color3_light は 3 端子）、
 * host が定義ならその定義のポート（in / out）と、定義の components が作るセル。
 * 回路の本体には定義の in / out が含まれないので、project と host を受け取る
 */
export function sharedCellsOf(
  project: CircuitJson,
  host: CircuitRef,
  index: number
): Set<string> {
  const body = resolveCircuitInput(project, host);
  const m = body.modules?.[index];
  if (!m) return new Set();
  const others = componentCellKeys(body);
  (body.modules ?? []).forEach((other, i) => {
    if (i === index) return;
    for (const [x, y] of [...other.in, ...other.out]) others.add(posKey(x, y));
  });
  if (!host.main) {
    const def = getDef(project, host.id);
    for (const [x, y] of [...(def?.in ?? []), ...(def?.out ?? [])]) {
      others.add(posKey(x, y));
    }
  }
  const shared = new Set<string>();
  for (const [x, y] of [...m.in, ...m.out]) {
    const key = posKey(x, y);
    if (others.has(key)) shared.add(key);
  }
  return shared;
}

/**
 * index のモジュールのポートを next にしたときの本体。ポートセルにつながるワイヤの端点は、
 * そのセルが共有セルでなければ、同じ添字の新しいポートへ追従させる（共有相手とのつながりを保つため、共有セルは動かさない）。
 * 箱の中にある親回路のセルは動かない（モジュールのものではないため）
 */
function followModulePorts(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  next: ModulePorts
): { body: CircuitJson; module: ModuleJson } | null {
  const body = resolveCircuitInput(project, host);
  const modules = body.modules ?? [];
  const m = modules[index];
  if (!m) return null;
  const shared = sharedCellsOf(project, host, index);
  const moveMap = new Map<string, [number, number]>();
  const addMoves = (from: [number, number][], to: [number, number][]) => {
    from.forEach(([x, y], i) => {
      const key = posKey(x, y);
      if (i < to.length && !shared.has(key)) moveMap.set(key, to[i]);
    });
  };
  addMoves(m.in, next.in);
  addMoves(m.out, next.out);
  const move = (p: [number, number]): [number, number] =>
    moveMap.get(posKey(p[0], p[1])) ?? p;
  const module: ModuleJson = { ...m, in: next.in, out: next.out };
  return {
    module,
    body: {
      ...body,
      wires: body.wires.map((w) =>
        moveMap.size === 0 ? w : { ...w, s: move(w.s), d: move(w.d) }
      ),
      modules: modules.map((other, i) => (i === index ? module : other)),
    },
  };
}

/**
 * 移動・形の変更の可否。validateModulePlacement（自分を除外）に、ワイヤの追従で生じる自己ループ・重複ワイヤの検査を加える。
 * 先にワイヤを追従させた本体（自分自身を除く）で検査する。移動前の本体で検査すると、幅 1 のモジュールを左へ 1 動かしたとき、
 * 新しい出力ポートが旧い入力ポート（ワイヤが入っている）と重なり、追従後には問題のない移動を誤って拒否するため
 */
export function checkModuleEdit(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  next: ModulePorts
): PlacementCheck {
  const followed = followModulePorts(project, host, index, next);
  if (!followed) return rejected('モジュールがありません');
  const without: CircuitJson = {
    ...followed.body,
    modules: (followed.body.modules ?? []).filter((_, i) => i !== index),
  };
  const check = validateModulePlacement(
    applyCircuitInput(project, host, without),
    host,
    followed.module.def,
    next
  );
  if (!check.ok) return check;

  const seen = new Set<string>();
  for (const w of followed.body.wires) {
    if (w.s[0] === w.d[0] && w.s[1] === w.d[1]) {
      return rejected(
        `ワイヤの追従で ${formatPos(w.s)} に自分自身へのワイヤができます`,
        [toPos(w.s)]
      );
    }
    const key = `${posKey(w.s[0], w.s[1])}>${posKey(w.d[0], w.d[1])}`;
    if (seen.has(key)) {
      return rejected(
        `ワイヤの追従で ${formatPos(w.s)} → ${formatPos(w.d)} のワイヤが重複します`,
        [toPos(w.s), toPos(w.d)]
      );
    }
    seen.add(key);
  }
  return { ok: true };
}

/** index のモジュールのポートを next にする（ワイヤは followModulePorts の規則で追従する）。検査はしない */
function applyModulePorts(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  next: ModulePorts
): CircuitJson {
  const followed = followModulePorts(project, host, index, next);
  return followed ? applyCircuitInput(project, host, followed.body) : project;
}

function shiftColumn(
  column: [number, number][],
  delta: Pos
): [number, number][] {
  return column.map(([x, y]): [number, number] => [x + delta.x, y + delta.y]);
}

/** モジュール m を delta だけ動かしたポート */
export function movedPorts(m: ModuleJson, delta: Pos): ModulePorts {
  return { in: shiftColumn(m.in, delta), out: shiftColumn(m.out, delta) };
}

/**
 * index のモジュールを delta だけ動かす。ポートセルにつながるワイヤの端点は、
 * そのセルが共有セル（sharedCellsOf が返す集合）でなければ追従させる
 */
export function moveModule(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  delta: Pos
): CircuitJson {
  const m = resolveCircuitInput(project, host).modules?.[index];
  if (!m) return project;
  return applyModulePorts(project, host, index, movedPorts(m, delta));
}

/** 形を layout にしたポート（ポート数はモジュールの今の数のまま） */
export function reshapedPorts(
  m: ModuleJson,
  layout: ModuleLayout
): ModulePorts {
  return portsFromLayout(m, layout);
}

/** index のモジュールの形を layout にする。入力列・出力列のポートセルのワイヤは、移動と同じ規則で追従する */
export function reshapeModule(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  layout: ModuleLayout
): CircuitJson {
  const m = resolveCircuitInput(project, host).modules?.[index];
  if (!m) return project;
  return applyModulePorts(project, host, index, reshapedPorts(m, layout));
}

/** index のモジュールを取り除く。withWires なら、共有していないポートセルにつながるワイヤも消す */
export function removeModule(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  options?: { withWires?: boolean }
): CircuitJson {
  const body = resolveCircuitInput(project, host);
  const modules = body.modules ?? [];
  const m = modules[index];
  if (!m) return project;
  let wires = body.wires;
  if (options?.withWires) {
    const shared = sharedCellsOf(project, host, index);
    const own = new Set(
      [...m.in, ...m.out]
        .map(([x, y]) => posKey(x, y))
        .filter((key) => !shared.has(key))
    );
    wires = wires.filter(
      (w) =>
        !own.has(posKey(w.s[0], w.s[1])) && !own.has(posKey(w.d[0], w.d[1]))
    );
  }
  return applyCircuitInput(project, host, {
    ...body,
    wires,
    modules: modules.filter((_, i) => i !== index),
  });
}

/**
 * index のモジュールのインスタンス名を name にする（null なら名前を消す）。検査はしない（validateInstanceName）。
 * どの本体のモジュールでも、そのモジュールを通るインスタンスパスの参照（Main の tester・コンソール）を書き換える。
 * 名前を消す改名では書き換えず、壊れた参照は問題（instance-not-found）として表示する
 */
export function renameModule(
  project: CircuitJson,
  host: CircuitRef,
  index: number,
  name: string | null
): CircuitJson {
  const body = resolveCircuitInput(project, host);
  const modules = body.modules ?? [];
  const m = modules[index];
  if (!m) return project;
  const renamed: ModuleJson = { ...m };
  if (name === null) delete renamed.name;
  else renamed.name = name;
  const next = applyCircuitInput(project, host, {
    ...body,
    modules: modules.map((other, i) => (i === index ? renamed : other)),
  });
  // 参照（Main の tester・コンソール）も同じ 1 回の書き込みで追従させる（パスだけが新しい瞬間を作らない）。
  // 名前を消す改名（name === null）では書き換えず、参照は宙に浮く（問題として表示する）
  const old = m.name;
  if (old === undefined || name === null || name === '' || name === old) {
    return next;
  }
  return renameInstanceReferences(next, project, host, old, name);
}

/**
 * モジュールの改名に、インスタンスパスの参照（Main の tester の instance、
 * コンソールのボタン・ライト（ボタンの light を含む）の instance）を追従させる。
 * before は改名前の project（パスをたどるのに古い名前が要る）。宙に浮いた参照・関係のないパスは変えない
 *
 * バグ修正（I-4）: 以前は tester だけを、host が Main のときに限り、パスの先頭の前方一致（old / old/...）で
 * 書き換えていた。そのため定義の中のモジュール（パスの 2 段目以降）を改名すると tester の instance が宙に浮き、
 * core が instance-not-found を出した。tester もコンソールと同じ renameInstanceInPath でパスをたどり、
 * 改名した本体を通る段を書き換える（host が Main でなくても追従する）
 */
function renameInstanceReferences(
  project: CircuitJson,
  before: CircuitJson,
  host: CircuitRef,
  oldName: string,
  newName: string
): CircuitJson {
  const rename = (instance: string | undefined): string | undefined => {
    if (!instance) return undefined;
    const path = parseInstancePath(instance);
    if (path === null) return undefined;
    return renameInstanceInPath(path, before, host, oldName, newName)?.join(
      '/'
    );
  };
  return mapConsoles(renameTesterInstances(project, rename), (layout) => {
    let changed = false;
    const components = (layout.components ?? []).map(
      (c): ConsoleComponentJson => {
        if (c.type === 'window') return c;
        let next = c;
        const instance = rename(c.instance);
        if (instance !== undefined) next = { ...next, instance };
        if (next.type === 'button' && next.light) {
          const lightInstance = rename(next.light.instance);
          if (lightInstance !== undefined) {
            next = {
              ...next,
              light: { ...next.light, instance: lightInstance },
            };
          }
        }
        if (next !== c) changed = true;
        return next;
      }
    );
    return changed ? { ...layout, components } : layout;
  });
}

/**
 * Main の tester の instance を rename で写す。どれも変わらなければ project のまま。
 * tester はルート（Main）の components にしか置けないので、project.components を直接読む
 */
function renameTesterInstances(
  project: CircuitJson,
  rename: (instance: string | undefined) => string | undefined
): CircuitJson {
  const components = project.components;
  if (!components) return project;
  let changed = false;
  const next = components.map((c) => {
    if (c.type !== 'tester') return c;
    const instance = rename(c.instance);
    if (instance === undefined) return c;
    changed = true;
    return { ...c, instance };
  });
  return changed ? { ...project, components: next } : project;
}
