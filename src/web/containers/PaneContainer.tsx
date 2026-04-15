import React, { useMemo, useRef } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { panelsAtom, panelAtomsAtom } from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { parseCircuit } from '../services/circuitParser';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { useGridInteraction } from '../hooks/useGridInteraction';
import { PaneAtomsContext } from '../hooks/PaneAtomsContext';
import { usePaneScopedAtoms } from '../hooks/usePaneScopedAtoms';
import { GridView } from '../components/GridView';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import type { PanelId, Pos, EditorMode } from '../types/circuit';

export interface PaneContainerProps {
  activePanelId: PanelId;
  getCellStates: (id: PanelId) => Map<string, boolean>;
  mode: EditorMode;
  circuitInput: WasmCircuitInput;
  setCircuitInput: (input: WasmCircuitInput) => void;
  onPlaceModule?: (pos: Pos) => void;
  onPlaceInputPort?: (pos: Pos) => void;
  onPlaceOutputPort?: (pos: Pos) => void;
  onContextMenu: (event: React.MouseEvent) => void;
  onClearSelection: () => void;
}

/** アクティブパネルの描画とペイン専用Atomバインディングを担当するコンテナ。 */
export function PaneContainer({
  activePanelId,
  getCellStates,
  mode,
  circuitInput,
  setCircuitInput,
  onPlaceModule,
  onPlaceInputPort,
  onPlaceOutputPort,
  onContextMenu,
  onClearSelection,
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
  const paneAtoms = usePaneScopedAtoms(panelAtom);
  const offsetAtom = paneAtoms.viewportOffsetAtom;
  const [offset, setOffset] = useAtom(offsetAtom);

  const paneCircuitInput = useMemo(
    () => resolveCircuitInput(project, panel.circuitRef),
    [panel.circuitRef, project]
  );

  const circuit = useMemo(
    () => parseCircuit(paneCircuitInput),
    [paneCircuitInput]
  );
  const cellStates = getCellStates(activePanelId);
  const svgRef = useRef<SVGSVGElement>(null);

  const interaction = useGridInteraction({
    mode,
    circuitInput,
    setCircuitInput,
    circuit,
    svgRef,
    cellSize: panel.cellSize,
    offset,
    setOffset,
    onPlaceModule,
    onPlaceInputPort,
    onPlaceOutputPort,
  });

  return (
    <PaneAtomsContext.Provider value={paneAtoms}>
      <GridView
        circuit={circuit}
        cellStates={cellStates}
        selectedCells={interaction.selectedCells}
        handleCellClick={interaction.handleCellClick}
        cellSize={panel.cellSize}
        selectionRect={interaction.selectionRect}
        isDragging={interaction.isDragging}
        containerHandlers={interaction.containerHandlers}
        svgHandlers={interaction.svgHandlers}
        svgRef={svgRef}
        onContextMenu={onContextMenu}
      />
    </PaneAtomsContext.Provider>
  );
}
