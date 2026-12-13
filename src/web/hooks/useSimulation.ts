import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'jotai';
import type { CircuitJson, WasmCellState } from 'lgcell2-core';
import {
  toCellStateMap,
  toSimulatorError,
  type ISimulator,
  type ISimulatorFactory,
  type SimulatorError,
} from '../services/simulationService';
import type {
  ButtonStateMap,
  CellStateMap,
  PanelId,
  PanelState,
  Pos,
  SimulationStatus,
} from '../types/circuit';
import { atom } from 'jotai';
import { panelsAtom } from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { getDef } from '../utils/circuitDefs';
import {
  resolveInstancePath,
  resolveSimulationInput,
} from '../utils/circuitResolver';
import { posKey } from '../utils/gridGeometry';

export const TICK_INTERVAL_MS = 200;

/** インスタンスタブの値を求められなかった理由（シミュレータの答え） */
export type InstanceError = 'stale';

/** パネルごとの表示値 */
interface PanelValues {
  cells: CellStateMap;
  instanceError: InstanceError | null;
}

export interface UseSimulationReturn {
  status: SimulationStatus;
  currentTick: number;
  getCellStates: (panelId: PanelId) => CellStateMap;
  /**
   * インスタンスタブの値を求められなかった理由。project では有効なパスを、シミュレータが知らない
   * （開始後に追加・改名した）とき 'stale'
   */
  getInstanceError: (panelId: PanelId) => InstanceError | null;
  /** 開始する。シミュレータを作れなければ開始せず、理由を返す */
  start: () => SimulatorError | null;
  /** シミュレータが持つ、ルートのボタン（現在の値）。停止中は空 */
  buttonStates: ButtonStateMap;
  /** ボタンを押す。シミュレータが pos のボタンを持たなければ何もしない */
  pressButton: (pos: Pos) => void;
  /** ボタンを離す（push だけが意味を持つ）。冪等 */
  releaseButton: (pos: Pos) => void;
  pause: () => void;
  reset: () => void;
}

const EMPTY: CellStateMap = new Map();

/** タブの構成（ID・回路・パス）。ビューポート・セルサイズの変更では値が変わらない（文字列の比較） */
const panelStructureAtom = atom((get) =>
  get(panelsAtom)
    .map((p) => JSON.stringify([p.id, p.circuitRef, p.instancePath ?? null]))
    .join('\n')
);
const NO_BUTTONS: ButtonStateMap = new Map();

/**
 * シミュレータが持つルートのボタン（instance が空）。値の正本は core なので、ここから作り直す表示用のキャッシュ。
 * インスタンスの中のボタンは、本タスク（Main 回路への配置）では扱わない
 */
function rootButtons(simulator: ISimulator): ButtonStateMap {
  const map: ButtonStateMap = new Map();
  for (const b of simulator.getInteractiveInputs()) {
    if (b.instance !== '') continue;
    map.set(posKey(b.x, b.y), { kind: b.kind, value: b.value });
  }
  return map;
}

/** 定義の本体のセル（ワイヤの端点・定義のポート・中のモジュールのポート・コンポーネントの target） */
function defBodyCells(
  project: CircuitJson,
  defName: string
): [number, number][] {
  const def = getDef(project, defName);
  if (!def) return [];
  const cells = new Map<string, [number, number]>();
  const add = (p: [number, number]) => cells.set(posKey(p[0], p[1]), p);
  for (const w of def.wires) {
    add(w.src);
    add(w.dst);
  }
  [...def.in, ...def.out].forEach(add);
  for (const m of def.modules ?? []) [...m.in, ...m.out].forEach(add);
  for (const c of def.components ?? []) add(c.target);
  return [...cells.values()];
}

function isUnknownInstance(e: unknown): boolean {
  return toSimulatorError(e).code === 'unknown-instance';
}

/**
 * パネルの表示値。
 * - Main の編集タブ: ルートのセルの値
 * - 定義の編集タブ: なし（その定義は複数の場所で使われうるので、値が決まらない）
 * - インスタンスタブ: getInstanceCell で、定義の本体のセルごとに求める。
 *   シミュレータは開始時点の回路を持ち続けるので、まず project でパスを解決し、解決できなければ値なしにする
 */
function panelValues(
  panel: PanelState,
  simulator: ISimulator,
  rootCells: WasmCellState[],
  project: CircuitJson
): PanelValues {
  const path = panel.instancePath;
  if (!path) {
    return {
      cells: panel.circuitRef.main ? toCellStateMap(rootCells) : EMPTY,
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
    return { cells: EMPTY, instanceError: null };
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
    if (isUnknownInstance(e)) return { cells: EMPTY, instanceError: 'stale' };
    throw e;
  }
  return { cells, instanceError: null };
}

/**
 * Main 回路を 1 つのシミュレータで動かすフック。どのタブを見ていても実行でき、タブの有無と無関係。
 * 実行中・一時停止中にプロジェクトを編集しても、シミュレータは作り直さない（開始時点の回路を持ち続ける）
 */
export function useSimulation(
  simulatorFactory: ISimulatorFactory
): UseSimulationReturn {
  const store = useStore();
  const [status, setStatus] = useState<SimulationStatus>('stopped');
  const [currentTick, setCurrentTick] = useState(0);
  const [valuesMap, setValuesMap] = useState<Map<PanelId, PanelValues>>(
    new Map()
  );

  const simulatorRef = useRef<ISimulator | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const factoryRef = useRef(simulatorFactory);
  const statusRef = useRef<SimulationStatus>('stopped');
  const [buttonStates, setButtonStates] = useState<ButtonStateMap>(NO_BUTTONS);
  /** push ボタンを押した時点の tick（キーは posKey）。描画に使わないので ref に持つ */
  const pressedAtRef = useRef<Map<string, bigint>>(new Map());
  /** 次の tick の後に離す push ボタン（押してから tick が進まないうちに離されたもの） */
  const pendingReleaseRef = useRef<Set<string>>(new Set());

  const clearButtonRefs = useCallback(() => {
    pressedAtRef.current = new Map();
    pendingReleaseRef.current = new Set();
  }, []);

  const freeSimulator = useCallback(() => {
    simulatorRef.current?.free();
    simulatorRef.current = null;
  }, []);

  /** 開いているタブ全部の値をまとめて求める */
  const refreshValues = useCallback(
    (rootCells: WasmCellState[]) => {
      const simulator = simulatorRef.current;
      if (!simulator) return;
      const project = store.get(projectAtom);
      const next = new Map<PanelId, PanelValues>();
      for (const panel of store.get(panelsAtom)) {
        next.set(panel.id, panelValues(panel, simulator, rootCells, project));
      }
      setValuesMap(next);
    },
    [store]
  );

  // タブを開いた・閉じた・パスが変わったとき、プロジェクトを編集したときも、今の tick の値を出す（tick を待たない）。
  // バグ修正: 以前は panelsAtom だけを購読していた。一時停止中にモジュールを改名・削除すると、
  // インスタンスタブの値と stale の判定が古いまま残っていた。プロジェクトも購読する。
  // panelsAtom はパン・ズームでも変わるので、タブの構成（panelStructureAtom）だけを購読する
  useEffect(() => {
    const refresh = () => {
      const simulator = simulatorRef.current;
      if (simulator) refreshValues(simulator.getState());
    };
    const unsubPanels = store.sub(panelStructureAtom, refresh);
    const unsubProject = store.sub(projectAtom, refresh);
    return () => {
      unsubPanels();
      unsubProject();
    };
  }, [store, refreshValues]);

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      freeSimulator();
    };
  }, [freeSimulator]);

  const start = useCallback((): SimulatorError | null => {
    if (intervalRef.current !== null) return null; // 既に running

    if (statusRef.current === 'stopped') {
      freeSimulator();
      const result = factoryRef.current.create(
        resolveSimulationInput(store.get(projectAtom))
      );
      if (!result.ok) return result.error;
      simulatorRef.current = result.simulator;
      clearButtonRefs();
      refreshValues(result.simulator.getState());
      setButtonStates(rootButtons(result.simulator));
      setCurrentTick(0);
    }

    statusRef.current = 'running';
    setStatus('running');
    intervalRef.current = setInterval(() => {
      const simulator = simulatorRef.current;
      if (!simulator) return;
      const result = simulator.run(1n);
      // 押下はちょうど 1 tick 反映された。離す予約を処理する
      for (const key of pendingReleaseRef.current) {
        const [x, y] = key.split(',').map(Number);
        simulator.setInteractiveInput('', x, y, false);
        pressedAtRef.current.delete(key);
      }
      pendingReleaseRef.current = new Set();
      // 表示用に number にする（2^53 tick に達することは想定しない）
      setCurrentTick(Number(result.tick));
      refreshValues(result.cells);
      setButtonStates(rootButtons(simulator));
    }, TICK_INTERVAL_MS);
    return null;
  }, [store, freeSimulator, refreshValues, clearButtonRefs]);

  const pause = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);

  const reset = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    freeSimulator();
    clearButtonRefs();
    setValuesMap(new Map());
    setButtonStates(NO_BUTTONS);
    statusRef.current = 'stopped';
    setStatus('stopped');
    setCurrentTick(0);
  }, [freeSimulator, clearButtonRefs]);

  /**
   * シミュレータが持つ pos のボタン。現在の値・種類は React の状態（buttonStates）ではなくシミュレータから読む
   * （コールバックが古い状態を捕捉していると、toggle の反転を誤るため）。
   * 開始後に追加したボタンはシミュレータにないので、ここで弾く（setInteractiveInput が not-interactive-input を投げない）
   */
  const findButton = useCallback((pos: Pos) => {
    const simulator = simulatorRef.current;
    if (!simulator) return null;
    const button = simulator
      .getInteractiveInputs()
      .find((b) => b.instance === '' && b.x === pos.x && b.y === pos.y);
    return button ? { simulator, button } : null;
  }, []);

  const pressButton = useCallback(
    (pos: Pos) => {
      const found = findButton(pos);
      if (!found) return;
      const { simulator, button } = found;
      const key = posKey(pos.x, pos.y);
      switch (button.kind) {
        case 'toggle_btn':
          simulator.setInteractiveInput('', pos.x, pos.y, !button.value);
          break;
        case 'pulse_btn':
          // core が、書き込んだ tick の後で false に戻す
          simulator.setInteractiveInput('', pos.x, pos.y, true);
          break;
        case 'push_btn':
          // 押す → 離す → 押すを 1 tick の中で行っても、押し続けている間に予約で false にしない
          pendingReleaseRef.current.delete(key);
          pressedAtRef.current.set(key, simulator.currentTick);
          simulator.setInteractiveInput('', pos.x, pos.y, true);
          break;
      }
      setButtonStates(rootButtons(simulator));
    },
    [findButton]
  );

  const releaseButton = useCallback(
    (pos: Pos) => {
      const found = findButton(pos);
      if (!found || found.button.kind !== 'push_btn') return;
      const { simulator } = found;
      const key = posKey(pos.x, pos.y);
      const pressedAt = pressedAtRef.current.get(key);
      // 押していないボタンを離しても何もしない（pointerup と lostpointercapture の両方から来ても 1 回だけ）
      if (pressedAt === undefined) return;
      if (simulator.currentTick > pressedAt) {
        simulator.setInteractiveInput('', pos.x, pos.y, false);
        pressedAtRef.current.delete(key);
        setButtonStates(rootButtons(simulator));
      } else {
        // core は tick の境界でしかボタンの値を見ないので、tick を挟まずに離すと押下が消える。次の tick の後まで遅らせる
        pendingReleaseRef.current.add(key);
      }
    },
    [findButton]
  );

  const getCellStates = useCallback(
    (panelId: PanelId): CellStateMap => valuesMap.get(panelId)?.cells ?? EMPTY,
    [valuesMap]
  );

  const getInstanceError = useCallback(
    (panelId: PanelId): InstanceError | null =>
      valuesMap.get(panelId)?.instanceError ?? null,
    [valuesMap]
  );

  return {
    status,
    currentTick,
    getCellStates,
    getInstanceError,
    start,
    pause,
    reset,
    buttonStates,
    pressButton,
    releaseButton,
  };
}
