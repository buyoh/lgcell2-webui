import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import { circuitInputAtom, activeCircuitRefAtom } from '../stores/circuitAtom';
import { cellSizeAtom } from '../stores/viewportAtom';
import {
  editorModeAtom,
  partKindAtom,
  placementTargetAtom,
  placementWidthAtom,
} from '../stores/editorAtom';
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
  validateSubCircuitName,
  relocateSubInput,
  relocateSubOutput,
  validatePortRelocation,
} from '../stores/projectAtom';
import type { ISimulatorFactory } from '../services/simulationService';
import type { CircuitValidator } from '../services/circuit-validator';
import { useSimulation } from '../hooks/useSimulation';
import { useProjectValidation } from '../hooks/use-project-validation';
import { useDefManagement } from '../hooks/use-def-management';
import { useModuleOperations } from '../hooks/use-module-operations';
import { problemsAtom } from '../stores/problem-atom';
import { Toolbar } from '../components/Toolbar';
import { ExecutionPanel } from '../components/ExecutionPanel';
import { TabBar } from '../components/TabBar';
import { CircuitListSidebar } from '../components/CircuitListSidebar';
import { CreateSubCircuitDialog } from '../components/CreateSubCircuitDialog';
import {
  ContextMenu,
  cellMenuGroups,
  moduleMenuGroups,
} from '../components/ContextMenu';
import { ErrorPopup } from '../components/ErrorPopup';
import { ProblemsPanel } from '../components/ProblemsPanel';
import { RenameDefDialog } from '../components/RenameDefDialog';
import { DeleteDefDialog } from '../components/DeleteDefDialog';
import type { DefSummary } from '../components/CircuitListSidebar';
import { PaneContainer } from './PaneContainer';
import { InspectorContainer } from './InspectorContainer';
import {
  copySelection,
  pasteSelection,
  deleteSelectedWires,
  deleteRelatedWires,
  addModule,
} from '../services/circuitOperations';
import { placeUiPart, removeUiPartsAt } from '../services/ui-part-operations';
import type { CircuitRef, Pos } from '../types/circuit';
import { MAIN_CIRCUIT_REF } from '../types/circuit';
import {
  defNames,
  findDefUsages,
  getDef,
  nextInstanceName,
  placementCandidates,
} from '../utils/circuitDefs';
import { planPlacement } from '../hooks/use-placement-preview';
import styles from './CircuitContainer.module.scss';

export interface CircuitContainerProps {
  /**
   * シミュレータの生成元。WASM をロードする実装はページ（組み立て側）で用意して渡す。
   * テストではスタブを注入する
   */
  simulatorFactory: ISimulatorFactory;
  /** 回路の検証（問題一覧）。シミュレータの生成とは別に注入する */
  circuitValidator: CircuitValidator;
}

/** CircuitContainer — 回路エディタのメインコンテナ */
export function CircuitContainer({
  simulatorFactory,
  circuitValidator,
}: CircuitContainerProps): React.ReactNode {
  const [circuitInput, setCircuitInput] = useAtom(circuitInputAtom);
  const [mode, setMode] = useAtom(editorModeAtom);
  const [cellSize, setCellSize] = useAtom(cellSizeAtom);
  const [placementTarget, setPlacementTarget] = useAtom(placementTargetAtom);
  const [partKind, setPartKind] = useAtom(partKindAtom);
  const [placementWidth, setPlacementWidth] = useAtom(placementWidthAtom);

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
  useProjectValidation(circuitValidator);
  const defManagement = useDefManagement({
    isSimulationStopped: status === 'stopped',
    resetSimulation: reset,
  });
  const moduleOps = useModuleOperations({
    onError: setErrorMessage,
    openCircuit: defManagement.openCircuit,
  });
  const problems = useAtomValue(problemsAtom);
  const [problemsExpanded, setProblemsExpanded] = useState(false);

  // 問題のある回路（サイドバー・タブの ⚠）
  const problemCircuits = useMemo(
    () => new Set(problems.map((p) => (p.circuit.main ? '' : p.circuit.id))),
    [problems]
  );
  const hasProblem = useCallback(
    (ref: CircuitRef) => problemCircuits.has(ref.main ? '' : ref.id),
    [problemCircuits]
  );

  // サイドバーに出す定義ごとのポート数・使用数
  const defSummaries = useMemo(() => {
    const map = new Map<string, DefSummary>();
    for (const name of defNames(project)) {
      const def = getDef(project, name)!;
      map.set(name, {
        inCount: def.in.length,
        outCount: def.out.length,
        usageCount: findDefUsages(project, name).reduce(
          (sum, u) => sum + u.count,
          0
        ),
      });
    }
    return map;
  }, [project]);

  // 配置対象の候補（表示中の回路に置けるか）
  const candidates = useMemo(
    () => placementCandidates(project, activeCircuitRef ?? MAIN_CIRCUIT_REF),
    [project, activeCircuitRef]
  );

  // 配置ハンドラ。プレビュー（usePlacementPreview）と同じ計算で置く。置いたモジュールには必ず名前を付ける
  const handlePlaceModule = useCallback(
    (pos: Pos) => {
      if (!placementTarget || activeCircuitRef === null) return;
      const plan = planPlacement(
        project,
        activeCircuitRef,
        placementTarget,
        pos,
        placementWidth
      );
      if (!plan) return;
      if (!plan.check.ok) {
        setErrorMessage(plan.check.reason);
        return;
      }
      setCircuitInput(
        addModule(
          circuitInput,
          placementTarget,
          plan.ports,
          nextInstanceName(circuitInput, placementTarget)
        )
      );
    },
    [
      placementTarget,
      placementWidth,
      project,
      activeCircuitRef,
      circuitInput,
      setCircuitInput,
    ]
  );

  // UI パーツの配置ハンドラ（Main 回路だけ。定義の中への配置は範囲外）
  const handlePlacePart = useCallback(
    (pos: Pos) => {
      if (activeCircuitRef === null || !activeCircuitRef.main) {
        setErrorMessage('サブ回路には UI パーツを配置できません');
        return;
      }
      const result = placeUiPart(circuitInput, partKind, pos);
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }
      setCircuitInput(result.circuitInput);
    },
    [activeCircuitRef, circuitInput, partKind, setCircuitInput]
  );

  // サブ回路のポート列再配置ハンドラ（サブ回路タブがアクティブなときのみ動作）
  const handlePlacePort = useCallback(
    (portType: 'input' | 'output', pos: Pos) => {
      if (activeCircuitRef === null || activeCircuitRef.main) return;
      const sub = getDef(project, activeCircuitRef.id);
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
    /** セル用のメニューか、モジュール用のメニューか */
    kind: 'cells' | 'module';
  } | null>(null);

  // モードの変更・タブの切り替えで、モジュールの選択をクリアする
  const clearModuleSelection = moduleOps.clear;
  useEffect(() => {
    clearModuleSelection();
  }, [mode, activePanelId, clearModuleSelection]);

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

  // ワイヤの削除に続けて、選択したセルの UI パーツを取り除く。どちらかが変われば書き戻す
  const deleteWithParts = useCallback(
    (deleteWires: (input: CircuitJson, cells: Pos[]) => CircuitJson | null) => {
      if (viewSelectedCells.length === 0) return;
      const afterWires = deleteWires(circuitInput, viewSelectedCells);
      const base = afterWires ?? circuitInput;
      const afterParts = removeUiPartsAt(base, viewSelectedCells);
      const updated = afterParts ?? afterWires;
      if (updated !== null) setCircuitInput(updated);
    },
    [viewSelectedCells, circuitInput, setCircuitInput]
  );

  // 削除（選択の中のワイヤと、選択したセルの UI パーツ）
  const handleDelete = useCallback(
    () => deleteWithParts(deleteSelectedWires),
    [deleteWithParts]
  );

  // 関連するWireも削除（選択に関わるワイヤと、選択したセルの UI パーツ）
  const handleDeleteWithRelated = useCallback(
    () => deleteWithParts(deleteRelatedWires),
    [deleteWithParts]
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
      // Place モードに入るとき、配置対象が未選択か置けないものなら、最初の置けるものを選ぶ
      if (newMode === 'place-sub') {
        const current = candidates.find((c) => c.name === placementTarget);
        if (!current?.placeable) {
          const first = candidates.find((c) => c.placeable);
          if (first) setPlacementTarget(first.name);
        }
      }
    },
    [setMode, candidates, placementTarget, setPlacementTarget]
  );

  return (
    <div className={styles.container}>
      <Toolbar
        mode={mode}
        onModeChange={handleModeChange}
        cellSize={cellSize}
        onCellSizeChange={setCellSize}
        placementCandidates={candidates}
        placementWidth={placementWidth}
        onPlacementWidthChange={setPlacementWidth}
        placementTarget={placementTarget}
        onPlacementTargetChange={setPlacementTarget}
        isSubCircuit={isSubCircuit}
        partKind={partKind}
        onPartKindChange={setPartKind}
      />
      <div className={styles.body}>
        <CircuitListSidebar
          circuitRefs={circuitRefs}
          activeCircuitRef={activeCircuitRef}
          openCircuitRefs={openCircuitRefs}
          onCircuitSelect={handleCircuitSelect}
          onAddSubCircuit={() => setIsDialogOpen(true)}
          onDeleteSubCircuit={defManagement.requestDelete}
          defSummaries={defSummaries}
          hasProblem={hasProblem}
        />
        <div className={styles.editor}>
          <TabBar
            panels={panels}
            activePanelId={activePanelId}
            onTabSelect={handleTabSelect}
            onTabClose={handleTabClose}
            hasProblem={hasProblem}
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
                onPlacePart={handlePlacePart}
                onEditError={setErrorMessage}
                onEscape={() => setMode('view')}
                onSelectModule={(index) =>
                  moduleOps.select(activePanelId, index)
                }
                onModuleDragEnd={(index, delta) =>
                  moduleOps.dragMove(activePanelId, index, delta)
                }
                onModuleDoubleClick={(index) =>
                  moduleOps.openDefAt(activePanelId, index)
                }
                onModuleContextMenu={(_index, e) =>
                  setContextMenu({ x: e.clientX, y: e.clientY, kind: 'module' })
                }
                onModuleKey={(command) =>
                  moduleOps.handleKey(activePanelId, command)
                }
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (mode !== 'view') return;
                  setContextMenu({ x: e.clientX, y: e.clientY, kind: 'cells' });
                }}
                onClearSelection={() => setViewSelectedCells([])}
              />
            )}
          </div>
        </div>
        <InspectorContainer
          defManagement={defManagement}
          moduleOps={moduleOps}
        />
      </div>
      <ProblemsPanel
        problems={problems}
        expanded={problemsExpanded}
        onExpandedChange={setProblemsExpanded}
        onSelect={defManagement.openProblem}
      />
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
      <RenameDefDialog
        target={defManagement.renameTarget}
        onClose={defManagement.closeRename}
        onSubmit={defManagement.submitRename}
        validateName={defManagement.validateRename}
      />
      <DeleteDefDialog
        target={defManagement.deleteTarget}
        onClose={defManagement.closeDelete}
        onConfirm={defManagement.confirmDelete}
      />
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          ariaLabel={
            contextMenu.kind === 'module' ? 'モジュール操作' : 'セル操作'
          }
          groups={
            contextMenu.kind === 'module'
              ? moduleMenuGroups({
                  openInstanceDisabledReason: 'インスタンスタブは未対応です',
                  onOpenDef: moduleOps.openDef,
                  onOpenInstance: () => {},
                  onRename: moduleOps.focusName,
                  onRemove: () => moduleOps.remove(),
                  onRemoveWithWires: () =>
                    moduleOps.remove({ withWires: true }),
                })
              : cellMenuGroups({
                  hasSelection: viewSelectedCells.length > 0,
                  hasClipboard: clipboard !== null,
                  onCopy: handleCopy,
                  onPaste: handlePaste,
                  onDelete: handleDelete,
                  onDeleteWithRelated: handleDeleteWithRelated,
                })
          }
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
