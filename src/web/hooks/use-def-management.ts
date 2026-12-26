import { useCallback, useEffect, useState } from 'react';
import { useAtomValue, useStore } from 'jotai';
import type {
  CircuitProblem,
  CircuitRef,
  PanelId,
  PanelState,
  SubCircuitRef,
} from '../types/circuit';
import { circuitRefEquals, isCircuitPanel } from '../types/circuit';
import {
  activePanelIdAtom,
  openCircuitTab,
  panelsAtom,
  renameCircuitRefInPanels,
} from '../stores/panelAtom';
import {
  projectAtom,
  removeDefWithModules,
  renameDef,
  setDefPortCount,
  validateSubCircuitName,
} from '../stores/projectAtom';
import { placementTargetAtom } from '../stores/editorAtom';
import { focusRequestAtom } from '../stores/viewportAtom';
import { findDefUsages } from '../utils/circuitDefs';

/** ポート数の変更を拒否した理由（定義と側ごと） */
export interface PortCountErrors {
  name: string;
  in: string[];
  out: string[];
}

/** 使われている定義の削除の確認 */
export interface DeleteDefTarget {
  name: string;
  usages: { host: CircuitRef; count: number }[];
}

export interface UseDefManagementParams {
  /** シミュレーションが止まっているか */
  isSimulationStopped: boolean;
  /** シミュレーションを止める。定義の削除はモジュールごと消えうるため、実行中ならリセットする */
  resetSimulation: () => void;
}

export interface UseDefManagementResult {
  portErrors: PortCountErrors | null;
  setPortCount: (name: string, side: 'in' | 'out', count: number) => void;
  renameTarget: string | null;
  openRename: (name: string) => void;
  closeRename: () => void;
  submitRename: (from: string, to: string) => void;
  validateRename: (name: string) => string | null;
  deleteTarget: DeleteDefTarget | null;
  /** サイドバーの ×。使われていなければすぐ削除し、使われていれば確認ダイアログを開く */
  requestDelete: (ref: SubCircuitRef) => void;
  closeDelete: () => void;
  confirmDelete: (name: string) => void;
  /** 回路のタブを開いてアクティブにする */
  openCircuit: (ref: CircuitRef) => PanelId;
  /** 問題の回路のタブを開き、セルを中央へ寄せる */
  openProblem: (problem: CircuitProblem) => void;
}

/** ref を指すタブをすべて閉じる。アクティブなタブを閉じたら先頭のタブをアクティブにする */
function closePanelsOf(
  panels: PanelState[],
  activeId: PanelId | null,
  ref: CircuitRef
): { panels: PanelState[]; activeId: PanelId | null } {
  const remaining = panels.filter(
    (p) => !(isCircuitPanel(p) && circuitRefEquals(p.circuitRef, ref))
  );
  if (remaining.length === panels.length) return { panels, activeId };
  const activeRemains = remaining.some((p) => p.id === activeId);
  return {
    panels: remaining,
    activeId: activeRemains ? activeId : (remaining[0]?.id ?? null),
  };
}

/**
 * 定義の管理（ポート数の変更・改名・削除・問題パネルからの移動）のハンドラ。
 * CircuitContainer で 1 回だけ呼び、返したハンドラと状態を props で配る（2 か所で呼ぶとダイアログの状態が二重になるため）。
 * 対象はパネルではなくプロジェクト（定義）なので、インスタンスタブを表示中でも動く
 */
export function useDefManagement({
  isSimulationStopped,
  resetSimulation,
}: UseDefManagementParams): UseDefManagementResult {
  const store = useStore();
  const [portErrors, setPortErrors] = useState<PortCountErrors | null>(null);
  // 拒否の理由は、プロジェクトが変わったら（ポート列を動かして原因を解消したなど）破棄する
  const project = useAtomValue(projectAtom);
  useEffect(() => setPortErrors(null), [project]);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteDefTarget | null>(
    null
  );

  const setPortCount = useCallback(
    (name: string, side: 'in' | 'out', count: number) => {
      const result = setDefPortCount(store.get(projectAtom), name, side, count);
      if (!result.ok) {
        setPortErrors({
          name,
          in: side === 'in' ? result.reasons : [],
          out: side === 'out' ? result.reasons : [],
        });
        return;
      }
      setPortErrors(null);
      store.set(projectAtom, result.project);
    },
    [store]
  );

  const validateRename = useCallback(
    (name: string) => validateSubCircuitName(store.get(projectAtom), name),
    [store]
  );

  const submitRename = useCallback(
    (from: string, to: string) => {
      if (from !== to && validateRename(to) === null) {
        store.set(projectAtom, renameDef(store.get(projectAtom), from, to));
        store.set(
          panelsAtom,
          renameCircuitRefInPanels(store.get(panelsAtom), from, to)
        );
        if (store.get(placementTargetAtom) === from) {
          store.set(placementTargetAtom, to);
        }
      }
      setRenameTarget(null);
    },
    [store, validateRename]
  );

  const deleteDef = useCallback(
    (name: string) => {
      store.set(
        projectAtom,
        removeDefWithModules(store.get(projectAtom), name)
      );
      // 削除した定義のタブ（インスタンスタブも含む）を閉じる
      const closed = closePanelsOf(
        store.get(panelsAtom),
        store.get(activePanelIdAtom),
        { main: false, id: name }
      );
      store.set(panelsAtom, closed.panels);
      store.set(activePanelIdAtom, closed.activeId);
      if (store.get(placementTargetAtom) === name) {
        store.set(placementTargetAtom, null);
      }
      if (!isSimulationStopped) resetSimulation();
    },
    [store, isSimulationStopped, resetSimulation]
  );

  const requestDelete = useCallback(
    (ref: SubCircuitRef) => {
      const usages = findDefUsages(store.get(projectAtom), ref.id);
      if (usages.length === 0) {
        deleteDef(ref.id);
        return;
      }
      setDeleteTarget({ name: ref.id, usages });
    },
    [store, deleteDef]
  );

  const confirmDelete = useCallback(
    (name: string) => {
      deleteDef(name);
      setDeleteTarget(null);
    },
    [deleteDef]
  );

  const openCircuit = useCallback(
    (ref: CircuitRef): PanelId => {
      const { panels, panelId } = openCircuitTab(store.get(panelsAtom), ref);
      store.set(panelsAtom, panels);
      store.set(activePanelIdAtom, panelId);
      return panelId;
    },
    [store]
  );

  const openProblem = useCallback(
    (problem: CircuitProblem) => {
      const panelId = openCircuit(problem.circuit);
      if (problem.pos) {
        store.set(focusRequestAtom, { panelId, pos: problem.pos });
      }
    },
    [store, openCircuit]
  );

  return {
    portErrors,
    setPortCount,
    renameTarget,
    openRename: setRenameTarget,
    closeRename: useCallback(() => setRenameTarget(null), []),
    submitRename,
    validateRename,
    deleteTarget,
    requestDelete,
    closeDelete: useCallback(() => setDeleteTarget(null), []),
    confirmDelete,
    openCircuit,
    openProblem,
  };
}
