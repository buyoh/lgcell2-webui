import React, { useMemo, useRef } from 'react';
import { useAtomValue } from 'jotai';
import { panelsAtom, panelAtomsAtom } from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { parseCircuit } from '../services/circuitParser';
import { useRectangleSelection } from '../hooks/useRectangleSelection';
import { PaneAtomsContext } from '../hooks/PaneAtomsContext';
import { usePaneScopedAtoms } from '../hooks/usePaneScopedAtoms';
import { GridView } from '../components/GridView';
import type { PanelId, Pos, EditorMode } from '../types/circuit';

export interface PaneContainerProps {
  activePanelId: PanelId;
  getCellStates: (id: PanelId) => Map<string, boolean>;
  selectedCells: Pos[];
  onCellClick: (pos: Pos, cellExists: boolean) => void;
  mode: EditorMode;
  onContextMenu: (event: React.MouseEvent) => void;
}

/** アクティブパネルの描画とペイン専用Atomバインディングを担当するコンテナ。 */
export function PaneContainer({
  activePanelId,
  getCellStates,
  selectedCells,
  onCellClick,
  mode,
  onContextMenu,
}: PaneContainerProps): React.ReactNode {
  const panels = useAtomValue(panelsAtom);
  const panelAtomsList = useAtomValue(panelAtomsAtom);
  const panelIndex = panels.findIndex((p) => p.id === activePanelId);
  const panelAtom = panelIndex >= 0 ? panelAtomsList[panelIndex] : null;
  const project = useAtomValue(projectAtom);

  if (!panelAtom) {
    return null;
  }

  const panel = useAtomValue(panelAtom);

  const paneCircuitInput = useMemo(() => {
    const ref = panel.circuitRef;
    if (ref.main) {
      return {
        wires: project.wires,
        modules: project.modules,
        generators: project.generators,
      };
    }
    const sub = project.sub_circuits?.get(ref.id);
    return sub ? { wires: sub.wires } : { wires: [] };
  }, [panel.circuitRef, project]);

  const circuit = useMemo(() => parseCircuit(paneCircuitInput), [paneCircuitInput]);
  const cellStates = getCellStates(activePanelId);
  const svgRef = useRef<SVGSVGElement>(null);
  const { selectionRect, handlers: selectionHandlers } = useRectangleSelection(
    mode,
    circuit,
    svgRef,
    panel.cellSize
  );
  const paneAtoms = usePaneScopedAtoms(panelAtom);

  return (
    <PaneAtomsContext.Provider value={paneAtoms}>
      <GridView
        circuit={circuit}
        cellStates={cellStates}
        selectedCells={selectedCells}
        onCellClick={onCellClick}
        cellSize={panel.cellSize}
        selectionRect={selectionRect}
        selectionHandlers={selectionHandlers}
        svgRef={svgRef}
        onContextMenu={onContextMenu}
      />
    </PaneAtomsContext.Provider>
  );
}
