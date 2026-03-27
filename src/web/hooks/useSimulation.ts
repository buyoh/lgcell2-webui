import { useCallback, useEffect, useRef, useState } from 'react';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import {
  toCellStateMap,
  type ISimulator,
  type ISimulatorFactory,
} from '../services/simulationService';
import type { CellStateMap, SimulationStatus } from '../types/circuit';

const TICK_INTERVAL_MS = 200;

export interface UseSimulationReturn {
  status: SimulationStatus;
  currentTick: number;
  cellStates: CellStateMap;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

export function useSimulation(
  circuitInput: WasmCircuitInput,
  simulatorFactory: ISimulatorFactory
): UseSimulationReturn {
  const [status, setStatus] = useState<SimulationStatus>('stopped');
  const [currentTick, setCurrentTick] = useState(0);
  const [cellStates, setCellStates] = useState<CellStateMap>(new Map());

  const simulatorRef = useRef<ISimulator | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // 最新の値を useEffect 依存配列に含めずに参照するための ref
  const circuitInputRef = useRef(circuitInput);
  const factoryRef = useRef(simulatorFactory);
  const statusRef = useRef<SimulationStatus>('stopped');
  // シミュレータ生成時に使用した circuitInput を保持し、変更検知に使用する
  const lastCircuitInputRef = useRef(circuitInput);

  // render ごとに最新の circuitInput を ref に同期する
  circuitInputRef.current = circuitInput;

  useEffect(() => {
    // mount 時のみシミュレータを初期生成する
    const sim = factoryRef.current.create(circuitInputRef.current);
    simulatorRef.current = sim;
    lastCircuitInputRef.current = circuitInputRef.current;
    setCellStates(toCellStateMap(sim.getState()));
    setCurrentTick(sim.currentTick);

    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      sim.free();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = useCallback(() => {
    if (intervalRef.current !== null) return; // 既に running

    // stopped 状態、または paused 状態で回路が変更された場合にシミュレータを再生成する。
    // バグ修正: paused 中に回路を変更して再開すると、古い回路のまま実行されていた。
    // 原因: paused → running 遷移時にシミュレータを再生成していなかったため。
    // 解決策: lastCircuitInputRef で生成時の circuitInput を追跡し、変更があれば再生成する。
    const circuitChanged = circuitInputRef.current !== lastCircuitInputRef.current;
    if (statusRef.current === 'stopped' || (statusRef.current === 'paused' && circuitChanged)) {
      if (simulatorRef.current !== null) {
        simulatorRef.current.free();
      }
      const sim = factoryRef.current.create(circuitInputRef.current);
      simulatorRef.current = sim;
      lastCircuitInputRef.current = circuitInputRef.current;
      setCellStates(toCellStateMap(sim.getState()));
      setCurrentTick(sim.currentTick);
    }

    statusRef.current = 'running';
    setStatus('running');
    intervalRef.current = setInterval(() => {
      if (simulatorRef.current === null) return;
      const result = simulatorRef.current.run(1);
      setCurrentTick(result.tick);
      setCellStates(toCellStateMap(result.cells));
    }, TICK_INTERVAL_MS);
  }, []);

  const pause = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    statusRef.current = 'paused';
    setStatus('paused');
  }, []);

  const reset = useCallback(() => {
    // インターバルを停止
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    // 古いシミュレータを解放
    if (simulatorRef.current !== null) {
      simulatorRef.current.free();
    }
    // 新しいシミュレータを生成
    const sim = factoryRef.current.create(circuitInputRef.current);
    simulatorRef.current = sim;
    lastCircuitInputRef.current = circuitInputRef.current;
    setCurrentTick(sim.currentTick);
    setCellStates(toCellStateMap(sim.getState()));
    statusRef.current = 'stopped';
    setStatus('stopped');
  }, []);

  return { status, currentTick, cellStates, start, pause, reset };
}
