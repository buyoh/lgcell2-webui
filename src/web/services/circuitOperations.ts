import type { CircuitJson, ModuleJson, WireJson } from 'lgcell2-core';
import type {
  CircuitRef,
  ClipboardData,
  Pos,
  WireKind,
} from '../types/circuit';
import { posKey } from '../utils/gridGeometry';
import { getDef, hasCircularDependency } from '../utils/circuitDefs';
import { resolveCircuitInput } from '../utils/circuitResolver';
import {
  bandOf,
  isInsideBand,
  toPos,
  type ModulePorts,
} from '../utils/module-geometry';
import { componentTargetKeys, inputTargetKeys } from './ui-part-operations';

export type { ClipboardData };

/** ペースト操作の結果 */
export type PasteResult =
  | { success: true; circuitInput: CircuitJson }
  | { success: false; conflictingCells: Pos[] };

/** Wire を追加する。同一 src/dst/kind が既に存在する場合は null を返す。 */
export function addWire(
  circuitInput: CircuitJson,
  src: Pos,
  dst: Pos,
  kind: 'positive' | 'negative'
): CircuitJson | null {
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

/**
 * ワイヤの追加の検証。dst が入力コンポーネント（generator・ボタン）の target ならエラーを返す。
 * ボタンを置いた後でワイヤを入れると、core がシミュレータの生成を拒否する（input-target-has-incoming-wires）ため
 */
export function validateWireAddition(
  circuitInput: CircuitJson,
  dst: Pos
): string | null {
  if (inputTargetKeys(circuitInput).has(posKey(dst.x, dst.y))) {
    return 'ボタン・ジェネレータのセルにはワイヤを入力できません';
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
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): WireJson[] {
  const selectedSet = new Set(selectedCells.map((c) => posKey(c.x, c.y)));
  return circuitInput.wires.filter(
    (w) =>
      selectedSet.has(posKey(w.src[0], w.src[1])) &&
      selectedSet.has(posKey(w.dst[0], w.dst[1]))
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
      selectedSet.has(posKey(w.src[0], w.src[1])) ||
      selectedSet.has(posKey(w.dst[0], w.dst[1]))
  );
}

/** 選択セルとワイヤからクリップボードデータを生成する。 */
export function copySelection(
  circuitInput: CircuitJson,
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
  circuitInput: CircuitJson,
  clipboard: ClipboardData,
  targetPos: Pos
): PasteResult {
  // 既存セルの集合を構築。貼り付けたワイヤが UI パーツ・入出力コンポーネントのセルに入らないよう、target も含める
  const existingCells = componentTargetKeys(circuitInput);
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
  const newWires: WireJson[] = clipboard.wires.map((w) => ({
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
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): CircuitJson | null {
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
  circuitInput: CircuitJson,
  selectedCells: Pos[]
): CircuitJson | null {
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
  const wireDsts = new Set(body.wires.map((w) => posKey(w.dst[0], w.dst[1])));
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

  // #6 入力コンポーネント（generator・ボタン）の target（module-output-is-input-target）
  const inputTargets = inputTargetKeys(body);
  for (const [i, key] of outKeys.entries()) {
    if (inputTargets.has(key)) {
      return rejected(
        `出力ポート ${i} ${formatPos(ports.out[i])} は入力コンポーネントの出力先です`,
        [toPos(ports.out[i])]
      );
    }
  }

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

/**
 * モジュールを回路に追加する。旧スキーマ（v1）の type / sub_circuit / input / output は core に拒否される。
 * name を先頭に置き、値が undefined のキーを作らない
 */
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
