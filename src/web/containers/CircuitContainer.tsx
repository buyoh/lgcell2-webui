import React, { useMemo } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { circuitAtom, circuitInputAtom } from '../stores/circuitAtom';
import { editorModeAtom } from '../stores/editorAtom';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { useSimulation } from '../hooks/useSimulation';
import { useCellSelection } from '../hooks/useCellSelection';
import { GridView } from '../components/GridView';
import { Toolbar } from '../components/Toolbar';
import { ExecutionPanel } from '../components/ExecutionPanel';
import './styles/circuitContainer.scss';

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer(): React.ReactNode {
  const circuit = useAtomValue(circuitAtom);
  const [circuitInput, setCircuitInput] = useAtom(circuitInputAtom);
  const [mode, setMode] = useAtom(editorModeAtom);

  const simulatorFactory = useMemo(() => new WasmSimulatorFactory(), []);

  const { status, currentTick, cellStates, start, pause, reset } =
    useSimulation(circuitInput, simulatorFactory);

  const { selectedCells, handleCellClick } = useCellSelection(
    mode,
    circuitInput,
    setCircuitInput
  );

  return (
    <div className="circuit-container">
      <Toolbar mode={mode} onModeChange={setMode} />
      <GridView
        circuit={circuit}
        cellStates={cellStates}
        selectedCells={selectedCells}
        onCellClick={handleCellClick}
      />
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
