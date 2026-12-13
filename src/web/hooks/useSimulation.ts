import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'jotai';
import {
  toCellStateMap,
  type ISimulator,
  type ISimulatorFactory,
} from '../services/simulationService';
import type { CellStateMap, PanelId, SimulationStatus } from '../types/circuit';
import { panelsAtom } from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { resolveSimulationInput } from '../utils/circuitResolver';

const TICK_INTERVAL_MS = 200;

export interface UseSimulationReturn {
  status: SimulationStatus;
  currentTick: number;
  getCellStates: (panelId: PanelId) => CellStateMap;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

export function useSimulation(
  simulatorFactory: ISimulatorFactory
): UseSimulationReturn {
  const store = useStore();
  const [status, setStatus] = useState<SimulationStatus>('stopped');
  const [currentTick, setCurrentTick] = useState(0);
  const [cellStatesMap, setCellStatesMap] = useState<
    Map<PanelId, CellStateMap>
  >(new Map());

  const simulatorsRef = useRef<Map<PanelId, ISimulator>>(new Map());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const factoryRef = useRef(simulatorFactory);
  const statusRef = useRef<SimulationStatus>('stopped');

  const freeAllSimulators = useCallback(() => {
    for (const sim of simulatorsRef.current.values()) {
      sim.free();
    }
    simulatorsRef.current = new Map();
  }, []);

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      freeAllSimulators();
    };
  }, [freeAllSimulators]);

  const start = useCallback(() => {
    if (intervalRef.current !== null) return; // 既に running

    if (statusRef.current === 'stopped') {
      freeAllSimulators();

      // 全パネルの状態を取得してシミュレータを生成
      const panels = store.get(panelsAtom);
      const project = store.get(projectAtom);
      const newSimulators = new Map<PanelId, ISimulator>();
      const newCellStatesMap = new Map<PanelId, CellStateMap>();
      for (const panel of panels) {
        // サブ回路パネルはシミュレーション対象外
        if (!panel.circuitRef.main) continue;

        const result = factoryRef.current.create(
          resolveSimulationInput(project)
        );
        if (!result.ok) continue; // シミュレータ生成失敗時はスキップ
        const sim = result.simulator;
        newSimulators.set(panel.id, sim);
        newCellStatesMap.set(panel.id, toCellStateMap(sim.getState()));
      }
      simulatorsRef.current = newSimulators;
      setCellStatesMap(newCellStatesMap);
      setCurrentTick(0);
    }

    statusRef.current = 'running';
    setStatus('running');
    intervalRef.current = setInterval(() => {
      const newCellStatesMap = new Map<PanelId, CellStateMap>();
      let tick = 0;
      for (const [panelId, simulator] of simulatorsRef.current) {
        const result = simulator.run(1n);
        // 表示用に number にする（2^53 tick に達することは想定しない）
        tick = Number(result.tick);
        newCellStatesMap.set(panelId, toCellStateMap(result.cells));
      }
      setCellStatesMap(newCellStatesMap);
      setCurrentTick(tick);
    }, TICK_INTERVAL_MS);
  }, [store, freeAllSimulators]);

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
    freeAllSimulators();
    setCellStatesMap(new Map());
    statusRef.current = 'stopped';
    setStatus('stopped');
    setCurrentTick(0);
  }, [freeAllSimulators]);

  const getCellStates = useCallback(
    (panelId: PanelId): CellStateMap => {
      return cellStatesMap.get(panelId) ?? new Map();
    },
    [cellStatesMap]
  );

  return { status, currentTick, getCellStates, start, pause, reset };
}
