import React, { useCallback, useMemo } from 'react';
import { useAtom, useAtomValue } from 'jotai';
import type { DefJson } from 'lgcell2-core';
import type { CellStateMap, CircuitRef, PanelId } from '../types/circuit';
import { InspectorInstanceSection } from '../components/InspectorInstanceSection';
import {
  activePanelIdAtom,
  findCircuitPanel,
  panelsAtom,
} from '../stores/panelAtom';
import { posKey } from '../utils/gridGeometry';
import { activeCircuitRefAtom, circuitAtom } from '../stores/circuitAtom';
import { projectAtom } from '../stores/projectAtom';
import { problemsAtom } from '../stores/problem-atom';
import { editLockedAtom } from '../stores/simulation-atom';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';
import { inspectorFocusRequestAtom } from '../stores/selectionAtom';
import { layoutOf } from '../utils/module-geometry';
import { InspectorModuleSection } from '../components/InspectorModuleSection';
import {
  InspectorPortlessModules,
  type PortlessModule,
} from '../components/InspectorPortlessModules';
import type { UseModuleOperationsResult } from '../hooks/use-module-operations';
import { findDefUsages, getDef } from '../utils/circuitDefs';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { InspectorPanel } from '../components/InspectorPanel';
import { InspectorCircuitSection } from '../components/InspectorCircuitSection';
import {
  InspectorDefSection,
  type DefUsageView,
} from '../components/InspectorDefSection';
import { Button } from '../components/ui/Button';
import type { UseDefManagementResult } from '../hooks/use-def-management';
import { useConsoleEditing } from '../hooks/use-console-editing';
import { InspectorConsoleSection } from '../components/InspectorConsoleSection';
import { consoleDisplayName } from '../utils/console-store';
import type { ConsolePanelState } from '../types/circuit';

/** コンソールのパネルの Inspector。編集操作は ConsoleContainer と同じ useConsoleEditing を通す */
function ConsoleInspector({
  panel,
}: {
  panel: ConsolePanelState;
}): React.ReactNode {
  const editing = useConsoleEditing(panel);
  const { layout } = editing;
  if (!layout) {
    return (
      <InspectorPanel heading="コンソール" title={panel.consoleRef.name} />
    );
  }
  return (
    <InspectorPanel heading="コンソール" title={consoleDisplayName(layout)}>
      <InspectorConsoleSection
        layout={layout}
        problems={editing.problems}
        selectedIndex={editing.selectedIndex}
        targets={editing.targets}
        readOnly={panel.mode !== 'edit'}
        onSelect={editing.select}
        onSetTitle={editing.setTitle}
        onSetViewport={editing.setViewport}
        onUpdate={editing.update}
        onReorder={editing.reorder}
        onRemove={editing.remove}
      />
    </InspectorPanel>
  );
}

export interface InspectorContainerProps {
  /** 定義の管理のハンドラ（CircuitContainer の useDefManagement の戻り値） */
  defManagement: Pick<
    UseDefManagementResult,
    'portErrors' | 'setPortCount' | 'openRename' | 'openCircuit'
  >;
  /** モジュールの操作のハンドラ（CircuitContainer の useModuleOperations の戻り値） */
  moduleOps: Pick<
    UseModuleOperationsResult,
    | 'selected'
    | 'rename'
    | 'reshape'
    | 'remove'
    | 'removeAt'
    | 'openDef'
    | 'openInstanceAt'
    | 'openInstanceDisabledReason'
  >;
  /** パネルの表示値（useSimulation） */
  getCellStates: (panelId: PanelId) => CellStateMap;
  /** 値の tick。停止中は null */
  tick: number | null;
}

/** 列の説明。「x=0（y=0〜1）」、空なら「なし」 */
function describeColumn(column: [number, number][]): string {
  if (column.length === 0) return 'なし';
  const [x, top] = column[0];
  const bottom = column[column.length - 1][1];
  return top === bottom
    ? `x=${x}（y=${top}）`
    : `x=${x}（y=${top}〜${bottom}）`;
}

function describeBand(def: DefJson): string {
  return `入力列 ${describeColumn(def.in)} 〜 出力列 ${describeColumn(def.out)}`;
}

/**
 * InspectorContainer — アクティブなパネル・プロジェクト・問題を読み、Inspector に出すセクションを決める。
 * 操作のハンドラは props で受け取る（状態を二重に持たないため）
 */
export function InspectorContainer({
  defManagement,
  moduleOps,
  getCellStates,
  tick,
}: InspectorContainerProps): React.ReactNode {
  const panels = useAtomValue(panelsAtom);
  const ref = useAtomValue(activeCircuitRefAtom);
  const activePanelId = useAtomValue(activePanelIdAtom);
  const [focusRequest, setFocusRequest] = useAtom(inspectorFocusRequestAtom);
  const consumeFocusRequest = useCallback(
    () => setFocusRequest(null),
    [setFocusRequest]
  );
  const project = useAtomValue(projectAtom);
  const problems = useAtomValue(problemsAtom);
  const circuit = useAtomValue(circuitAtom);
  // シミュレーション中は、押す前に編集できないとわかるよう編集のコントロールを無効にする（ガードは editProjectAtom）
  const lockedReason = useAtomValue(editLockedAtom)
    ? EDIT_LOCK_MESSAGES.simulation
    : null;

  const defName = ref && !ref.main ? ref.id : null;
  const usages = useMemo((): DefUsageView[] => {
    if (defName === null) return [];
    return findDefUsages(project, defName).map((u) => ({
      ...u,
      names: (resolveCircuitInput(project, u.host).modules ?? []).flatMap(
        (m) => (m.def === defName && m.name ? [m.name] : [])
      ),
    }));
  }, [project, defName]);

  // コンソールのパネルでは activeCircuitRefAtom が null なので、その判定より前に見る
  const activeAny = panels.find((p) => p.id === activePanelId);
  if (activeAny && activeAny.kind === 'console') {
    return <ConsoleInspector key={activeAny.id} panel={activeAny} />;
  }

  if (ref === null) {
    return <InspectorPanel heading="Inspector" title="タブがありません" />;
  }

  // インスタンスタブは読み取り専用のインスタンスのセクションだけを出す
  const activePanel =
    activePanelId === null
      ? undefined
      : findCircuitPanel(panels, activePanelId);
  const instancePath = activePanel?.instancePath;
  if (activePanel && instancePath && !ref.main) {
    const def = getDef(project, ref.id);
    const values = getCellStates(activePanel.id);
    const valueAt = ([x, y]: [number, number]) => values.get(posKey(x, y));
    return (
      <InspectorPanel
        heading="インスタンス"
        title={instancePath[instancePath.length - 1]}
      >
        <InspectorInstanceSection
          path={instancePath}
          defName={ref.id}
          inputValues={(def?.in ?? []).map(valueAt)}
          outputValues={(def?.out ?? []).map(valueAt)}
          tick={tick}
          onOpenDef={() => defManagement.openCircuit(ref)}
        />
      </InspectorPanel>
    );
  }

  // モジュールを選んでいれば、モジュールのプロパティを出す
  const selected = moduleOps.selected;
  if (selected && selected.panelId === activePanelId) {
    const m = selected.module;
    return (
      <InspectorPanel heading="モジュール" title={m.name ?? '（名前なし）'}>
        <InspectorModuleSection
          key={`${selected.panelId}:${selected.index}`}
          def={m.def}
          name={m.name ?? null}
          inputPorts={m.in.map(([x, y]) => ({ x, y }))}
          outputPorts={m.out.map(([x, y]) => ({ x, y }))}
          layout={layoutOf(m)}
          onOpenDef={moduleOps.openDef}
          // 欄が表示しているモジュール（この描画の選択）を渡す。確定の前に選択が変わっても、別のモジュールに書かない
          onRename={(name) => moduleOps.rename(selected, name)}
          onReshape={(layout) => moduleOps.reshape(selected, layout)}
          onRemove={() => moduleOps.remove()}
          onOpenInstance={() =>
            moduleOps.openInstanceAt(selected.panelId, selected.index)
          }
          openInstanceDisabledReason={moduleOps.openInstanceDisabledReason(
            selected.panelId,
            selected.index
          )}
          focusNameRequested={focusRequest === 'instance-name'}
          onFocusRequestConsumed={consumeFocusRequest}
          lockedReason={lockedReason}
        />
      </InspectorPanel>
    );
  }

  const body = resolveCircuitInput(project, ref);
  const portless: PortlessModule[] = (body.modules ?? []).flatMap((m, index) =>
    m.in.length === 0 && m.out.length === 0
      ? [{ index, name: m.name ?? null, def: m.def }]
      : []
  );
  const portlessList = (
    <InspectorPortlessModules
      modules={portless}
      onRemove={(index) => moduleOps.removeAt(ref, index)}
      lockedReason={lockedReason}
    />
  );

  if (ref.main) {
    return (
      <InspectorPanel heading="回路" title="Main">
        <InspectorCircuitSection
          cellCount={circuit.cells.length}
          wireCount={body.wires.length}
          moduleCount={(body.modules ?? []).length}
        >
          {portlessList}
        </InspectorCircuitSection>
      </InspectorPanel>
    );
  }

  const def = getDef(project, ref.id);
  if (!def) return <InspectorPanel heading="定義" title={ref.id} />;
  const errors = defManagement.portErrors;
  const sameDef = (r: CircuitRef) => !r.main && r.id === ref.id;
  const bandProblems = problems
    .filter(
      (p) => sameDef(p.circuit) && p.code === 'sub-cell-outside-band' && p.pos
    )
    .map((p) => `(${p.pos!.x}, ${p.pos!.y}) が帯の外です`);

  return (
    <InspectorPanel
      heading="定義"
      title={ref.id}
      titleAction={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => defManagement.openRename(ref.id)}
          disabled={lockedReason !== null}
          title={lockedReason ?? undefined}
        >
          名前を変更
        </Button>
      }
    >
      <InspectorDefSection
        inCount={def.in.length}
        outCount={def.out.length}
        onPortCountChange={(side, count) =>
          defManagement.setPortCount(ref.id, side, count)
        }
        portErrors={
          errors && errors.name === ref.id
            ? { in: errors.in, out: errors.out }
            : { in: [], out: [] }
        }
        band={describeBand(def)}
        bandProblems={bandProblems}
        usages={usages}
        onOpenUsage={defManagement.openCircuit}
        lockedReason={lockedReason}
      >
        {portlessList}
      </InspectorDefSection>
    </InspectorPanel>
  );
}
