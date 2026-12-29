import React, { useMemo, useRef } from 'react';
import { useAtom, useAtomValue, type PrimitiveAtom } from 'jotai';
import { panelsAtom, panelAtomsAtom } from '../stores/panelAtom';
import { cellFromEvent, useGridInteraction } from '../hooks/useGridInteraction';
import { PaneAtomsContext } from '../hooks/PaneAtomsContext';
import { usePaneScopedAtoms } from '../hooks/usePaneScopedAtoms';
import { GridView } from '../components/GridView';
import { problemsAtom } from '../stores/problem-atom';
import { usePlacementPreview } from '../hooks/use-placement-preview';
import type { FloatingPasteHandlers } from '../hooks/useGridInteraction';
import type { KeyCommand, Keymap } from '../utils/keymap';
import type { InstanceError } from '../hooks/useSimulation';
import { InstanceBreadcrumb } from '../components/InstanceBreadcrumb';
import { resolveInstancePath } from '../utils/circuitResolver';
import styles from './PaneContainer.module.scss';
import { projectAtom } from '../stores/projectAtom';
import { selectedModuleViewAtom } from '../stores/selectionAtom';
import {
  checkModuleEdit,
  movedPorts,
  planPaste,
} from '../services/circuitOperations';
import { pasteSessionAtom } from '../stores/paste-atom';
import { circuitRefEquals, isCircuitPanel } from '../types/circuit';
import type {
  ButtonStateMap,
  CircuitPanelState,
  PanelId,
  PanelState,
  Pos,
  EditorMode,
  SimulationStatus,
  UiPartKind,
} from '../types/circuit';

export interface PaneContainerProps {
  activePanelId: PanelId;
  getCellStates: (id: PanelId) => Map<string, boolean>;
  mode: EditorMode;
  /** アクティブなパネルが読み取り専用（インスタンスタブ）か */
  readOnly?: boolean;
  /** シミュレーション中で編集できないか。readOnly と違い、表示（ポート列・問題の印）は変えない */
  editLocked?: boolean;
  /** インスタンスタブの値を求められなかった理由（useSimulation） */
  getInstanceError?: (id: PanelId) => InstanceError | null;
  simulationStatus?: SimulationStatus;
  /** シミュレータが持つルートのボタン（useSimulation） */
  buttonStates?: ButtonStateMap;
  onButtonPress?: (pos: Pos) => void;
  onButtonRelease?: (pos: Pos) => void;
  /** パンくずの段のクリック。空のパスは Main */
  onNavigateInstance?: (path: string[]) => void;
  onPlaceModule?: (pos: Pos) => void;
  onPlaceInputPort?: (pos: Pos) => void;
  onPlaceOutputPort?: (pos: Pos) => void;
  onPlacePart?: (pos: Pos) => void;
  onEditError?: (message: string) => void;
  onSelectModule?: (index: number) => void;
  onModuleDragEnd?: (index: number, delta: Pos) => void;
  onModuleDoubleClick?: (index: number) => void;
  onModuleContextMenu?: (index: number, event: React.MouseEvent) => void;
  /** UI パーツのドラッグを離した（View モード・編集できるとき） */
  onPartDragEnd?: (kind: UiPartKind, from: Pos, delta: Pos) => void;
  /** キーで起こした操作。処理したら true（useGridInteraction の onKeyCommand） */
  onKeyCommand?: (command: KeyCommand) => boolean;
  /** 入力と操作の対応 */
  keymap?: Keymap;
  /** 浮かせた貼り付けへの操作（usePasteSession）。このパネルで浮かせているときに使う */
  pasteHandlers?: FloatingPasteHandlers;
  /**
   * セルのコンテキストメニュー。cell は右クリックしたセル（求められなければ null）。
   * 浮かせた貼り付けの操作の直後・浮かせている間は呼ばない
   */
  onContextMenu: (event: React.MouseEvent, cell: Pos | null) => void;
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
  const panel = panelIndex >= 0 ? panels[panelIndex] : null;

  // 回路のパネルだけを描く（コンソールのパネルは ConsoleContainer が描く）
  if (!panelAtom || !panel || !isCircuitPanel(panel)) {
    return null;
  }
  return <PaneInner {...props} panelAtom={panelAtom} panel={panel} />;
}

interface PaneInnerProps extends PaneContainerProps {
  panelAtom: PrimitiveAtom<PanelState>;
  /** panelAtom の今の値（外側が回路のパネルであることを確かめたもの） */
  panel: CircuitPanelState;
}

/** 1 ペイン分の描画。回路入力は panel.circuitRef を起点にペインスコープ Atom から取得する */
function PaneInner({
  panelAtom,
  panel,
  activePanelId,
  getCellStates,
  mode,
  readOnly = false,
  editLocked = false,
  getInstanceError,
  simulationStatus = 'stopped',
  onNavigateInstance,
  buttonStates,
  onButtonPress,
  onButtonRelease,
  onPlaceModule,
  onPlaceInputPort,
  onPlaceOutputPort,
  onPlacePart,
  onEditError,
  onSelectModule,
  onModuleDragEnd,
  onModuleDoubleClick,
  onModuleContextMenu,
  onPartDragEnd,
  onKeyCommand,
  keymap,
  pasteHandlers,
  onContextMenu,
}: PaneInnerProps): React.ReactNode {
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
  const pasteSession = useAtomValue(pasteSessionAtom);
  const floatingSession =
    pasteSession?.panelId === panel.id ? pasteSession : null;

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
    onSelectModule,
    onModuleDragEnd,
    onModuleDoubleClick,
    onModuleContextMenu,
    onPartDragEnd,
    onKeyCommand,
    keymap,
    readOnly: readOnly || editLocked,
    floating: floatingSession && pasteHandlers ? pasteHandlers : null,
  });
  const project = useAtomValue(projectAtom);
  const selectedModule = useAtomValue(selectedModuleViewAtom);
  const selectedIndex =
    selectedModule?.panelId === panel.id ? selectedModule.index : null;
  // ドラッグ中は移動先をゴーストで描く（置けるかどうかは移動と同じ検査）
  const drag = interaction.moduleDrag;
  const dragGhost = useMemo(() => {
    if (!drag) return null;
    const m = circuitInput.modules?.[drag.index];
    if (!m) return null;
    const ports = movedPorts(m, drag.delta);
    return {
      ports,
      check: checkModuleEdit(project, panel.circuitRef, drag.index, ports),
      title: m.name ?? m.def,
    };
  }, [drag, circuitInput, project, panel.circuitRef]);

  // グリッドの上の通知（値を表示しない理由など）
  const instanceError = getInstanceError?.(panel.id) ?? null;
  const isRootPanel = panel.circuitRef.main && !panel.instancePath;
  const path = panel.instancePath ?? null;
  const notice = useMemo(() => {
    if (path) {
      const resolved = resolveInstancePath(project, path);
      if (
        resolved === null ||
        panel.circuitRef.main ||
        resolved !== panel.circuitRef.id
      ) {
        return `インスタンス ${path.join('/')} が見つかりません`;
      }
      if (simulationStatus === 'stopped') {
        return 'シミュレーションを開始すると値を表示します';
      }
      if (instanceError === 'stale') {
        return '開始後に追加・改名されたインスタンスです。stop して開始し直すと表示します';
      }
      return null;
    }
    if (!panel.circuitRef.main && simulationStatus !== 'stopped') {
      return '定義のタブでは値を表示しません。インスタンスを開くと値を表示できます';
    }
    return null;
  }, [path, project, simulationStatus, instanceError, panel.circuitRef]);
  const preview = usePlacementPreview(interaction.hoverCell, panel.circuitRef);

  // 浮かせた貼り付けを表示する位置で計算する（ドラッグ中のずれを含む）。tick ごとの再描画で計算し直さない
  const pasteDrag = interaction.pasteDrag;
  const pastePlan = useMemo(
    () =>
      floatingSession
        ? planPaste(project, panel.circuitRef, floatingSession.clipboard, {
            x: floatingSession.anchor.x + (pasteDrag?.x ?? 0),
            y: floatingSession.anchor.y + (pasteDrag?.y ?? 0),
          })
        : null,
    [floatingSession, project, panel.circuitRef, pasteDrag]
  );

  // コンテキストメニュー。ブラウザのメニューは常に出さない。
  // 浮かせている間と、浮かせた貼り付けを直前の mousedown（右クリック・macOS の Ctrl+クリック）で
  // 取り消した直後は、セルのメニューを開かない
  const consumeSuppression = interaction.consumeContextMenuSuppression;
  const handleContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    const suppressed = consumeSuppression();
    if (suppressed || floatingSession) return;
    onContextMenu(event, cellFromEvent(event, svgRef, panel.cellSize, offset));
  };

  return (
    <PaneAtomsContext.Provider value={paneAtoms}>
      <div className={styles.pane}>
        {path && !panel.circuitRef.main && (
          <InstanceBreadcrumb
            path={path}
            defName={panel.circuitRef.id}
            onNavigate={(depth) => onNavigateInstance?.(path.slice(0, depth))}
          />
        )}
        <GridView
          circuit={circuit}
          cellStates={cellStates}
          selectedCells={interaction.selectedCells}
          handleCellClick={interaction.handleCellClick}
          handleBackgroundClick={interaction.handleBackgroundClick}
          onSurfaceClick={interaction.handleSurfaceClick}
          cellSize={panel.cellSize}
          selectionRect={interaction.selectionRect}
          isDragging={interaction.isDragging}
          containerHandlers={interaction.containerHandlers}
          svgHandlers={interaction.svgHandlers}
          svgRef={svgRef}
          onContextMenu={handleContextMenu}
          panelId={panel.id}
          problems={problems}
          ghost={
            dragGhost ??
            (preview && {
              ports: preview.ports,
              check: preview.check,
              title: preview.defName,
            })
          }
          pasteGhost={pastePlan}
          focusToken={floatingSession?.startId ?? null}
          keymap={keymap}
          selectedModuleIndex={selectedIndex}
          draggingModuleIndex={drag?.index ?? null}
          moduleHandlers={interaction.moduleHandlers}
          partHandlers={interaction.partHandlers}
          partDrag={interaction.partDrag}
          notice={notice}
          readOnly={readOnly}
          // ボタンはルート（Main の編集タブ）のもの。定義のタブの UI パーツは座標系が違うので渡さない。
          // 押す・離すは View モードだけ（ほかのモードのクリックは配置・ワイヤの編集に使う）。
          // 浮かせた貼り付けの間も押させない（ボタンが mousedown・click を止めるので、確定のクリックが届かなくなる）
          {...(isRootPanel && {
            buttonStates,
            ...(mode === 'view' &&
              !floatingSession && { onButtonPress, onButtonRelease }),
          })}
        />
      </div>
    </PaneAtomsContext.Provider>
  );
}
