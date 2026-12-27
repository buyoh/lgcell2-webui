import type { CircuitJson } from 'lgcell2-core';
import type {
  CellStateMap,
  CircuitPanelState,
  ConsolePanelState,
  PanelState,
} from '../types/circuit';
import type { ConsoleTarget } from '../types/console';
import { getDef } from '../utils/circuitDefs';
import { resolveInstancePath } from '../utils/circuitResolver';
import { color3TerminalCells } from '../utils/color3-light';
import { getConsole } from '../utils/console-store';
import { resolveTarget } from '../utils/console-targets';
import { posKey } from '../utils/gridGeometry';
import { toSimulatorError, type ISimulator } from './simulationService';
import { componentCells } from './ui-part-operations';

/*
 * パネル（タブ）ごとの表示値の計算。useSimulation はシミュレータの寿命・タイマー・ボタンだけを持ち、
 * 値の求め方はここに置く（純粋な関数。シミュレータは引数で受け取る）
 */

/** インスタンスタブの値を求められなかった理由（シミュレータの答え） */
export type InstanceError = 'stale';

/** 回路のパネルの表示値 */
export interface CircuitPanelValues {
  kind: 'circuit';
  cells: CellStateMap;
  instanceError: InstanceError | null;
}

/** コンソールのパネルの表示値 */
export interface ConsolePanelValues {
  kind: 'console';
  /**
   * ボタン・ライト（ボタンの light を含む）の参照先のセルの値。キーは cellRefKey(instance, x, y)。
   * 値を読めなかったセル（シミュレータが知らないインスタンス・セルがない）は入れない
   */
  cells: Map<string, boolean>;
  /** ウィンドウに描くルートのセルの値（ルートのセルの値をそのまま共有する） */
  rootCells: CellStateMap;
}

export type PanelValues = CircuitPanelValues | ConsolePanelValues;

/**
 * コンソールが読むセルのキー。`${instance}|${x},${y}`（instance に '|' は現れない前提をここに閉じ込める）。
 * ボタンの識別（buttonKey）と同じ形の文字列だが、セルとボタンは意味が違うので別の関数にする
 */
export function cellRefKey(instance: string, x: number, y: number): string {
  return `${instance}|${x},${y}`;
}

/** 参照先のうち、表示に使うセル。cell_color3_light は R・G・B の 3 端子、ほかは target の 1 セル */
export function targetCells(target: ConsoleTarget): [number, number][] {
  const [x, y] = target.target;
  return target.kind === 'cell_color3_light'
    ? color3TerminalCells(x, y)
    : [[x, y]];
}

const EMPTY: CellStateMap = new Map();

/**
 * 定義の本体のセル（ワイヤの端点・定義のポート・中のモジュールのポート・コンポーネントが作るセル）。
 *
 * バグ修正: 旧実装はコンポーネントの target だけを足していたので、cell_color3_light の G・B の端子の値を
 * インスタンスタブで読まなかった。コンポーネントが作るセルを componentCells（描画と同じ規則）で求める
 */
function defBodyCells(
  project: CircuitJson,
  defName: string
): [number, number][] {
  const def = getDef(project, defName);
  if (!def) return [];
  const cells = new Map<string, [number, number]>();
  const add = (p: [number, number]) => cells.set(posKey(p[0], p[1]), p);
  for (const w of def.wires) {
    add(w.s);
    add(w.d);
  }
  [...def.in, ...def.out].forEach(add);
  for (const m of def.modules ?? []) [...m.in, ...m.out].forEach(add);
  for (const c of def.components ?? []) componentCells(c).forEach(add);
  return [...cells.values()];
}

function isUnknownInstance(e: unknown): boolean {
  return toSimulatorError(e).code === 'unknown-instance';
}

/**
 * 回路のパネルの表示値。
 * - Main の編集タブ: ルートのセルの値
 * - 定義の編集タブ: なし（その定義は複数の場所で使われうるので、値が決まらない）
 * - インスタンスタブ: getInstanceCell で、定義の本体のセルごとに求める。
 *   シミュレータは開始時点の回路を持ち続けるので、まず project でパスを解決し、解決できなければ値なしにする
 */
function circuitPanelValues(
  panel: CircuitPanelState,
  simulator: ISimulator,
  rootCellMap: CellStateMap,
  project: CircuitJson
): CircuitPanelValues {
  const path = panel.instancePath;
  if (!path) {
    return {
      kind: 'circuit',
      cells: panel.circuitRef.main ? rootCellMap : EMPTY,
      instanceError: null,
    };
  }
  const defName = resolveInstancePath(project, path);
  // パスが別の定義のモジュールを指すようになった（削除して同じ名前で別の定義を置いた）場合も、見つからないとして扱う
  if (
    defName === null ||
    panel.circuitRef.main ||
    defName !== panel.circuitRef.id
  ) {
    return { kind: 'circuit', cells: EMPTY, instanceError: null };
  }
  const pathString = path.join('/');
  const cells: CellStateMap = new Map();
  try {
    for (const [x, y] of defBodyCells(project, defName)) {
      const value = simulator.getInstanceCell(pathString, x, y);
      if (value !== undefined) cells.set(posKey(x, y), value);
    }
  } catch (e) {
    // 開始後に追加・改名したインスタンス。ほかのエラーは不具合として表に出す
    if (isUnknownInstance(e)) {
      return { kind: 'circuit', cells: EMPTY, instanceError: 'stale' };
    }
    throw e;
  }
  return { kind: 'circuit', cells, instanceError: null };
}

/**
 * コンソールのパネルの表示値。部品ごとに参照先（resolveTarget）を解決し、その表示に使うセルを読む。
 * ルートのセルはルートのセルの値から引き（getInstanceCell を呼ばない）、インスタンスのセルは getInstanceCell で読む。
 * 宙に浮いた参照は読まない。シミュレータが知らないインスタンス（開始後に追加・改名した）は、そのセルを入れない
 */
function consolePanelValues(
  panel: ConsolePanelState,
  simulator: ISimulator,
  rootCellMap: CellStateMap,
  project: CircuitJson
): ConsolePanelValues {
  const cells = new Map<string, boolean>();
  const layout = getConsole(project, panel.consoleRef);
  const read = (target: ConsoleTarget) => {
    for (const [x, y] of targetCells(target)) {
      const key = cellRefKey(target.instance, x, y);
      if (cells.has(key)) continue;
      let value: boolean | undefined;
      if (target.instance === '') {
        value = rootCellMap.get(posKey(x, y));
      } else {
        try {
          value = simulator.getInstanceCell(target.instance, x, y);
        } catch (e) {
          if (isUnknownInstance(e)) return;
          throw e;
        }
      }
      if (value !== undefined) cells.set(key, value);
    }
  };
  for (const c of layout?.components ?? []) {
    if (c.type === 'window') continue;
    const role = c.type === 'button' ? 'button' : 'light';
    const resolved = resolveTarget(project, role, c.instance ?? '', c.target);
    if (resolved.ok) read(resolved.target);
    if (c.type === 'button' && c.light) {
      const light = resolveTarget(
        project,
        'light',
        c.light.instance ?? '',
        c.light.target
      );
      if (light.ok) read(light.target);
    }
  }
  return { kind: 'console', cells, rootCells: rootCellMap };
}

/**
 * パネルの表示値。rootCellMap はルートのセルの値で、tick ごとに 1 回だけ作り全パネルで共有する
 */
export function panelValues(
  panel: PanelState,
  simulator: ISimulator,
  rootCellMap: CellStateMap,
  project: CircuitJson
): PanelValues {
  return panel.kind === 'circuit'
    ? circuitPanelValues(panel, simulator, rootCellMap, project)
    : consolePanelValues(panel, simulator, rootCellMap, project);
}
