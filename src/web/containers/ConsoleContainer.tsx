import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import type { ConsoleComponentJson } from 'lgcell2-core';
import type {
  ButtonRef,
  ButtonStateMap,
  CellStateMap,
  ConsolePanelState,
  PanelId,
  SimulationStatus,
} from '../types/circuit';
import type { ConsolePanelValues } from '../services/panel-values';
import { consoleDisplays } from '../services/console-display';
import { projectAtom } from '../stores/projectAtom';
import { helpOpenAtom } from '../stores/help-atom';
import { useConsoleEditing } from '../hooks/use-console-editing';
import { useConsoleDrag } from '../hooks/use-console-drag';
import {
  DEFAULT_SNAP_STEP,
  keyStep,
  type SnapStep,
} from '../utils/console-geometry';
import {
  resolveKeyCommand,
  toInputModifiers,
  type Keymap,
} from '../utils/keymap';
import { ConsoleHeader } from '../components/ConsoleHeader';
import { ConsoleView } from '../components/ConsoleView';
import styles from './ConsoleContainer.module.scss';

export interface ConsoleContainerProps {
  panel: ConsolePanelState;
  keymap: Keymap;
  simulationStatus: SimulationStatus;
  /** コンソールのパネルの表示値（useSimulation） */
  getConsoleValues: (panelId: PanelId) => ConsolePanelValues | null;
  /** シミュレータが持つすべてのボタン（キーは buttonKey） */
  buttonStates: ButtonStateMap;
  onButtonPress: (ref: ButtonRef) => void;
  onButtonRelease: (ref: ButtonRef) => void;
  /** 編集を拒否した理由を伝える（ErrorPopup に出す） */
  onEditError: (message: string) => void;
}

const NO_CELLS: CellStateMap = new Map();

/**
 * ConsoleContainer — コンソールタブの中身。モード・選択・ドラッグ・キー・パレットを扱い、描画は ConsoleView に任せる。
 * 編集操作は useConsoleEditing（Inspector と共有）を通す
 */
export function ConsoleContainer({
  panel,
  keymap,
  simulationStatus,
  getConsoleValues,
  buttonStates,
  onButtonPress,
  onButtonRelease,
  onEditError,
}: ConsoleContainerProps): React.ReactNode {
  const project = useAtomValue(projectAtom);
  const openHelp = useSetAtom(helpOpenAtom);
  const editing = useConsoleEditing(panel);
  const { layout, selectedIndex } = editing;
  const svgRef = useRef<SVGSVGElement>(null);
  // スナップの刻みはタブの表示設定（JSON に書かない）
  const [snapStep, setSnapStep] = useState<SnapStep>(DEFAULT_SNAP_STEP);
  const edit = panel.mode === 'edit';

  const { setRect, select, remove, moveBy, setMode, add } = editing;
  const commitRect = useCallback(
    (
      index: number,
      component: ConsoleComponentJson,
      rect: Parameters<typeof setRect>[2]
    ) => {
      const reason = setRect(index, component, rect);
      if (reason) onEditError(reason);
    },
    [setRect, onEditError]
  );
  const drag = useConsoleDrag({
    svgRef,
    viewport: layout?.viewport ?? [1, 1],
    snapStep,
    onCommit: commitRect,
  });

  const values = getConsoleValues(panel.id);
  const displays = useMemo(
    () =>
      layout
        ? consoleDisplays(project, layout, editing.problems, panel.mode, {
            status: simulationStatus,
            cells:
              simulationStatus === 'stopped' ? null : (values?.cells ?? null),
            buttonStates,
          })
        : [],
    [
      project,
      layout,
      editing.problems,
      panel.mode,
      simulationStatus,
      values,
      buttonStates,
    ]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const command = resolveKeyCommand(
        keymap,
        { key: e.key, code: e.code, isComposing: e.nativeEvent.isComposing },
        toInputModifiers(e)
      );
      if (!command) return;
      if (command.kind === 'open-help') {
        openHelp(true);
        e.preventDefault();
        return;
      }
      // 操作モードのキー（ボタンの Enter / Space）は ConsoleButton が処理する
      if (!edit) return;
      switch (command.kind) {
        case 'cancel':
        case 'clear-selection':
          drag.cancel();
          select(null);
          break;
        case 'delete-selection':
          if (selectedIndex === null) return;
          drag.cancel();
          remove(selectedIndex);
          break;
        case 'move-selection': {
          if (selectedIndex === null) return;
          drag.cancel();
          const step = keyStep(snapStep);
          moveBy(selectedIndex, [
            command.delta.x * step,
            command.delta.y * step,
          ]);
          break;
        }
        default:
          // copy / paste / select-all / confirm はコンソールでは扱わない（範囲外）
          return;
      }
      e.preventDefault();
    },
    [
      keymap,
      openHelp,
      edit,
      drag,
      select,
      remove,
      moveBy,
      selectedIndex,
      snapStep,
    ]
  );

  if (!layout) {
    return (
      <div className={styles.missing}>
        コンソール「{panel.consoleRef.name}」が見つかりません
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <ConsoleHeader
        mode={panel.mode}
        onModeChange={(mode) => {
          drag.cancel();
          setMode(mode);
        }}
        addDisabledReasons={editing.addDisabledReasons}
        onAdd={add}
        snapStep={snapStep}
        onSnapStepChange={setSnapStep}
      />
      <div
        className={styles.area}
        tabIndex={0}
        aria-label="コンソール"
        data-console-area=""
        onKeyDown={handleKeyDown}
      >
        <ConsoleView
          layout={layout}
          displays={displays}
          mode={panel.mode}
          selectedIndex={selectedIndex}
          preview={
            drag.drag
              ? { index: drag.drag.index, rect: drag.drag.preview }
              : null
          }
          rootCircuit={editing.rootCircuit}
          rootCells={
            simulationStatus === 'stopped'
              ? NO_CELLS
              : (values?.rootCells ?? NO_CELLS)
          }
          svgRef={svgRef}
          onComponentPointerDown={(index, e) => {
            if (!edit || e.button !== 0) return;
            e.stopPropagation();
            select(index);
            const c = layout.components?.[index];
            if (c) drag.begin(index, null, c, e);
          }}
          onHandlePointerDown={(index, handle, e) => {
            if (!edit || e.button !== 0) return;
            e.stopPropagation();
            const c = layout.components?.[index];
            if (c) drag.begin(index, handle, c, e);
          }}
          onBackgroundPointerDown={(e) => {
            if (!edit || e.button !== 0) return;
            select(null);
          }}
          onPointerMove={drag.onPointerMove}
          onPointerUp={drag.onPointerUp}
          onPointerCancel={drag.cancel}
          onPress={onButtonPress}
          onRelease={onButtonRelease}
        />
      </div>
    </div>
  );
}
