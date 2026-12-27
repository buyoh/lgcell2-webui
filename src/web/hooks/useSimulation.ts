import { useCallback, useEffect, useRef, useState } from 'react';
import { atom, useAtom, useStore } from 'jotai';
import type { WasmCellState } from 'lgcell2-core';
import {
  toCellStateMap,
  type ISimulator,
  type ISimulatorFactory,
  type SimulatorError,
} from '../services/simulationService';
import {
  panelValues,
  type ConsolePanelValues,
  type InstanceError,
  type PanelValues,
} from '../services/panel-values';
import {
  performanceClock,
  type MonotonicClock,
} from '../services/monotonic-clock';
import type {
  ButtonRef,
  ButtonStateMap,
  CellStateMap,
  PanelId,
  SimulationStatus,
} from '../types/circuit';
import { buttonKey } from '../types/circuit';
import { panelsAtom } from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { simulationStatusAtom } from '../stores/simulation-atom';
import { resolveSimulationInput } from '../utils/circuitResolver';

export type { InstanceError };

export const TICK_INTERVAL_MS = 200;

export interface UseSimulationReturn {
  status: SimulationStatus;
  currentTick: number;
  /** 回路のパネルの表示値。コンソールのパネル・値がなければ空 */
  getCellStates: (panelId: PanelId) => CellStateMap;
  /**
   * インスタンスタブの値を求められなかった理由。project では有効なパスを、シミュレータが知らない
   * （開始後に追加・改名した）とき 'stale'
   */
  getInstanceError: (panelId: PanelId) => InstanceError | null;
  /** コンソールのパネルの表示値。停止中・回路のパネルなら null */
  getConsoleValues: (panelId: PanelId) => ConsolePanelValues | null;
  /** 開始する。シミュレータを作れなければ開始せず、理由を返す */
  start: () => SimulatorError | null;
  /**
   * シミュレータが持つすべてのボタン（現在の値）。キーは buttonKey(instance, x, y)。停止中は空
   */
  buttonStates: ButtonStateMap;
  /** ボタンを押す。シミュレータがそのボタンを持たなければ何もしない */
  pressButton: (ref: ButtonRef) => void;
  /** ボタンを離す（push だけが意味を持つ）。冪等 */
  releaseButton: (ref: ButtonRef) => void;
  pause: () => void;
  /** 止める（シミュレータを捨て、tick を 0 に戻す）。止めると回路を編集できる */
  stop: () => void;
}

const EMPTY: CellStateMap = new Map();

/**
 * タブの構成（ID・種類・回路・パス・コンソール）。ビューポート・セルサイズ・コンソールのモードの変更では値が変わらない（文字列の比較）
 */
const panelStructureAtom = atom((get) =>
  get(panelsAtom)
    .map((p) =>
      JSON.stringify(
        p.kind === 'circuit'
          ? [p.id, p.kind, p.circuitRef, p.instancePath ?? null]
          : [p.id, p.kind, p.consoleRef]
      )
    )
    .join('\n')
);
const NO_BUTTONS: ButtonStateMap = new Map();

/** シミュレータが持つすべてのボタン。値の正本は core なので、ここから作り直す表示用のキャッシュ */
function allButtons(simulator: ISimulator): ButtonStateMap {
  const map: ButtonStateMap = new Map();
  for (const b of simulator.getInteractiveInputs()) {
    map.set(buttonKey(b.instance, b.x, b.y), { kind: b.kind, value: b.value });
  }
  return map;
}

function keyOf(ref: ButtonRef): string {
  return buttonKey(ref.instance, ref.pos.x, ref.pos.y);
}

/**
 * Main 回路を 1 つのシミュレータで動かすフック。どのタブを見ていても実行でき、タブの有無と無関係。
 * シミュレータは開始時点の回路を持ち続ける。実行中・一時停止中は回路を編集させない（状態は simulationStatusAtom に置き、
 * editLockedAtom で読む）。
 * clock のために、tick の前に前の tick からの実時間（clock で測る）を advanceTime で渡す。一時停止中の時間は渡さない
 */
export function useSimulation(
  simulatorFactory: ISimulatorFactory,
  clock: MonotonicClock = performanceClock
): UseSimulationReturn {
  const store = useStore();
  const [status, setStatus] = useAtom(simulationStatusAtom);
  const [currentTick, setCurrentTick] = useState(0);
  const [valuesMap, setValuesMap] = useState<Map<PanelId, PanelValues>>(
    new Map()
  );

  const simulatorRef = useRef<ISimulator | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const factoryRef = useRef(simulatorFactory);
  const clockRef = useRef(clock);
  /** 前の tick（または開始・再開）の時刻。経過時間の差分の起点 */
  const lastTimeRef = useRef(0);
  const statusRef = useRef<SimulationStatus>('stopped');
  const [buttonStates, setButtonStates] = useState<ButtonStateMap>(NO_BUTTONS);
  /** push ボタンを押した時点の tick（キーは buttonKey）。描画に使わないので ref に持つ */
  const pressedAtRef = useRef<Map<string, bigint>>(new Map());
  /**
   * 次の tick の後に離す push ボタン（押してから tick が進まないうちに離されたもの）。キーは buttonKey。
   * 値にボタンを持つ（キーの文字列からインスタンスパスを戻さないため）
   */
  const pendingReleaseRef = useRef<Map<string, ButtonRef>>(new Map());

  const clearButtonRefs = useCallback(() => {
    pressedAtRef.current = new Map();
    pendingReleaseRef.current = new Map();
  }, []);

  const freeSimulator = useCallback(() => {
    simulatorRef.current?.free();
    simulatorRef.current = null;
  }, []);

  const stopInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  /** 開いているタブ全部の値をまとめて求める。ルートのセルの値は 1 回だけ作り、全パネルで共有する */
  const refreshValues = useCallback(
    (simulator: ISimulator, rootCells: WasmCellState[]) => {
      const project = store.get(projectAtom);
      const rootCellMap = toCellStateMap(rootCells);
      const next = new Map<PanelId, PanelValues>();
      for (const panel of store.get(panelsAtom)) {
        next.set(panel.id, panelValues(panel, simulator, rootCellMap, project));
      }
      setValuesMap(next);
    },
    [store]
  );

  // タブの構成やプロジェクトが変わったら、tick を待たずに今の tick の値を出す。
  // バグ修正: panelsAtom だけを購読していたため、一時停止中にモジュールを改名・削除すると
  // インスタンスタブの値と stale の判定が古いまま残っていた。プロジェクトも購読する。
  // panelsAtom はパン・ズームでも変わるので、タブの構成（panelStructureAtom）だけを購読する
  useEffect(() => {
    const refresh = () => {
      const simulator = simulatorRef.current;
      if (simulator) refreshValues(simulator, simulator.getState());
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
      stopInterval();
      freeSimulator();
      // 外れた後に編集が止まったまま残らないよう、store の状態も戻す
      store.set(simulationStatusAtom, 'stopped');
    };
  }, [stopInterval, freeSimulator, store]);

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
      refreshValues(result.simulator, result.simulator.getState());
      setButtonStates(allButtons(result.simulator));
      setCurrentTick(0);
    }

    statusRef.current = 'running';
    setStatus('running');
    // 停止中からの開始・一時停止からの再開の両方で起点を取り直す（一時停止していた時間は渡さない）
    lastTimeRef.current = clockRef.current.now();
    intervalRef.current = setInterval(() => {
      const simulator = simulatorRef.current!;
      // clock のために、前の tick からの実時間を渡す。時刻が戻った（負の差分）なら 0 にする（負の値は例外になる）
      const now = clockRef.current.now();
      const delta = Math.max(now - lastTimeRef.current, 0);
      lastTimeRef.current = now;
      simulator.advanceTime(delta);
      const result = simulator.run(1n);
      // 押下はちょうど 1 tick 反映された。離す予約を処理する
      for (const [key, ref] of pendingReleaseRef.current) {
        simulator.setInteractiveInput(
          ref.instance,
          ref.pos.x,
          ref.pos.y,
          false
        );
        pressedAtRef.current.delete(key);
      }
      pendingReleaseRef.current = new Map();
      // 表示用に number にする（2^53 tick に達することは想定しない）
      setCurrentTick(Number(result.tick));
      refreshValues(simulator, result.cells);
      setButtonStates(allButtons(simulator));
    }, TICK_INTERVAL_MS);
    return null;
  }, [store, freeSimulator, refreshValues, clearButtonRefs]);

  const pause = useCallback(() => {
    stopInterval();
    statusRef.current = 'paused';
    setStatus('paused');
  }, [stopInterval]);

  const stop = useCallback(() => {
    stopInterval();
    freeSimulator();
    clearButtonRefs();
    setValuesMap(new Map());
    setButtonStates(NO_BUTTONS);
    statusRef.current = 'stopped';
    setStatus('stopped');
    setCurrentTick(0);
  }, [stopInterval, freeSimulator, clearButtonRefs]);

  /**
   * シミュレータが持つ ref のボタン。現在の値・種類は React の状態（buttonStates）ではなくシミュレータから読む
   * （コールバックが古い状態を捕捉していると、toggle の反転を誤るため）。
   * 開始後に追加したボタン・開始後に追加・改名したインスタンスの中のボタンはシミュレータにないので、ここで弾く
   * （setInteractiveInput が not-interactive-input・unknown-instance を投げない）
   */
  const findButton = useCallback((ref: ButtonRef) => {
    const simulator = simulatorRef.current;
    if (!simulator) return null;
    const button = simulator
      .getInteractiveInputs()
      .find(
        (b) =>
          b.instance === ref.instance && b.x === ref.pos.x && b.y === ref.pos.y
      );
    return button ? { simulator, button } : null;
  }, []);

  const pressButton = useCallback(
    (ref: ButtonRef) => {
      const found = findButton(ref);
      if (!found) return;
      const { simulator, button } = found;
      const { instance, pos } = ref;
      const key = keyOf(ref);
      switch (button.kind) {
        case 'toggle_btn':
          simulator.setInteractiveInput(instance, pos.x, pos.y, !button.value);
          break;
        case 'pulse_btn':
          // core が、書き込んだ tick の後で false に戻す
          simulator.setInteractiveInput(instance, pos.x, pos.y, true);
          break;
        case 'push_btn':
          // 押す → 離す → 押すを 1 tick の中で行っても、押し続けている間に予約で false にしない
          pendingReleaseRef.current.delete(key);
          pressedAtRef.current.set(key, simulator.currentTick);
          simulator.setInteractiveInput(instance, pos.x, pos.y, true);
          break;
      }
      setButtonStates(allButtons(simulator));
    },
    [findButton]
  );

  const releaseButton = useCallback(
    (ref: ButtonRef) => {
      const found = findButton(ref);
      if (!found || found.button.kind !== 'push_btn') return;
      const { simulator } = found;
      const key = keyOf(ref);
      const pressedAt = pressedAtRef.current.get(key);
      // 押していないボタンを離しても何もしない（pointerup と lostpointercapture の両方から来ても 1 回だけ）
      if (pressedAt === undefined) return;
      if (simulator.currentTick > pressedAt) {
        simulator.setInteractiveInput(
          ref.instance,
          ref.pos.x,
          ref.pos.y,
          false
        );
        pressedAtRef.current.delete(key);
        setButtonStates(allButtons(simulator));
      } else {
        // core は tick の境界でしかボタンの値を見ないので、tick を挟まずに離すと押下が消える。次の tick の後まで遅らせる
        pendingReleaseRef.current.set(key, ref);
      }
    },
    [findButton]
  );

  const getCellStates = useCallback(
    (panelId: PanelId): CellStateMap => {
      const values = valuesMap.get(panelId);
      return values?.kind === 'circuit' ? values.cells : EMPTY;
    },
    [valuesMap]
  );

  const getInstanceError = useCallback(
    (panelId: PanelId): InstanceError | null => {
      const values = valuesMap.get(panelId);
      return values?.kind === 'circuit' ? values.instanceError : null;
    },
    [valuesMap]
  );

  const getConsoleValues = useCallback(
    (panelId: PanelId): ConsolePanelValues | null => {
      const values = valuesMap.get(panelId);
      return values?.kind === 'console' ? values : null;
    },
    [valuesMap]
  );

  return {
    status,
    currentTick,
    getCellStates,
    getInstanceError,
    getConsoleValues,
    start,
    pause,
    stop,
    buttonStates,
    pressButton,
    releaseButton,
  };
}
