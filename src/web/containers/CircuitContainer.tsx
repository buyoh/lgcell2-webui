import React, { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { circuitAtom, circuitInputAtom } from '../stores/circuitAtom';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { useSimulation } from '../hooks/useSimulation';
import { GridView } from '../components/GridView';
import { Toolbar } from '../components/Toolbar';
import { ExecutionPanel } from '../components/ExecutionPanel';
import '../components/styles/circuitContainer.scss';

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer(): React.ReactNode {
  const circuit = useAtomValue(circuitAtom);
  const circuitInput = useAtomValue(circuitInputAtom);

  const simulatorFactory = useMemo(() => new WasmSimulatorFactory(), []);

  const { status, currentTick, cellStates, start, pause, reset } =
    useSimulation(circuitInput, simulatorFactory);

  return (
    <div className="circuit-container">
      <Toolbar />
      <GridView circuit={circuit} cellStates={cellStates} />
      <ExecutionPanel
        status={status}
        tick={currentTick}
        onStart={start}
        onPause={pause}
        onReset={reset}
      />
    </div>
  );
}
