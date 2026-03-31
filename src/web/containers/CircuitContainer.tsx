import React, { useCallback, useMemo } from 'react';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { cellSizeAtom, circuitAtom, circuitInputAtom } from '../stores/circuitAtom';
import { editorModeAtom } from '../stores/editorAtom';
import {
  activePanelIdAtom,
  createPanel,
  panelsAtom,
  removePanel,
} from '../stores/panelAtom';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { useSimulation } from '../hooks/useSimulation';
import { useCellSelection } from '../hooks/useCellSelection';
import { GridView } from '../components/GridView';
import { Toolbar } from '../components/Toolbar';
import { ExecutionPanel } from '../components/ExecutionPanel';
import { TabBar } from '../components/TabBar';
import './styles/circuitContainer.scss';

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer(): React.ReactNode {
  const circuit = useAtomValue(circuitAtom);
  const [circuitInput, setCircuitInput] = useAtom(circuitInputAtom);
  const [mode, setMode] = useAtom(editorModeAtom);
  const [cellSize, setCellSize] = useAtom(cellSizeAtom);

  const [panels, setPanels] = useAtom(panelsAtom);
  const [activePanelId, setActivePanelId] = useAtom(activePanelIdAtom);

  const simulatorFactory = useMemo(() => new WasmSimulatorFactory(), []);

  const { status, currentTick, getCellStates, start, pause, reset } =
    useSimulation(simulatorFactory);

  const cellStates = getCellStates(activePanelId);

  const { selectedCells, handleCellClick } = useCellSelection(
    mode,
    circuitInput,
    setCircuitInput
  );

  const handleTabAdd = useCallback(() => {
    const { panels: newPanels, newId } = createPanel(panels);
    setPanels(newPanels);
    setActivePanelId(newId);
    if (status !== 'stopped') {
      reset();
    }
  }, [panels, setPanels, setActivePanelId, status, reset]);

  const handleTabClose = useCallback(
    (id: string) => {
      const result = removePanel(panels, id);
      if (result === null) return;
      setPanels(result);
      if (id === activePanelId) {
        // 削除されたパネルがアクティブだった場合、隣接するパネルに切り替え
        const idx = panels.findIndex((p) => p.id === id);
        const nextPanel = result[Math.min(idx, result.length - 1)];
        setActivePanelId(nextPanel.id);
      }
      if (status !== 'stopped') {
        reset();
      }
    },
    [panels, activePanelId, setPanels, setActivePanelId, status, reset]
  );

  const handleTabSelect = useCallback(
    (id: string) => {
      setActivePanelId(id);
    },
    [setActivePanelId]
  );

  return (
    <div className="circuit-container">
      <Toolbar mode={mode} onModeChange={setMode} cellSize={cellSize} onCellSizeChange={setCellSize} />
      <TabBar
        panels={panels}
        activePanelId={activePanelId}
        onTabSelect={handleTabSelect}
        onTabAdd={handleTabAdd}
        onTabClose={handleTabClose}
      />
      <GridView
        circuit={circuit}
        cellStates={cellStates}
        selectedCells={selectedCells}
        onCellClick={handleCellClick}
        cellSize={cellSize}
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
