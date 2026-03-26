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

  // mount 時および circuitInput 変更時にシミュレータを再生成する
  // バグ修正: 以前は useEffect([], []) で初回マウント時にのみシミュレータを生成していたため、
  // Wire 追加などで circuitInput が変わっても古いシミュレータが使われ続けていた。
  // circuitInput を依存配列に含めることで回路変更時にシミュレータを再生成する。
  useEffect(() => {
    circuitInputRef.current = circuitInput;

    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    const sim = factoryRef.current.create(circuitInput);
    simulatorRef.current = sim;
    setCellStates(toCellStateMap(sim.getState()));
    setCurrentTick(sim.currentTick);
    setStatus('stopped');

    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      sim.free();
    };
  }, [circuitInput]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = useCallback(() => {
    if (simulatorRef.current === null) return;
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
    setStatus('stopped');
  }, []);

  return { status, currentTick, cellStates, start, pause, reset };
}
