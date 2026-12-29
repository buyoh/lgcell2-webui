import { useCallback } from 'react';
import { useAtomValue, useStore } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import type { CircuitRef, PanelId, Pos } from '../types/circuit';
import {
  checkModuleEdit,
  moveModule,
  movedPorts,
  removeModule,
  renameModule,
  reshapeModule,
  reshapedPorts,
} from '../services/circuitOperations';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';
import {
  activePanelIdAtom,
  isInstancePanel,
  openInstanceTab,
  findCircuitPanel,
  panelsAtom,
  renameInstanceInPanels,
} from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import { editLockedAtom } from '../stores/simulation-atom';
import {
  inspectorFocusRequestAtom,
  selectedModuleAtom,
  selectedModuleViewAtom,
  viewSelectedCellsAtom,
  type ModuleSelection,
  type SelectedModuleView,
} from '../stores/selectionAtom';
import { validateInstanceName } from '../utils/circuitDefs';
import { resolveCircuitInput } from '../utils/circuitResolver';
import type { ModuleLayout } from '../utils/module-geometry';
import type { ModuleKeyCommand } from './useGridInteraction';

export interface UseModuleOperationsParams {
  /** 操作を拒否した理由を伝える（ErrorPopup に出す） */
  onError: (message: string) => void;
  /** 回路のタブを開いてアクティブにする（定義を開く） */
  openCircuit: (ref: CircuitRef) => PanelId;
  /** パネルが読み取り専用か（インスタンスタブ）。編集のハンドラは入口で拒否する */
  isReadOnlyPanel?: (panelId: PanelId) => boolean;
}

export interface UseModuleOperationsResult {
  /** 有効な選択（参照が一致するときだけ） */
  selected: SelectedModuleView | null;
  select: (panelId: PanelId, index: number) => void;
  clear: () => void;
  /** グリッドのキー操作（矢印・Delete）。処理したら true */
  handleKey: (panelId: PanelId, command: ModuleKeyCommand) => boolean;
  /** ドラッグで動かす */
  dragMove: (panelId: PanelId, index: number, delta: Pos) => void;
  /**
   * target（編集を始めた時点の選択）のモジュールの形を変える。拒否したら理由を返す。
   * target のモジュールが変わっていれば（参照が一致しなければ）何もしない
   */
  reshape: (target: ModuleSelection, layout: ModuleLayout) => string | null;
  /** target のモジュールの名前を変える（空は名前なし）。拒否したら理由を返す。参照の確認は reshape と同じ */
  rename: (target: ModuleSelection, name: string) => string | null;
  /** 選択中のモジュールを削除する */
  remove: (options?: { withWires?: boolean }) => void;
  /** host の index のモジュールを削除する（Inspector のポートのないモジュールの一覧） */
  removeAt: (host: CircuitRef, index: number) => void;
  /** 選択中のモジュールの定義を開く */
  openDef: () => void;
  /** パネルの index のモジュールの定義を開く */
  openDefAt: (panelId: PanelId, index: number) => void;
  /** ダブルクリック。インスタンスタブでは中のインスタンスタブを、それ以外では定義のタブを開く */
  activateAt: (panelId: PanelId, index: number) => void;
  /** パネルの index のモジュールのインスタンスタブを開けない理由。開けるなら null */
  openInstanceDisabledReason: (
    panelId: PanelId,
    index: number
  ) => string | null;
  /** パネルの index のモジュールのインスタンスタブを開く */
  openInstanceAt: (panelId: PanelId, index: number) => void;
  /** Inspector のインスタンス名の欄にフォーカスする */
  focusName: () => void;
}

/**
 * モジュールの操作（選択・移動・形の変更・削除・名前の変更）のハンドラ。
 * CircuitContainer で 1 回だけ呼び、返したハンドラを props で PaneContainer・InspectorContainer・ContextMenu に配る。
 * 読み取り専用のパネル（インスタンスタブ）とシミュレーション中は、編集のハンドラが入口で拒否する。選択・定義を開くは拒否しない。
 * プロジェクトは editProjectAtom で書き、拒否されたら選択を変えない
 */
export function useModuleOperations({
  onError,
  openCircuit,
  isReadOnlyPanel = () => false,
}: UseModuleOperationsParams): UseModuleOperationsResult {
  const store = useStore();
  const selected = useAtomValue(selectedModuleViewAtom);

  /** 編集を拒否するか（シミュレーション中・読み取り専用のパネル） */
  const blocked = useCallback(
    (panelId: PanelId) => store.get(editLockedAtom) || isReadOnlyPanel(panelId),
    [store, isReadOnlyPanel]
  );

  const hostOf = useCallback(
    (panelId: PanelId): CircuitRef | null =>
      findCircuitPanel(store.get(panelsAtom), panelId)?.circuitRef ?? null,
    [store]
  );

  const select = useCallback(
    (panelId: PanelId, index: number) => {
      const host = hostOf(panelId);
      if (!host) return;
      const module = resolveCircuitInput(store.get(projectAtom), host)
        .modules?.[index];
      if (!module) return;
      store.set(selectedModuleAtom, { panelId, index, module });
      store.set(viewSelectedCellsAtom, []);
    },
    [store, hostOf]
  );

  const clear = useCallback(() => store.set(selectedModuleAtom, null), [store]);

  /** project を書き、選択を更新後の ModuleJson にする。拒否されたら選択を変えず、理由を返す */
  const commit = useCallback(
    (
      panelId: PanelId,
      host: CircuitRef,
      index: number,
      next: CircuitJson
    ): string | null => {
      const reason = store.set(editProjectAtom, next);
      if (reason !== null) return reason;
      const module = resolveCircuitInput(next, host).modules?.[index];
      store.set(selectedModuleAtom, module ? { panelId, index, module } : null);
      return null;
    },
    [store]
  );

  const moveBy = useCallback(
    (panelId: PanelId, index: number, delta: Pos): boolean => {
      if (blocked(panelId)) return false;
      const host = hostOf(panelId);
      if (!host) return false;
      const project = store.get(projectAtom);
      const m = resolveCircuitInput(project, host).modules?.[index];
      if (!m) return false;
      const check = checkModuleEdit(project, host, index, movedPorts(m, delta));
      if (!check.ok) {
        onError(check.reason);
        return true;
      }
      const reason = commit(
        panelId,
        host,
        index,
        moveModule(project, host, index, delta)
      );
      if (reason !== null) onError(reason);
      return true;
    },
    [store, hostOf, blocked, onError, commit]
  );

  const handleKey = useCallback(
    (panelId: PanelId, command: ModuleKeyCommand): boolean => {
      const sel = store.get(selectedModuleViewAtom);
      if (!sel || sel.panelId !== panelId) return false;
      if (blocked(panelId)) return false;
      if (command.kind === 'move') {
        return moveBy(panelId, sel.index, command.delta);
      }
      const reason = store.set(
        editProjectAtom,
        removeModule(store.get(projectAtom), sel.host, sel.index)
      );
      if (reason !== null) {
        onError(reason);
        return true;
      }
      store.set(selectedModuleAtom, null);
      return true;
    },
    [store, blocked, moveBy, onError]
  );

  /**
   * 編集の対象を確かめる。target のパネルの本体の modules[index] が target.module と同じ参照なら、その回路を返す。
   *
   * バグ修正: Inspector の欄の確定（blur）でその時点の選択を読んでいたため、編集中に別のモジュールを押すと
   * 選択が先に切り替わり、前のモジュールの下書きが新しく選んだモジュールに書き込まれていた。
   * 編集を始めた時点の選択を引数で受け取り、参照で確かめてから書く
   */
  const resolveTarget = useCallback(
    (target: ModuleSelection): SelectedModuleView | null => {
      if (blocked(target.panelId)) return null;
      const host = hostOf(target.panelId);
      if (!host) return null;
      const current = resolveCircuitInput(store.get(projectAtom), host)
        .modules?.[target.index];
      return current === target.module ? { ...target, host } : null;
    },
    [store, hostOf, blocked]
  );

  const reshape = useCallback(
    (target: ModuleSelection, layout: ModuleLayout): string | null => {
      if (store.get(editLockedAtom)) return EDIT_LOCK_MESSAGES.simulation;
      const sel = resolveTarget(target);
      if (!sel) return null;
      const project = store.get(projectAtom);
      const check = checkModuleEdit(
        project,
        sel.host,
        sel.index,
        reshapedPorts(sel.module, layout)
      );
      if (!check.ok) return check.reason;
      return commit(
        sel.panelId,
        sel.host,
        sel.index,
        reshapeModule(project, sel.host, sel.index, layout)
      );
    },
    [store, resolveTarget, commit]
  );

  const rename = useCallback(
    (target: ModuleSelection, name: string): string | null => {
      if (store.get(editLockedAtom)) return EDIT_LOCK_MESSAGES.simulation;
      const sel = resolveTarget(target);
      if (!sel) return null;
      if ((sel.module.name ?? '') === name) return null;
      const project = store.get(projectAtom);
      const body = resolveCircuitInput(project, sel.host);
      const error = validateInstanceName(project, body, sel.index, name);
      if (error) return error;
      // project を確定してから、開いているインスタンスタブのパスを追従させる（改名前の project でたどる）。
      // 逆の順にすると、パスだけが新しくなった瞬間に古い project で解決され、値の再計算が空になる
      const reason = commit(
        sel.panelId,
        sel.host,
        sel.index,
        renameModule(project, sel.host, sel.index, name === '' ? null : name)
      );
      // 拒否されたら、パネルのパスも書き換えない（プロジェクトだけが古いまま、パスだけが新しい状態を作らない）
      if (reason !== null) return reason;
      if (sel.module.name !== undefined && name !== '') {
        store.set(
          panelsAtom,
          renameInstanceInPanels(
            store.get(panelsAtom),
            project,
            sel.host,
            sel.module.name,
            name
          )
        );
      }
      return null;
    },
    [store, resolveTarget, commit]
  );

  const remove = useCallback(
    (options?: { withWires?: boolean }) => {
      const sel = store.get(selectedModuleViewAtom);
      if (!sel) return;
      // シミュレーション中は editProjectAtom が拒否し、理由を出す（Inspector の「削除」が黙って何もしないように）。
      // blocked は editLockedAtom も見て書き込みに届かないので、読み取り専用のパネルだけを入口で見る
      if (isReadOnlyPanel(sel.panelId)) return;
      const reason = store.set(
        editProjectAtom,
        removeModule(store.get(projectAtom), sel.host, sel.index, options)
      );
      if (reason !== null) {
        onError(reason);
        return;
      }
      store.set(selectedModuleAtom, null);
    },
    [store, isReadOnlyPanel, onError]
  );

  const removeAt = useCallback(
    (host: CircuitRef, index: number) => {
      const reason = store.set(editProjectAtom, (p) =>
        removeModule(p, host, index)
      );
      if (reason !== null) onError(reason);
    },
    [store, onError]
  );

  const openDef = useCallback(() => {
    const sel = store.get(selectedModuleViewAtom);
    if (sel) openCircuit({ main: false, id: sel.module.def });
  }, [store, openCircuit]);

  const openDefAt = useCallback(
    (panelId: PanelId, index: number) => {
      const host = hostOf(panelId);
      if (!host) return;
      const m = resolveCircuitInput(store.get(projectAtom), host).modules?.[
        index
      ];
      if (m) openCircuit({ main: false, id: m.def });
    },
    [store, hostOf, openCircuit]
  );

  const openInstanceDisabledReason = useCallback(
    (panelId: PanelId, index: number): string | null => {
      const panel = findCircuitPanel(store.get(panelsAtom), panelId);
      if (!panel) return 'タブがありません';
      // 定義の編集タブの中のモジュールは、ルートからのパスが決まらない（その定義は複数の場所で使われうる）
      if (!panel.circuitRef.main && !isInstancePanel(panel)) {
        return '定義の編集タブからは開けません。Main かインスタンスのタブから開いてください';
      }
      const m = resolveCircuitInput(store.get(projectAtom), panel.circuitRef)
        .modules?.[index];
      if (!m) return 'モジュールがありません';
      if (m.name === undefined) return '名前を付けると開けます';
      return null;
    },
    [store]
  );

  const openInstanceAt = useCallback(
    (panelId: PanelId, index: number) => {
      if (openInstanceDisabledReason(panelId, index) !== null) return;
      const panel = findCircuitPanel(store.get(panelsAtom), panelId)!;
      const m = resolveCircuitInput(store.get(projectAtom), panel.circuitRef)
        .modules![index];
      const { panels, panelId: opened } = openInstanceTab(
        store.get(panelsAtom),
        m.def,
        [...(panel.instancePath ?? []), m.name!]
      );
      store.set(panelsAtom, panels);
      store.set(activePanelIdAtom, opened);
    },
    [store, openInstanceDisabledReason]
  );

  const activateAt = useCallback(
    (panelId: PanelId, index: number) => {
      const panel = findCircuitPanel(store.get(panelsAtom), panelId);
      if (panel && isInstancePanel(panel)) openInstanceAt(panelId, index);
      else openDefAt(panelId, index);
    },
    [store, openInstanceAt, openDefAt]
  );

  const focusName = useCallback(
    () => store.set(inspectorFocusRequestAtom, 'instance-name'),
    [store]
  );

  return {
    selected,
    select,
    clear,
    handleKey,
    dragMove: moveBy,
    reshape,
    rename,
    remove,
    removeAt,
    openDef,
    openDefAt,
    activateAt,
    openInstanceDisabledReason,
    openInstanceAt,
    focusName,
  };
}
