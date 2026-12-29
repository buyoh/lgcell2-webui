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
import { editProjectAtom } from '../stores/edit-project-atom';
import { editLockedAtom } from '../stores/simulation-atom';
import { focusRequestAtom } from '../stores/viewportAtom';
import { findDefUsages } from '../utils/circuitDefs';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';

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
  /** 操作を拒否した理由を伝える（ErrorPopup に出す）。シミュレーション中の編集を拒否したときに使う */
  onError: (message: string) => void;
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
 * 対象はパネルではなくプロジェクト（定義）なので、インスタンスタブを表示中でも動く。
 * シミュレーション中（実行中・一時停止中）は、定義を変える操作（ポート数・改名・削除）を拒否する。
 * ダイアログを開く・検証の文言を出す前に入口で拒否し、書き込みは editProjectAtom が拒否する（ダイアログを開いたまま開始された場合）。
 * 拒否されたら、タブ・配置対象を変えない
 */
export function useDefManagement({
  onError,
}: UseDefManagementParams): UseDefManagementResult {
  const store = useStore();
  /** シミュレーション中なら理由を出して true を返す */
  const rejectIfLocked = useCallback((): boolean => {
    if (!store.get(editLockedAtom)) return false;
    onError(EDIT_LOCK_MESSAGES.simulation);
    return true;
  }, [store, onError]);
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
      if (rejectIfLocked()) return;
      const result = setDefPortCount(store.get(projectAtom), name, side, count);
      if (!result.ok) {
        setPortErrors({
          name,
          in: side === 'in' ? result.reasons : [],
          out: side === 'out' ? result.reasons : [],
        });
        return;
      }
      const reason = store.set(editProjectAtom, result.project);
      if (reason !== null) {
        onError(reason);
        return;
      }
      setPortErrors(null);
    },
    [store, rejectIfLocked, onError]
  );

  const validateRename = useCallback(
    (name: string) => validateSubCircuitName(store.get(projectAtom), name),
    [store]
  );

  const submitRename = useCallback(
    (from: string, to: string) => {
      if (from !== to && validateRename(to) === null) {
        // ダイアログを開いたまま開始された場合は editProjectAtom が拒否する。理由を出してダイアログを閉じ、タブを変えない
        const reason = store.set(editProjectAtom, (p) =>
          renameDef(p, from, to)
        );
        if (reason !== null) {
          onError(reason);
          setRenameTarget(null);
          return;
        }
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
    [store, validateRename, onError]
  );

  const openRename = useCallback(
    (name: string) => {
      if (rejectIfLocked()) return;
      setRenameTarget(name);
    },
    [rejectIfLocked]
  );

  const deleteDef = useCallback(
    (name: string) => {
      const reason = store.set(editProjectAtom, (p) =>
        removeDefWithModules(p, name)
      );
      // 拒否されたら（確認ダイアログを開いたまま開始された場合）、理由を出し、タブ・配置対象を変えない
      if (reason !== null) {
        onError(reason);
        return;
      }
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
    },
    [store, onError]
  );

  const requestDelete = useCallback(
    (ref: SubCircuitRef) => {
      if (rejectIfLocked()) return;
      const usages = findDefUsages(store.get(projectAtom), ref.id);
      if (usages.length === 0) {
        deleteDef(ref.id);
        return;
      }
      setDeleteTarget({ name: ref.id, usages });
    },
    [store, deleteDef, rejectIfLocked]
  );

  const confirmDelete = useCallback(
    (name: string) => {
      // 確認ダイアログを開いたまま開始された場合は deleteDef（editProjectAtom）が拒否する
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
    openRename,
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
