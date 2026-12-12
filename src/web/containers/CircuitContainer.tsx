import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import { circuitInputAtom, activeCircuitRefAtom } from '../stores/circuitAtom';
import { cellSizeAtom } from '../stores/viewportAtom';
import { editorModeAtom, placementTargetAtom } from '../stores/editorAtom';
import { viewSelectedCellsAtom, clipboardAtom } from '../stores/selectionAtom';
import {
  activePanelIdAtom,
  openCircuitTab,
  closeTab,
  panelsAtom,
} from '../stores/panelAtom';
import {
  projectAtom,
  circuitRefsAtom,
  addSubCircuit,
  removeSubCircuit,
  validateSubCircuitName,
  relocateSubInput,
  relocateSubOutput,
  validatePortRelocation,
  hasCircularDependency,
} from '../stores/projectAtom';
import type { ISimulatorFactory } from '../services/simulationService';
import { useSimulation } from '../hooks/useSimulation';
import { Toolbar } from '../components/Toolbar';
import { ExecutionPanel } from '../components/ExecutionPanel';
import { TabBar } from '../components/TabBar';
import { CircuitListSidebar } from '../components/CircuitListSidebar';
import { CreateSubCircuitDialog } from '../components/CreateSubCircuitDialog';
import { ContextMenu } from '../components/ContextMenu';
import { ErrorPopup } from '../components/ErrorPopup';
import { PaneContainer } from './PaneContainer';
import {
  copySelection,
  pasteSelection,
  deleteSelectedWires,
  deleteRelatedWires,
  validateModulePlacement,
  addModule,
} from '../services/circuitOperations';
import type { CircuitRef, Pos, SubCircuitRef } from '../types/circuit';
import { circuitRefEquals } from '../types/circuit';
import styles from './CircuitContainer.module.scss';

export interface CircuitContainerProps {
  /**
   * シミュレータの生成元。WASM をロードする実装はページ（組み立て側）で用意して渡す。
   * テストではスタブを注入する
   */
  simulatorFactory: ISimulatorFactory;
}

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer({
  simulatorFactory,
}: CircuitContainerProps): React.ReactNode {
  const [circuitInput, setCircuitInput] = useAtom(circuitInputAtom);
  const [mode, setMode] = useAtom(editorModeAtom);
  const [cellSize, setCellSize] = useAtom(cellSizeAtom);
  const [placementTarget, setPlacementTarget] = useAtom(placementTargetAtom);

  const [panels, setPanels] = useAtom(panelsAtom);
  const [activePanelId, setActivePanelId] = useAtom(activePanelIdAtom);
  const [project, setProject] = useAtom(projectAtom);
  const circuitRefs = useAtomValue(circuitRefsAtom);
  const activeCircuitRef = useAtomValue(activeCircuitRefAtom);
  const isSubCircuit = activeCircuitRef !== null && !activeCircuitRef.main;

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { status, currentTick, getCellStates, start, pause, reset } =
    useSimulation(simulatorFactory);

  // サブ回路名一覧
  const subCircuitNames = useMemo(() => {
    const subs = project.sub_circuits;
    return subs ? Array.from(subs.keys()) : [];
  }, [project]);

  // 配置ハンドラ
  const handlePlaceModule = useCallback(
    (pos: Pos) => {
      if (!placementTarget) return;
      const subDef = project.sub_circuits?.get(placementTarget);
      if (!subDef) return;

      // サブ回路編集中は、配置先(ホスト)が配置対象から到達可能なら循環参照になる
      if (
        activeCircuitRef !== null &&
        !activeCircuitRef.main &&
        hasCircularDependency(project, activeCircuitRef.id, placementTarget)
      ) {
        setErrorMessage('循環参照になるため配置できません');
        return;
      }

      const error = validateModulePlacement(circuitInput, subDef, pos);
      if (error !== null) {
        setErrorMessage(error);
        return;
      }

      const updated = addModule(circuitInput, placementTarget, subDef, pos);
      setCircuitInput(updated);
    },
    [placementTarget, project, activeCircuitRef, circuitInput, setCircuitInput]
  );

  // サブ回路のポート列再配置ハンドラ（サブ回路タブがアクティブなときのみ動作）
  const handlePlacePort = useCallback(
    (portType: 'input' | 'output', pos: Pos) => {
      if (activeCircuitRef === null || activeCircuitRef.main) return;
      const sub = project.sub_circuits?.get(activeCircuitRef.id);
      if (!sub) return;

      const error = validatePortRelocation(sub, portType, pos);
      if (error !== null) {
        setErrorMessage(error);
        return;
      }
      const relocate =
        portType === 'input' ? relocateSubInput : relocateSubOutput;
      const id = activeCircuitRef.id;
      setProject((prev) => relocate(prev, id, pos));
    },
    [activeCircuitRef, project, setProject]
  );

  const handlePlaceInputPort = useCallback(
    (pos: Pos) => handlePlacePort('input', pos),
    [handlePlacePort]
  );

  const handlePlaceOutputPort = useCallback(
    (pos: Pos) => handlePlacePort('output', pos),
    [handlePlacePort]
  );

  const [viewSelectedCells, setViewSelectedCells] = useAtom(
    viewSelectedCellsAtom
  );
  const [clipboard, setClipboard] = useAtom(clipboardAtom);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);

  // モード切替時に選択状態をクリアし、place-sub 以外では配置対象をリセット
  // clearSelection は PaneContainer 内の useGridInteraction が管理するため、
  // ここでは viewSelectedCells のクリアと placementTarget のリセットのみ行う
  useEffect(() => {
    setViewSelectedCells([]);
    if (mode !== 'place-sub') {
      setPlacementTarget(null);
    }
  }, [mode, setViewSelectedCells, setPlacementTarget]);

  // コピー
  const handleCopy = useCallback(() => {
    if (viewSelectedCells.length === 0) return;
    const data = copySelection(circuitInput, viewSelectedCells);
    setClipboard(data);
  }, [viewSelectedCells, circuitInput, setClipboard]);

  // ペースト
  const handlePaste = useCallback(() => {
    if (!clipboard || !contextMenu) return;
    // コンテキストメニューの位置をペースト先とする（グリッド座標=0,0 を基準にペースト）
    const result = pasteSelection(circuitInput, clipboard, { x: 0, y: 0 });
    if (result.success) {
      setCircuitInput(result.circuitInput);
    } else {
      setErrorMessage(
        'Cannot paste: cells already exist at the target position.'
      );
    }
  }, [clipboard, contextMenu, circuitInput, setCircuitInput]);

  // 削除
  const handleDelete = useCallback(() => {
    if (viewSelectedCells.length === 0) return;
    const updated = deleteSelectedWires(circuitInput, viewSelectedCells);
    if (updated !== null) {
      setCircuitInput(updated);
    }
  }, [viewSelectedCells, circuitInput, setCircuitInput]);

  // 関連するWireも削除
  const handleDeleteWithRelated = useCallback(() => {
    if (viewSelectedCells.length === 0) return;
    const updated = deleteRelatedWires(circuitInput, viewSelectedCells);
    if (updated !== null) {
      setCircuitInput(updated);
    }
  }, [viewSelectedCells, circuitInput, setCircuitInput]);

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
    (name: string, inputCount: number, outputCount: number) => {
      setProject(addSubCircuit(project, name, inputCount, outputCount));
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
      const panelToClose = panels.find((p) =>
        circuitRefEquals(p.circuitRef, ref)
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
    [
      project,
      panels,
      activePanelId,
      setProject,
      setPanels,
      setActivePanelId,
      status,
      reset,
    ]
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

  const handleModeChange = useCallback(
    (newMode: typeof mode) => {
      setMode(newMode);
      if (
        newMode === 'place-sub' &&
        subCircuitNames.length > 0 &&
        !placementTarget
      ) {
        setPlacementTarget(subCircuitNames[0]);
      }
    },
    [setMode, subCircuitNames, placementTarget, setPlacementTarget]
  );

  return (
    <div className={styles.container}>
      <Toolbar
        mode={mode}
        onModeChange={handleModeChange}
        cellSize={cellSize}
        onCellSizeChange={setCellSize}
        subCircuitNames={subCircuitNames}
        placementTarget={placementTarget}
        onPlacementTargetChange={setPlacementTarget}
        isSubCircuit={isSubCircuit}
      />
      <div className={styles.body}>
        <CircuitListSidebar
          circuitRefs={circuitRefs}
          activeCircuitRef={activeCircuitRef}
          openCircuitRefs={openCircuitRefs}
          onCircuitSelect={handleCircuitSelect}
          onAddSubCircuit={() => setIsDialogOpen(true)}
          onDeleteSubCircuit={handleDeleteSubCircuit}
        />
        <div className={styles.editor}>
          <TabBar
            panels={panels}
            activePanelId={activePanelId}
            onTabSelect={handleTabSelect}
            onTabClose={handleTabClose}
          />
          <div className={styles.gridArea}>
            {activePanelId !== null && (
              <PaneContainer
                activePanelId={activePanelId}
                getCellStates={getCellStates}
                mode={mode}
                onPlaceModule={handlePlaceModule}
                onPlaceInputPort={handlePlaceInputPort}
                onPlaceOutputPort={handlePlaceOutputPort}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (mode !== 'view') return;
                  setContextMenu({ x: e.clientX, y: e.clientY });
                }}
                onClearSelection={() => setViewSelectedCells([])}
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
        isSubCircuit={isSubCircuit}
      />
      <CreateSubCircuitDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSubmit={handleAddSubCircuit}
        validateName={handleValidateName}
      />
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          hasSelection={viewSelectedCells.length > 0}
          hasClipboard={clipboard !== null}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onDelete={handleDelete}
          onDeleteWithRelated={handleDeleteWithRelated}
          onClose={() => setContextMenu(null)}
        />
      )}
      {errorMessage && (
        <ErrorPopup
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />
      )}
    </div>
  );
}
