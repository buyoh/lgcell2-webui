import React, { useCallback, useMemo, useState } from 'react';
import { atom, useAtom, useAtomValue } from 'jotai';
import { cellSizeAtom, circuitAtom, circuitInputAtom, activeCircuitRefAtom } from '../stores/circuitAtom';
import { editorModeAtom } from '../stores/editorAtom';
import {
  activePanelIdAtom,
  openCircuitTab,
  closeTab,
  panelAtomsAtom,
  panelsAtom,
} from '../stores/panelAtom';
import { projectAtom, circuitRefsAtom, addSubCircuit, removeSubCircuit, validateSubCircuitName } from '../stores/projectAtom';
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
import { CircuitListSidebar } from '../components/CircuitListSidebar';
import { CreateSubCircuitDialog } from '../components/CreateSubCircuitDialog';
import type { PanelId, Pos, CircuitRef, SubCircuitRef } from '../types/circuit';
import { circuitRefEquals } from '../types/circuit';
import './styles/circuitContainer.scss';

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer(): React.ReactNode {
  const [circuitInput, setCircuitInput] = useAtom(circuitInputAtom);
  const [mode, setMode] = useAtom(editorModeAtom);
  const [cellSize, setCellSize] = useAtom(cellSizeAtom);

  const [panels, setPanels] = useAtom(panelsAtom);
  const [activePanelId, setActivePanelId] = useAtom(activePanelIdAtom);
  const [project, setProject] = useAtom(projectAtom);
  const circuitRefs = useAtomValue(circuitRefsAtom);
  const activeCircuitRef = useAtomValue(activeCircuitRefAtom);

  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const simulatorFactory = useMemo(() => new WasmSimulatorFactory(), []);

  const { status, currentTick, getCellStates, start, pause, reset } =
    useSimulation(simulatorFactory);

  const { selectedCells, handleCellClick } = useCellSelection(
    mode,
    circuitInput,
    setCircuitInput
  );

  // 開いているタブの CircuitRef 一覧
  const openCircuitRefs = useMemo(
    () => panels.map((p) => p.circuitRef),
    [panels]
  );

  const handleCircuitSelect = useCallback(
    (ref: CircuitRef) => {
      const { panels: newPanels, panelId } = openCircuitTab(panels, ref);
      setPanels(newPanels);
      setActivePanelId(panelId);
    },
    [panels, setPanels, setActivePanelId]
  );

  const handleAddSubCircuit = useCallback(
    (name: string) => {
      setProject(addSubCircuit(project, name));
      setIsDialogOpen(false);
      // 新しいサブ回路をタブで開く
      const newRef: CircuitRef = { main: false, id: name };
      const { panels: newPanels, panelId } = openCircuitTab(panels, newRef);
      setPanels(newPanels);
      setActivePanelId(panelId);
      if (status !== 'stopped') {
        reset();
      }
    },
    [project, panels, setProject, setPanels, setActivePanelId, status, reset]
  );

  const handleDeleteSubCircuit = useCallback(
    (ref: SubCircuitRef) => {
      setProject(removeSubCircuit(project, ref.id));
      // 該当サブ回路のタブが開いていれば閉じる
      const panelToClose = panels.find(
        (p) => circuitRefEquals(p.circuitRef, ref)
      );
      if (panelToClose) {
        const result = closeTab(panels, panelToClose.id);
        if (result !== null) {
          setPanels(result);
          if (panelToClose.id === activePanelId) {
            if (result.length > 0) {
              setActivePanelId(result[0].id);
            } else {
              setActivePanelId(null);
            }
          }
        }
      }
      if (status !== 'stopped') {
        reset();
      }
    },
    [project, panels, activePanelId, setProject, setPanels, setActivePanelId, status, reset]
  );

  const handleValidateName = useCallback(
    (name: string) => validateSubCircuitName(project, name),
    [project]
  );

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
      <div className="circuit-container__body">
        <CircuitListSidebar
          circuitRefs={circuitRefs}
          activeCircuitRef={activeCircuitRef}
          openCircuitRefs={openCircuitRefs}
          onCircuitSelect={handleCircuitSelect}
          onAddSubCircuit={() => setIsDialogOpen(true)}
          onDeleteSubCircuit={handleDeleteSubCircuit}
        />
        <div className="circuit-container__editor">
          <TabBar
            panels={panels}
            activePanelId={activePanelId}
            onTabSelect={handleTabSelect}
            onTabClose={handleTabClose}
          />
          <div className="circuit-container__grid-area">
            {activePanelId !== null && (
              <ActivePaneContent
                activePanelId={activePanelId}
                getCellStates={getCellStates}
                selectedCells={selectedCells}
                onCellClick={handleCellClick}
              />
            )}
          </div>
        </div>
      </div>
      <ExecutionPanel
        status={status}
        tick={currentTick}
        onStart={start}
        onPause={pause}
        onReset={reset}
      />
      <CreateSubCircuitDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSubmit={handleAddSubCircuit}
        validateName={handleValidateName}
      />
    </div>
  );
}

/** ActivePaneContent — アクティブパネルの内容をレンダリングする内部コンポーネント */
function ActivePaneContent({
  activePanelId,
  getCellStates,
  selectedCells,
  onCellClick,
}: {
  activePanelId: PanelId;
  getCellStates: (id: PanelId) => Map<string, boolean>;
  selectedCells: Pos[];
  onCellClick: (pos: Pos, cellExists: boolean) => void;
}): React.ReactNode {
  const panels = useAtomValue(panelsAtom);
  const panelAtomsList = useAtomValue(panelAtomsAtom);
  const idx = panels.findIndex((p) => p.id === activePanelId);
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
  const cellStates = getCellStates(activePanelId);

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

  // bounds sync atom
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

  return (
    <PaneAtomsContext.Provider value={paneAtoms}>
      <GridView
        circuit={circuit}
        cellStates={cellStates}
        selectedCells={selectedCells}
        onCellClick={onCellClick}
        cellSize={panel.cellSize}
      />
    </PaneAtomsContext.Provider>
  );
}
