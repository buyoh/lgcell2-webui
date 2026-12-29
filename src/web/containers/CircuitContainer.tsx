import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAtom, useAtomValue, useSetAtom, useStore } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import {
  circuitAtom,
  circuitInputAtom,
  activeCircuitRefAtom,
} from '../stores/circuitAtom';
import { keymapAtom } from '../stores/keymap-atom';
import { helpOpenAtom } from '../stores/help-atom';
import type { KeyCommand } from '../utils/keymap';
import {
  currentKeyLabelPlatform,
  shortcutOf,
} from '../components/keymap-labels';
import { cellSizeAtom } from '../stores/viewportAtom';
import {
  editorModeAtom,
  partKindAtom,
  placementTargetAtom,
} from '../stores/editorAtom';
import { viewSelectedCellsAtom, clipboardAtom } from '../stores/selectionAtom';
import {
  activePanelIdAtom,
  activePanelReadOnlyAtom,
  isInstancePanel,
  isReadOnlyPanel,
  openCircuitTab,
  openInstanceTab,
  closeTab,
  panelsAtom,
} from '../stores/panelAtom';
import { problemMessage } from '../services/problem-messages';
import { resolveInstancePath } from '../utils/circuitResolver';
import {
  projectAtom,
  circuitRefsAtom,
  addSubCircuit,
  validateSubCircuitName,
  relocateSubInput,
  relocateSubOutput,
  validatePortRelocation,
} from '../stores/projectAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import type { ISimulatorFactory } from '../services/simulationService';
import type { CircuitValidator } from '../services/circuit-validator';
import { useSimulation } from '../hooks/useSimulation';
import { useProjectValidation } from '../hooks/use-project-validation';
import { useDefManagement } from '../hooks/use-def-management';
import { useModuleOperations } from '../hooks/use-module-operations';
import { usePasteSession } from '../hooks/use-paste-session';
import { problemsAtom } from '../stores/problem-atom';
import { Toolbar } from '../components/Toolbar';
import { editLockedAtom } from '../stores/simulation-atom';
import { ConsoleListSection } from '../components/ConsoleListSection';
import { DeleteConsoleDialog } from '../components/DeleteConsoleDialog';
import { useConsoleManagement } from '../hooks/use-console-management';
import { ConsoleContainer } from './ConsoleContainer';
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
import { ResizablePanel } from '../components/ui/ResizablePanel';
import {
  collectSelectedWires,
  copySelection,
  deleteSelectedWires,
  deleteRelatedWires,
  addModule,
} from '../services/circuitOperations';
import {
  moveUiPart,
  placeUiPart,
  removeComponentsAt,
} from '../services/ui-part-operations';
import type { CircuitRef, Pos, UiPartKind } from '../types/circuit';
import {
  MAIN_CIRCUIT_REF,
  isCircuitPanel,
  rootButtonStatesOf,
} from '../types/circuit';
import {
  defNames,
  findDefUsages,
  getDef,
  nextInstanceName,
  placementCandidates,
} from '../utils/circuitDefs';
import { planPlacement } from '../hooks/use-placement-preview';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';
import styles from './CircuitContainer.module.scss';

/**
 * 左のサイドバー（回路・コンソールの一覧）の幅（px）。境界のドラッグで最小〜最大の間で変わる。
 * 最大は左右の合計（780px）が 1280px 幅の画面でもエディタを 500px 程度残すように決める
 */
const SIDEBAR_WIDTH = { initial: 180, min: 120, max: 360 };
/** 右の Inspector の幅（px） */
const INSPECTOR_WIDTH = { initial: 240, min: 180, max: 420 };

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

  const [panels, setPanels] = useAtom(panelsAtom);
  const [activePanelId, setActivePanelId] = useAtom(activePanelIdAtom);
  const project = useAtomValue(projectAtom);
  // プロジェクトの編集は editProjectAtom を通す（シミュレーション中は拒否して理由を返す）
  const setProject = useSetAtom(editProjectAtom);
  const circuitRefs = useAtomValue(circuitRefsAtom);
  const activeCircuitRef = useAtomValue(activeCircuitRefAtom);
  const isSubCircuit = activeCircuitRef !== null && !activeCircuitRef.main;

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    status,
    currentTick,
    getCellStates,
    getInstanceError,
    getConsoleValues,
    start,
    pause,
    stop,
    buttonStates,
    pressButton,
    releaseButton,
  } = useSimulation(simulatorFactory);
  const consoleManagement = useConsoleManagement();
  const activePanel = panels.find((p) => p.id === activePanelId);
  const activeConsolePanel =
    activePanel?.kind === 'console' ? activePanel : null;
  // グリッドはルートのボタンだけを扱う（キーは posKey）。インスタンスの中のボタンはコンソールから押す
  const rootButtonStates = useMemo(
    () => rootButtonStatesOf(buttonStates),
    [buttonStates]
  );
  const pressRootButton = useCallback(
    (pos: Pos) => pressButton({ instance: '', pos }),
    [pressButton]
  );
  const releaseRootButton = useCallback(
    (pos: Pos) => releaseButton({ instance: '', pos }),
    [releaseButton]
  );
  // インスタンスタブは読み取り専用。シミュレーション中（実行中・一時停止中）はどのタブも編集させない。
  // 編集のハンドラは入口で拒否し、モードを View として扱う
  const panelReadOnly = useAtomValue(activePanelReadOnlyAtom);
  const editLocked = useAtomValue(editLockedAtom);
  const readOnly = panelReadOnly || editLocked;
  const effectiveMode = readOnly ? 'view' : mode;
  useProjectValidation(circuitValidator);
  const defManagement = useDefManagement({ onError: setErrorMessage });
  const store = useStore();
  const isReadOnlyPanelId = useCallback(
    (panelId: string) => {
      const panel = store.get(panelsAtom).find((p) => p.id === panelId);
      return panel ? isReadOnlyPanel(panel) : false;
    },
    [store]
  );
  const moduleOps = useModuleOperations({
    onError: setErrorMessage,
    openCircuit: defManagement.openCircuit,
    isReadOnlyPanel: isReadOnlyPanelId,
  });
  const problems = useAtomValue(problemsAtom);
  const [problemsExpanded, setProblemsExpanded] = useState(false);
  // 問題がなくなったらパネルを閉じる（パネルは消えるので、次の問題で開いたまま出さない）
  const hasNoProblems = problems.length === 0;
  useEffect(() => {
    if (hasNoProblems) setProblemsExpanded(false);
  }, [hasNoProblems]);

  // パンくずの段のクリック。空のパスは Main の編集タブ、それ以外はその階層のインスタンスタブを開く
  const handleNavigateInstance = useCallback(
    (path: string[]) => {
      if (path.length === 0) {
        defManagement.openCircuit(MAIN_CIRCUIT_REF);
        return;
      }
      const defName = resolveInstancePath(store.get(projectAtom), path);
      if (defName === null) return;
      const opened = openInstanceTab(store.get(panelsAtom), defName, path);
      store.set(panelsAtom, opened.panels);
      store.set(activePanelIdAtom, opened.panelId);
    },
    [store, defManagement]
  );

  // Main に問題（Main に付いた問題と、依存先の問題）があれば開始しない
  // 一時停止中のシミュレータは開始時点の回路を持つので、再開は止めない（一時停止中は編集できない）
  const mainBlocked =
    status === 'stopped' && problems.some((p) => p.circuit.main);
  const handleStart = useCallback(() => {
    if (mainBlocked) return;
    // 検証の debounce 中に押された場合に備え、生成に失敗したら理由を出す
    const error = start();
    if (error) setErrorMessage(problemMessage(error.code, error.message));
  }, [mainBlocked, start]);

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
      if (!placementTarget || activeCircuitRef === null || readOnly) return;
      const plan = planPlacement(
        project,
        activeCircuitRef,
        placementTarget,
        pos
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
      project,
      activeCircuitRef,
      circuitInput,
      setCircuitInput,
      readOnly,
    ]
  );

  // UI パーツの配置ハンドラ（Main 回路だけ。定義の中への配置は範囲外）
  const handlePlacePart = useCallback(
    (pos: Pos) => {
      if (readOnly) return;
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
    [activeCircuitRef, circuitInput, partKind, setCircuitInput, readOnly]
  );

  // UI パーツのドラッグ。移動先の制約は配置と同じ（移動先のパーツは外さない）
  const handlePartDragEnd = useCallback(
    (kind: UiPartKind, from: Pos, delta: Pos) => {
      if (readOnly) return;
      const result = moveUiPart(circuitInput, kind, from, {
        x: from.x + delta.x,
        y: from.y + delta.y,
      });
      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }
      setCircuitInput(result.circuitInput);
    },
    [circuitInput, setCircuitInput, readOnly]
  );

  // サブ回路のポート列再配置ハンドラ（サブ回路タブがアクティブなときのみ動作）
  const handlePlacePort = useCallback(
    (portType: 'input' | 'output', pos: Pos) => {
      if (activeCircuitRef === null || activeCircuitRef.main || readOnly) {
        return;
      }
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
    [activeCircuitRef, project, setProject, readOnly]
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
  const [contextMenu, setContextMenu] = useState<
    | {
        x: number;
        y: number;
        kind: 'cells';
        /** 右クリックしたセル（貼り付けを始める位置）。求められなければ null */
        cell: Pos | null;
      }
    | {
        x: number;
        y: number;
        kind: 'module';
        /** メニューの対象（パネルと添字） */
        module: { panelId: string; index: number };
      }
    | null
  >(null);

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

  const handleCopy = useCallback(() => {
    const data = copySelection(circuitInput, viewSelectedCells);
    // コピーできるワイヤがなければクリップボードを変えない（空のクリップボードで Paste が空振りしないように）
    if (data.wires.length === 0) return;
    setClipboard(data);
  }, [viewSelectedCells, circuitInput, setClipboard]);

  // 貼り付けは、確定するまで回路に書き込まない「浮かせた」状態で始める
  const paste = usePasteSession({
    activePanelId,
    readOnly,
    effectiveMode,
    onEditError: setErrorMessage,
  });
  const pasteHandlers = useMemo(
    () => ({
      onMoveBy: paste.moveBy,
      onCommit: (fromClick: boolean) => {
        paste.commit({ reportError: fromClick });
      },
      onCancel: paste.cancel,
    }),
    [paste.moveBy, paste.commit, paste.cancel]
  );

  // バグ修正: 旧実装は `!contextMenu` なら何もせず（メニュー以外から呼べない）、
  // 貼り付け先は常にグリッド座標 (0, 0) だった（表示中の場所と無関係で、原点付近が埋まっていれば必ず失敗）。
  // 右クリックしたセルを左上として浮かせ、利用者が位置を決めてから確定する
  const handlePasteAt = useCallback(
    (cell: Pos | null) => {
      if (cell === null) return;
      paste.start(cell);
    },
    [paste.start]
  );

  // ワイヤの削除に続けて、選択したセルを作るコンポーネント（全種類）を取り除く。どちらかが変われば書き戻す
  const deleteWithComponents = useCallback(
    (deleteWires: (input: CircuitJson, cells: Pos[]) => CircuitJson | null) => {
      if (viewSelectedCells.length === 0 || readOnly) return;
      const afterWires = deleteWires(circuitInput, viewSelectedCells);
      const base = afterWires ?? circuitInput;
      const afterComponents = removeComponentsAt(base, viewSelectedCells);
      const updated = afterComponents ?? afterWires;
      if (updated !== null) setCircuitInput(updated);
    },
    [viewSelectedCells, circuitInput, setCircuitInput, readOnly]
  );

  // 削除（選択の中のワイヤと、選択したセルのコンポーネント）
  const handleDelete = useCallback(
    () => deleteWithComponents(deleteSelectedWires),
    [deleteWithComponents]
  );

  // 関連するWireも削除（選択に関わるワイヤと、選択したセルのコンポーネント）
  const handleDeleteWithRelated = useCallback(
    () => deleteWithComponents(deleteRelatedWires),
    [deleteWithComponents]
  );

  // サイドバーの「開いている」印は編集タブだけを数える（インスタンスタブは定義を編集しない）
  const openCircuitRefs = useMemo(
    () =>
      panels.flatMap((p) =>
        isCircuitPanel(p) && !isInstancePanel(p) ? [p.circuitRef] : []
      ),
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

  // サブ回路の追加。シミュレーション中はダイアログを開かない
  const handleOpenAddSubCircuit = useCallback(() => {
    if (editLocked) {
      setErrorMessage(EDIT_LOCK_MESSAGES.simulation);
      return;
    }
    setIsDialogOpen(true);
  }, [editLocked]);

  const handleAddSubCircuit = useCallback(
    (name: string, inputCount: number, outputCount: number) => {
      setIsDialogOpen(false);
      // ダイアログを開いたまま開始された場合は editProjectAtom が拒否する。理由を出し、タブを開かない
      const reason = setProject(
        addSubCircuit(project, name, inputCount, outputCount)
      );
      if (reason !== null) {
        setErrorMessage(reason);
        return;
      }
      const newRef: CircuitRef = { main: false, id: name };
      const { panels: newPanels, panelId } = openCircuitTab(panels, newRef);
      setPanels(newPanels);
      setActivePanelId(panelId);
    },
    [project, panels, setProject, setPanels, setActivePanelId]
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
      consoleManagement.clearSelectionOfPanel(id);
      if (id === activePanelId) {
        if (result.length > 0) {
          const idx = panels.findIndex((p) => p.id === id);
          const nextPanel = result[Math.min(idx, result.length - 1)];
          setActivePanelId(nextPanel.id);
        } else {
          setActivePanelId(null);
        }
      }
      // タブを閉じても実行は続ける（シミュレータはタブと無関係に Main 回路を動かす）
    },
    [panels, activePanelId, setPanels, setActivePanelId, consoleManagement]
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

  // キーで起こした操作。可否（モード・読み取り専用・選択）はここで判断する。処理したら true
  // （浮かせた貼り付けのキーは useGridInteraction が先に処理する）
  const keymap = useAtomValue(keymapAtom);
  const handleKeyCommand = useCallback(
    (command: KeyCommand): boolean => {
      if (activePanelId === null) return false;
      const clearSelection = () => {
        setViewSelectedCells([]);
        moduleOps.clear();
      };
      switch (command.kind) {
        case 'cancel':
          // 読み取り専用のタブは常に View 扱い（effectiveMode）なので、編集モードを View に戻さない
          if (effectiveMode !== 'view') handleModeChange('view');
          else clearSelection();
          return true;
        case 'clear-selection':
          clearSelection();
          return true;
        case 'delete-selection':
          if (effectiveMode !== 'view' && effectiveMode !== 'delete') {
            return false;
          }
          if (moduleOps.handleKey(activePanelId, { kind: 'delete' })) {
            return true;
          }
          if (
            readOnly ||
            effectiveMode !== 'view' ||
            viewSelectedCells.length === 0
          ) {
            return false;
          }
          handleDelete();
          return true;
        case 'move-selection':
          if (effectiveMode !== 'view') return false;
          return moduleOps.handleKey(activePanelId, {
            kind: 'move',
            delta: command.delta,
          });
        case 'copy':
          if (effectiveMode !== 'view') return false;
          handleCopy();
          return true;
        case 'paste':
          // 可否（クリップボード・読み取り専用・モード）と中央寄せは usePasteSession が判断する
          if (!command.anchor) return false;
          return paste.start(command.anchor, { centered: command.centered });
        case 'select-all':
          if (effectiveMode !== 'view') return false;
          setViewSelectedCells(store.get(circuitAtom).cells);
          moduleOps.clear();
          return true;
        case 'open-help':
          store.set(helpOpenAtom, true);
          return true;
        case 'confirm':
          return false;
      }
    },
    [
      activePanelId,
      effectiveMode,
      readOnly,
      viewSelectedCells,
      moduleOps,
      handleDelete,
      handleCopy,
      paste.start,
      store,
      setViewSelectedCells,
      handleModeChange,
    ]
  );

  // グリッドのモジュールの層（React.memo）に届くコールバック。useGridInteraction の moduleHandlers の deps に入るので、
  // パンのたびに作り直さない。moduleOps は毎回新しいオブジェクトなので、useCallback 済みの関数を取り出して deps に入れる
  const { select: selectModule, activateAt: activateModuleAt } = moduleOps;
  const handleSelectModule = useCallback(
    (index: number) => {
      if (activePanelId !== null) selectModule(activePanelId, index);
    },
    [activePanelId, selectModule]
  );
  const handleModuleDoubleClick = useCallback(
    (index: number) => {
      if (activePanelId !== null) activateModuleAt(activePanelId, index);
    },
    [activePanelId, activateModuleAt]
  );
  const handleModuleContextMenu = useCallback(
    (index: number, e: React.MouseEvent) => {
      if (activePanelId === null) return;
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        kind: 'module',
        module: { panelId: activePanelId, index },
      });
    },
    [activePanelId]
  );

  return (
    <div className={styles.container}>
      <Toolbar
        mode={mode}
        onModeChange={handleModeChange}
        cellSize={cellSize}
        onCellSizeChange={setCellSize}
        placementCandidates={candidates}
        placementTarget={placementTarget}
        onPlacementTargetChange={setPlacementTarget}
        isSubCircuit={isSubCircuit}
        readOnly={readOnly}
        readOnlyReason={
          panelReadOnly
            ? EDIT_LOCK_MESSAGES.readOnlyInstance
            : EDIT_LOCK_MESSAGES.simulation
        }
        partKind={partKind}
        onPartKindChange={setPartKind}
        disabledReason={
          activeConsolePanel ? EDIT_LOCK_MESSAGES.consoleTab : undefined
        }
      />
      <div className={styles.body}>
        <ResizablePanel
          side="start"
          initialWidth={SIDEBAR_WIDTH.initial}
          minWidth={SIDEBAR_WIDTH.min}
          maxWidth={SIDEBAR_WIDTH.max}
          handleLabel="サイドバーの幅"
        >
          <CircuitListSidebar
            circuitRefs={circuitRefs}
            activeCircuitRef={activeCircuitRef}
            openCircuitRefs={openCircuitRefs}
            onCircuitSelect={handleCircuitSelect}
            onAddSubCircuit={handleOpenAddSubCircuit}
            onDeleteSubCircuit={defManagement.requestDelete}
            defSummaries={defSummaries}
            hasProblem={hasProblem}
            lockedReason={editLocked ? EDIT_LOCK_MESSAGES.simulation : null}
          >
            <ConsoleListSection
              consoles={consoleManagement.consoles}
              activeConsoleRef={consoleManagement.activeConsoleRef}
              openConsoleRefs={consoleManagement.openConsoleRefs}
              onSelect={consoleManagement.open}
              onAdd={consoleManagement.add}
              onRemove={consoleManagement.requestRemove}
              hasProblem={consoleManagement.hasProblem}
            />
          </CircuitListSidebar>
        </ResizablePanel>
        <div className={styles.editor}>
          <TabBar
            panels={panels}
            activePanelId={activePanelId}
            onTabSelect={setActivePanelId}
            onTabClose={handleTabClose}
            hasProblem={hasProblem}
            consoleName={consoleManagement.displayName}
            consoleHasProblem={consoleManagement.hasProblem}
          />
          <div className={styles.gridArea}>
            {activeConsolePanel && (
              <ConsoleContainer
                // タブごとに状態（スナップの刻み・ドラッグ）を分ける
                key={activeConsolePanel.id}
                panel={activeConsolePanel}
                keymap={keymap}
                simulationStatus={status}
                getConsoleValues={getConsoleValues}
                buttonStates={buttonStates}
                onButtonPress={pressButton}
                onButtonRelease={releaseButton}
                onEditError={setErrorMessage}
              />
            )}
            {activePanelId !== null && !activeConsolePanel && (
              <PaneContainer
                activePanelId={activePanelId}
                getCellStates={getCellStates}
                mode={effectiveMode}
                readOnly={panelReadOnly}
                editLocked={editLocked}
                getInstanceError={getInstanceError}
                simulationStatus={status}
                buttonStates={rootButtonStates}
                onButtonPress={pressRootButton}
                onButtonRelease={releaseRootButton}
                onPlaceModule={handlePlaceModule}
                onPlaceInputPort={handlePlaceInputPort}
                onPlaceOutputPort={handlePlaceOutputPort}
                onPlacePart={handlePlacePart}
                onEditError={setErrorMessage}
                onSelectModule={handleSelectModule}
                onModuleDragEnd={(index, delta) =>
                  moduleOps.dragMove(activePanelId, index, delta)
                }
                onModuleDoubleClick={handleModuleDoubleClick}
                onPartDragEnd={handlePartDragEnd}
                onModuleContextMenu={handleModuleContextMenu}
                onKeyCommand={handleKeyCommand}
                keymap={keymap}
                pasteHandlers={pasteHandlers}
                onNavigateInstance={handleNavigateInstance}
                onContextMenu={(e, cell) => {
                  if (effectiveMode !== 'view') return;
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    kind: 'cells',
                    cell,
                  });
                }}
                onClearSelection={() => setViewSelectedCells([])}
              />
            )}
          </div>
        </div>
        <ResizablePanel
          side="end"
          initialWidth={INSPECTOR_WIDTH.initial}
          minWidth={INSPECTOR_WIDTH.min}
          maxWidth={INSPECTOR_WIDTH.max}
          handleLabel="Inspector の幅"
        >
          <InspectorContainer
            defManagement={defManagement}
            moduleOps={moduleOps}
            getCellStates={getCellStates}
            tick={status === 'stopped' ? null : currentTick}
          />
        </ResizablePanel>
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
        onStart={handleStart}
        onPause={pause}
        onStop={stop}
        blocked={mainBlocked}
        onShowProblems={() => setProblemsExpanded(true)}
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
      <DeleteConsoleDialog
        target={consoleManagement.deleteTarget}
        onClose={consoleManagement.closeDelete}
        onConfirm={consoleManagement.confirmDelete}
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
                  readOnly,
                  openInstanceDisabledReason:
                    moduleOps.openInstanceDisabledReason(
                      contextMenu.module.panelId,
                      contextMenu.module.index
                    ),
                  onOpenDef: moduleOps.openDef,
                  onOpenInstance: () =>
                    moduleOps.openInstanceAt(
                      contextMenu.module.panelId,
                      contextMenu.module.index
                    ),
                  deleteShortcut: shortcutOf(
                    keymap,
                    'delete-selection',
                    currentKeyLabelPlatform()
                  ),
                  onRename: moduleOps.focusName,
                  onRemove: () => moduleOps.remove(),
                  onRemoveWithWires: () =>
                    moduleOps.remove({ withWires: true }),
                })
              : cellMenuGroups({
                  readOnly,
                  hasSelection: viewSelectedCells.length > 0,
                  canCopy:
                    collectSelectedWires(circuitInput, viewSelectedCells)
                      .length > 0,
                  hasClipboard: clipboard !== null,
                  shortcuts: {
                    copy: shortcutOf(keymap, 'copy', currentKeyLabelPlatform()),
                    paste: shortcutOf(
                      keymap,
                      'paste',
                      currentKeyLabelPlatform()
                    ),
                    delete: shortcutOf(
                      keymap,
                      'delete-selection',
                      currentKeyLabelPlatform()
                    ),
                  },
                  onCopy: handleCopy,
                  onPaste: () => handlePasteAt(contextMenu.cell),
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
