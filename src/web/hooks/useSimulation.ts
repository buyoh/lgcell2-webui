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

  // render ごとに最新の circuitInput を ref に同期する
  circuitInputRef.current = circuitInput;

  useEffect(() => {
    // mount 時のみシミュレータを初期生成する
    const sim = factoryRef.current.create(circuitInputRef.current);
    simulatorRef.current = sim;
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

    // stopped 状態からの開始時は最新の circuitInput でシミュレータを再生成する
    // 修正: 以前は circuitInput 変更時に再生成していたが、start() 呼び出し時に生成するよう変更。
    // pause からの再開（paused → running）の場合は既存のシミュレータを引き続き使用する。
    if (statusRef.current === 'stopped') {
      if (simulatorRef.current !== null) {
        simulatorRef.current.free();
      }
      const sim = factoryRef.current.create(circuitInputRef.current);
      simulatorRef.current = sim;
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
    setCurrentTick(sim.currentTick);
    setCellStates(toCellStateMap(sim.getState()));
    statusRef.current = 'stopped';
    setStatus('stopped');
  }, []);

  return { status, currentTick, cellStates, start, pause, reset };
}
