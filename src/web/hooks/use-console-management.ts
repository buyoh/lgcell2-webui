import { useCallback, useMemo, useState } from 'react';
import { useAtomValue, useStore } from 'jotai';
import type { ConsoleEntry, ConsoleRef } from '../types/console';
import { consoleRefEquals } from '../types/console';
import { projectAtom } from '../stores/projectAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import {
  activePanelIdAtom,
  closeConsoleTabs,
  openConsoleTab,
  panelsAtom,
} from '../stores/panelAtom';
import { consoleProblemsAtom } from '../stores/console-problem-atom';
import { consoleSelectionAtom } from '../stores/console-selection-atom';
import {
  addConsole,
  getConsole,
  listConsoles,
  removeConsole,
} from '../utils/console-store';

export interface UseConsoleManagementResult {
  consoles: ConsoleEntry[];
  /** アクティブなタブのコンソール（コンソールのタブでなければ null） */
  activeConsoleRef: ConsoleRef | null;
  /** タブで開いているコンソール */
  openConsoleRefs: ConsoleRef[];
  /** タブを開く（既存なら切り替える）。モードは、部品が 1 つもなければ編集、あれば操作 */
  open: (ref: ConsoleRef) => void;
  /** 既定のコンソールを足し、編集モードのタブで開く */
  add: () => void;
  /** 削除を求める。部品があれば確認ダイアログを開き、空なら確認なしで消す */
  requestRemove: (ref: ConsoleRef) => void;
  /** 確認ダイアログの対象。null なら閉じている */
  deleteTarget: {
    ref: ConsoleRef;
    displayName: string;
    componentCount: number;
  } | null;
  confirmDelete: () => void;
  closeDelete: () => void;
  hasProblem: (ref: ConsoleRef) => boolean;
  displayName: (ref: ConsoleRef) => string;
  /** 閉じたパネルを指す部品の選択を解除する（TabBar の × から呼ぶ） */
  clearSelectionOfPanel: (panelId: string) => void;
}

/**
 * コンソールの追加・削除・開く処理。CircuitContainer はサイドバー・ダイアログへの受け渡しだけを行う
 */
export function useConsoleManagement(): UseConsoleManagementResult {
  const store = useStore();
  const project = useAtomValue(projectAtom);
  const panels = useAtomValue(panelsAtom);
  const activePanelId = useAtomValue(activePanelIdAtom);
  const problems = useAtomValue(consoleProblemsAtom);
  const [deleteRef, setDeleteRef] = useState<ConsoleRef | null>(null);

  const consoles = useMemo(() => listConsoles(project), [project]);
  const activeConsoleRef = useMemo(() => {
    const active = panels.find((p) => p.id === activePanelId);
    return active?.kind === 'console' ? active.consoleRef : null;
  }, [panels, activePanelId]);
  const openConsoleRefs = useMemo(
    () => panels.flatMap((p) => (p.kind === 'console' ? [p.consoleRef] : [])),
    [panels]
  );

  const open = useCallback(
    (ref: ConsoleRef) => {
      const layout = getConsole(store.get(projectAtom), ref);
      if (!layout) return;
      const mode = (layout.components ?? []).length === 0 ? 'edit' : 'operate';
      const opened = openConsoleTab(store.get(panelsAtom), ref, mode);
      store.set(panelsAtom, opened.panels);
      store.set(activePanelIdAtom, opened.panelId);
    },
    [store]
  );

  const add = useCallback(() => {
    const added = addConsole(store.get(projectAtom));
    // consoles だけの変更なので、シミュレーション中も editProjectAtom が通す
    if (store.set(editProjectAtom, added.project) !== null) return;
    const opened = openConsoleTab(store.get(panelsAtom), added.ref, 'edit');
    store.set(panelsAtom, opened.panels);
    store.set(activePanelIdAtom, opened.panelId);
  }, [store]);

  const clearSelectionOfPanel = useCallback(
    (panelId: string) => {
      if (store.get(consoleSelectionAtom)?.panelId === panelId) {
        store.set(consoleSelectionAtom, null);
      }
    },
    [store]
  );

  const remove = useCallback(
    (ref: ConsoleRef) => {
      const reason = store.set(editProjectAtom, (p) => removeConsole(p, ref));
      if (reason !== null) return;
      const before = store.get(panelsAtom);
      const after = closeConsoleTabs(before, ref);
      if (after === before) return;
      for (const p of before) {
        if (!after.includes(p)) clearSelectionOfPanel(p.id);
      }
      store.set(panelsAtom, after);
      const activeId = store.get(activePanelIdAtom);
      if (!after.some((p) => p.id === activeId)) {
        store.set(activePanelIdAtom, after[0]?.id ?? null);
      }
    },
    [store, clearSelectionOfPanel]
  );

  const requestRemove = useCallback(
    (ref: ConsoleRef) => {
      const layout = getConsole(store.get(projectAtom), ref);
      if (!layout) return;
      if ((layout.components ?? []).length === 0) remove(ref);
      else setDeleteRef(ref);
    },
    [store, remove]
  );

  const deleteTarget = useMemo(() => {
    if (!deleteRef) return null;
    const entry = consoles.find((c) => consoleRefEquals(c.ref, deleteRef));
    if (!entry) return null;
    return {
      ref: deleteRef,
      displayName: entry.displayName,
      componentCount: (entry.layout.components ?? []).length,
    };
  }, [deleteRef, consoles]);

  const confirmDelete = useCallback(() => {
    if (deleteRef) remove(deleteRef);
    setDeleteRef(null);
  }, [deleteRef, remove]);

  const problemNames = useMemo(
    () => new Set(problems.map((p) => p.console.name)),
    [problems]
  );
  const hasProblem = useCallback(
    (ref: ConsoleRef) => problemNames.has(ref.name),
    [problemNames]
  );
  const displayName = useCallback(
    (ref: ConsoleRef) =>
      consoles.find((c) => consoleRefEquals(c.ref, ref))?.displayName ??
      ref.name,
    [consoles]
  );

  return {
    consoles,
    activeConsoleRef,
    openConsoleRefs,
    open,
    add,
    requestRemove,
    deleteTarget,
    confirmDelete,
    closeDelete: () => setDeleteRef(null),
    hasProblem,
    displayName,
    clearSelectionOfPanel,
  };
}
