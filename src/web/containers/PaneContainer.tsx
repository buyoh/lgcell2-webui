import React, { useMemo, useRef } from 'react';
import { useAtom, useAtomValue, type PrimitiveAtom } from 'jotai';
import { panelsAtom, panelAtomsAtom } from '../stores/panelAtom';
import { useGridInteraction } from '../hooks/useGridInteraction';
import { PaneAtomsContext } from '../hooks/PaneAtomsContext';
import { usePaneScopedAtoms } from '../hooks/usePaneScopedAtoms';
import { GridView } from '../components/GridView';
import { problemsAtom } from '../stores/problem-atom';
import { usePlacementPreview } from '../hooks/use-placement-preview';
import { circuitRefEquals } from '../types/circuit';
import type { PanelId, PanelState, Pos, EditorMode } from '../types/circuit';

export interface PaneContainerProps {
  activePanelId: PanelId;
  getCellStates: (id: PanelId) => Map<string, boolean>;
  mode: EditorMode;
  onPlaceModule?: (pos: Pos) => void;
  onPlaceInputPort?: (pos: Pos) => void;
  onPlaceOutputPort?: (pos: Pos) => void;
  onPlacePart?: (pos: Pos) => void;
  onEditError?: (message: string) => void;
  onEscape?: () => void;
  onContextMenu: (event: React.MouseEvent) => void;
  onClearSelection: () => void;
}

/**
 * アクティブパネルの描画とペイン専用Atomバインディングを担当するコンテナ。
 *
 * BUG FIX: 以前は panelAtom が null のときの early return の後に Hook を呼んでおり、
 * React の Rules of Hooks に違反していた（panels と activePanelId の不整合時に
 * Hook の呼び出し数が変わり state が壊れる）。
 * null 判定のみを行う外側と、panelAtom を必須で受け取り Hook を呼ぶ PaneInner に分離した。
 */
export function PaneContainer(props: PaneContainerProps): React.ReactNode {
  const panels = useAtomValue(panelsAtom);
  const panelAtomsList = useAtomValue(panelAtomsAtom);
  const panelIndex = panels.findIndex((p) => p.id === props.activePanelId);
  const panelAtom = panelIndex >= 0 ? panelAtomsList[panelIndex] : null;

  if (!panelAtom) {
    return null;
  }
  return <PaneInner {...props} panelAtom={panelAtom} />;
}

interface PaneInnerProps extends PaneContainerProps {
  panelAtom: PrimitiveAtom<PanelState>;
}

/** 1 ペイン分の描画。回路入力は panel.circuitRef を起点にペインスコープ Atom から取得する */
function PaneInner({
  panelAtom,
  activePanelId,
  getCellStates,
  mode,
  onPlaceModule,
  onPlaceInputPort,
  onPlaceOutputPort,
  onPlacePart,
  onEditError,
  onEscape,
  onContextMenu,
}: PaneInnerProps): React.ReactNode {
  const panel = useAtomValue(panelAtom);
  const paneAtoms = usePaneScopedAtoms(panelAtom);
  const [offset, setOffset] = useAtom(paneAtoms.viewportOffsetAtom);
  const [circuitInput, setCircuitInput] = useAtom(paneAtoms.circuitInputAtom);
  const circuit = useAtomValue(paneAtoms.circuitAtom);
  const cellStates = getCellStates(activePanelId);
  const allProblems = useAtomValue(problemsAtom);
  const problems = useMemo(
    () =>
      allProblems.filter((p) => circuitRefEquals(p.circuit, panel.circuitRef)),
    [allProblems, panel.circuitRef]
  );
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
    onPlacePart,
    onEditError,
    onEscape,
  });
  const preview = usePlacementPreview(interaction.hoverCell, panel.circuitRef);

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
        panelId={panel.id}
        problems={problems}
        ghost={
          preview && {
            ports: preview.ports,
            check: preview.check,
            title: preview.defName,
          }
        }
      />
    </PaneAtomsContext.Provider>
  );
}
