import React, { useCallback, useMemo } from 'react';
import { atom, useAtom, useAtomValue } from 'jotai';
import { cellSizeAtom, circuitAtom, circuitInputAtom } from '../stores/circuitAtom';
import { editorModeAtom } from '../stores/editorAtom';
import {
  activePanelIdAtom,
  openCircuitTab,
  closeTab,
  panelAtomsAtom,
  panelsAtom,
} from '../stores/panelAtom';
import {
  layoutAtom,
  splitPane,
  closePane,
  updateRatio,
  isSinglePane,
  removePanelFromLayout,
} from '../stores/layoutAtom';
import { projectAtom } from '../stores/projectAtom';
import { CELL_GAP } from '../utils/gridGeometry';
import { parseCircuit } from '../services/circuitParser';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { useSimulation } from '../hooks/useSimulation';
import { useCellSelection } from '../hooks/useCellSelection';
import { PaneAtomsContext } from '../hooks/PaneAtomsContext';
import type { PaneAtoms } from '../hooks/PaneAtomsContext';
import { GridView } from '../components/GridView';
import { Toolbar } from '../components/Toolbar';
import { ExecutionPanel } from '../components/ExecutionPanel';
import { TabBar } from '../components/TabBar';
import { SplitView } from '../components/SplitView';
import { PaneHeader } from '../components/PaneHeader';
import type { PanelId, Pos } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import './styles/circuitContainer.scss';

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer(): React.ReactNode {
  const [circuitInput, setCircuitInput] = useAtom(circuitInputAtom);
  const [mode, setMode] = useAtom(editorModeAtom);
  const [cellSize, setCellSize] = useAtom(cellSizeAtom);

  const [panels, setPanels] = useAtom(panelsAtom);
  const [activePanelId, setActivePanelId] = useAtom(activePanelIdAtom);
  const [layout, setLayout] = useAtom(layoutAtom);

  const simulatorFactory = useMemo(() => new WasmSimulatorFactory(), []);

  const { status, currentTick, getCellStates, start, pause, reset } =
    useSimulation(simulatorFactory);

  const { selectedCells, handleCellClick } = useCellSelection(
    mode,
    circuitInput,
    setCircuitInput
  );

  const handleTabAdd = useCallback(() => {
    const subRef = { main: false as const, id: `Circuit ${panels.length + 1}` };
    const { panels: newPanels, panelId } = openCircuitTab(panels, subRef);
    setPanels(newPanels);
    setActivePanelId(panelId);
    if (status !== 'stopped') {
      reset();
    }
  }, [panels, setPanels, setActivePanelId, status, reset]);

  const handleTabClose = useCallback(
    (id: string) => {
      const result = closeTab(panels, id);
      if (result === null) return;
      setPanels(result);
      if (id === activePanelId) {
        if (result.length > 0) {
          const idx = panels.findIndex((p) => p.id === id);
          const nextPanel = result[Math.min(idx, result.length - 1)];
          setActivePanelId(nextPanel.id);
        } else {
          setActivePanelId(null);
        }
      }
      // レイアウトからも除去
      const newLayout = removePanelFromLayout(layout, id);
      if (newLayout) setLayout(newLayout);
      if (status !== 'stopped') {
        reset();
      }
    },
    [panels, activePanelId, setPanels, setActivePanelId, layout, setLayout, status, reset]
  );

  const handleTabSelect = useCallback(
    (id: string) => {
      setActivePanelId(id);
    },
    [setActivePanelId]
  );

  const handleSplit = useCallback(
    (panelId: PanelId, direction: 'horizontal' | 'vertical') => {
      const subRef = { main: false as const, id: `Split ${panels.length + 1}` };
      const { panels: newPanels, panelId: newId } = openCircuitTab(panels, subRef);
      setPanels(newPanels);
      setLayout(splitPane(layout, panelId, newId, direction));
      if (status !== 'stopped') {
        reset();
      }
    },
    [panels, layout, setPanels, setLayout, status, reset]
  );

  const handleClosePane = useCallback(
    (panelId: PanelId) => {
      const newLayout = closePane(layout, panelId);
      if (newLayout === null) return;
      setLayout(newLayout);
      if (panelId === activePanelId) {
        // 隣接するパネルに切り替え
        const idx = panels.findIndex((p) => p.id === panelId);
        const nextIdx = idx > 0 ? idx - 1 : 0;
        const nextPanelId = panels[nextIdx]?.id ?? panels[0].id;
        setActivePanelId(nextPanelId);
      }
    },
    [layout, activePanelId, panels, setLayout, setActivePanelId]
  );

  const handleRatioChange = useCallback(
    (panelId: PanelId, ratio: number) => {
      setLayout(updateRatio(layout, panelId, ratio));
    },
    [layout, setLayout]
  );

  const singlePane = isSinglePane(layout);

  const renderPane = useCallback(
    (panelId: PanelId) => {
      return (
        <PaneContent
          panelId={panelId}
          isActive={panelId === activePanelId}
          isSinglePane={singlePane}
          getCellStates={getCellStates}
          selectedCells={panelId === activePanelId ? selectedCells : []}
          onCellClick={handleCellClick}
          onActivate={() => setActivePanelId(panelId)}
          onSplitHorizontal={() => handleSplit(panelId, 'horizontal')}
          onSplitVertical={() => handleSplit(panelId, 'vertical')}
          onClosePane={() => handleClosePane(panelId)}
        />
      );
    },
    [
      activePanelId,
      singlePane,
      getCellStates,
      selectedCells,
      handleCellClick,
      setActivePanelId,
      handleSplit,
      handleClosePane,
    ]
  );

  return (
    <div className="circuit-container">
      <Toolbar mode={mode} onModeChange={setMode} cellSize={cellSize} onCellSizeChange={setCellSize} />
      <TabBar
        panels={panels}
        activePanelId={activePanelId ?? ''}
        onTabSelect={handleTabSelect}
        onTabAdd={handleTabAdd}
        onTabClose={handleTabClose}
      />
      <div className="circuit-container__split-area">
        <SplitView layout={layout} renderPane={renderPane} onRatioChange={handleRatioChange} />
      </div>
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

/** PaneContent — 各ペインの内容をレンダリングする内部コンポーネント */
function PaneContent({
  panelId,
  isActive,
  isSinglePane: singlePane,
  getCellStates,
  selectedCells,
  onCellClick,
  onActivate,
  onSplitHorizontal,
  onSplitVertical,
  onClosePane,
}: {
  panelId: PanelId;
  isActive: boolean;
  isSinglePane: boolean;
  getCellStates: (id: PanelId) => Map<string, boolean>;
  selectedCells: Pos[];
  onCellClick: (pos: Pos, cellExists: boolean) => void;
  onActivate: () => void;
  onSplitHorizontal: () => void;
  onSplitVertical: () => void;
  onClosePane: () => void;
}): React.ReactNode {
  const panels = useAtomValue(panelsAtom);
  const panelAtomsList = useAtomValue(panelAtomsAtom);
  const idx = panels.findIndex((p) => p.id === panelId);
  const panelAtom = panelAtomsList[idx];
  const panel = useAtomValue(panelAtom);
  const project = useAtomValue(projectAtom);

  const paneCircuitInput = useMemo(() => {
    const ref = panel.circuitRef;
    if (ref.main) {
      return { wires: project.wires, modules: project.modules, generators: project.generators };
    }
    const sub = project.sub_circuits?.get(ref.id);
    return sub ? { wires: sub.wires } : { wires: [] };
  }, [panel.circuitRef, project]);

  const circuit = useMemo(() => parseCircuit(paneCircuitInput), [paneCircuitInput]);
  const cellStates = getCellStates(panelId);

  // ペインごとの Atom を作成
  const vpAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).viewportOffset,
        (get, set, update: Pos | ((prev: Pos) => Pos)) => {
          if (typeof update === 'function') {
            set(panelAtom, (prev) => ({
              ...prev,
              viewportOffset: update(prev.viewportOffset),
            }));
          } else {
            set(panelAtom, (prev) => ({ ...prev, viewportOffset: update }));
          }
        }
      ),
    [panelAtom]
  );

  const csAtom = useMemo(
    () =>
      atom(
        (get) => get(panelAtom).cellSize,
        (get, set, update: number) => {
          set(panelAtom, (prev) => ({ ...prev, cellSize: update }));
        }
      ),
    [panelAtom]
  );

  // ペインごとの bounds sync atom
  const prevBoundsAtom = useMemo(() => atom<{ minX: number; minY: number } | null>(null), []);
  const syncBoundsAtom = useMemo(
    () =>
      atom(null, (get, set, bounds: { minX: number; minY: number }) => {
        const prev = get(prevBoundsAtom);
        if (prev) {
          const pitch = get(csAtom) + CELL_GAP;
          const dx = (prev.minX - bounds.minX) * pitch;
          const dy = (prev.minY - bounds.minY) * pitch;
          if (dx !== 0 || dy !== 0) {
            set(vpAtom, (prevOffset: Pos) => ({
              x: prevOffset.x + dx,
              y: prevOffset.y + dy,
            }));
          }
        }
        set(prevBoundsAtom, bounds);
      }),
    [prevBoundsAtom, csAtom, vpAtom]
  );

  const paneAtoms: PaneAtoms = useMemo(
    () => ({
      viewportOffsetAtom: vpAtom,
      cellSizeAtom: csAtom,
      syncBoundsAtom,
    }),
    [vpAtom, csAtom, syncBoundsAtom]
  );

  const handlePaneClick = useCallback(
    (pos: Pos, cellExists: boolean) => {
      if (!isActive) {
        onActivate();
        return;
      }
      onCellClick(pos, cellExists);
    },
    [isActive, onActivate, onCellClick]
  );

  return (
    <PaneAtomsContext.Provider value={paneAtoms}>
      <PaneHeader
        panelTitle={circuitRefDisplayName(panel.circuitRef)}
        isActive={isActive}
        isSinglePane={singlePane}
        onSplitHorizontal={onSplitHorizontal}
        onSplitVertical={onSplitVertical}
        onClosePane={onClosePane}
        onActivate={onActivate}
      />
      <GridView
        circuit={circuit}
        cellStates={cellStates}
        selectedCells={selectedCells}
        onCellClick={handlePaneClick}
        cellSize={panel.cellSize}
      />
    </PaneAtomsContext.Provider>
  );
}
