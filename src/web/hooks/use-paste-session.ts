import { useCallback, useEffect, useRef } from 'react';
import { useAtomValue, useSetAtom, useStore } from 'jotai';
import type { EditorMode, PanelId, Pos } from '../types/circuit';
import {
  pasteSessionAtom,
  pasteSessionPanelIdAtom,
} from '../stores/paste-atom';
import {
  clipboardAtom,
  selectedModuleAtom,
  viewSelectedCellsAtom,
} from '../stores/selectionAtom';
import {
  findCircuitPanel,
  isReadOnlyPanel,
  panelsAtom,
} from '../stores/panelAtom';
import { projectAtom } from '../stores/projectAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import { applyPaste, planPaste } from '../services/circuitOperations';
import {
  applyCircuitInput,
  resolveCircuitInput,
} from '../utils/circuitResolver';

export interface UsePasteSessionParams {
  activePanelId: PanelId | null;
  readOnly: boolean;
  /** 読み取り専用なら view として扱ったモード */
  effectiveMode: EditorMode;
  onEditError: (message: string) => void;
}

export interface UsePasteSessionResult {
  /**
   * anchor（クリップボードの左上を置くセル）に浮かせる。centered なら anchor にクリップボードの中央を合わせる。
   * クリップボードが空・読み取り専用・View 以外なら何もせず false
   */
  start: (anchor: Pos, options?: { centered?: boolean }) => boolean;
  moveBy: (delta: Pos) => void;
  /** 置けたら書き込んで true。置けなければ浮かせたまま false（reportError なら理由を onEditError に出す） */
  commit: (options?: { reportError?: boolean }) => boolean;
  cancel: () => void;
}

/**
 * 浮かせた貼り付け（確定するまで回路に書き込まない）の開始・移動・確定・取り消し。CircuitContainer が 1 つ持つ。
 * 描画用の計算（ドラッグ中のずれを含む）は PaneContainer が行い、確定はその時点の store から計算し直す（二重に持たない）
 */
export function usePasteSession({
  activePanelId,
  readOnly,
  effectiveMode,
  onEditError,
}: UsePasteSessionParams): UsePasteSessionResult {
  const store = useStore();
  const setSession = useSetAtom(pasteSessionAtom);
  // 浮いた内容の移動ごとに呼び出し元（CircuitContainer）を描き直さないよう、パネルだけを購読する
  const sessionPanelId = useAtomValue(pasteSessionPanelIdAtom);
  const nextStartId = useRef(0);

  const start = useCallback(
    (anchor: Pos, options?: { centered?: boolean }) => {
      const clipboard = store.get(clipboardAtom);
      if (!clipboard || clipboard.wires.length === 0) return false;
      if (readOnly || effectiveMode !== 'view' || activePanelId === null) {
        return false;
      }
      if (options?.centered) {
        // クリップボードは左上が (0, 0) に正規化されている。幅・高さの半分だけ左上にずらす
        let maxX = 0;
        let maxY = 0;
        for (const c of clipboard.cells) {
          maxX = Math.max(maxX, c.x);
          maxY = Math.max(maxY, c.y);
        }
        anchor = {
          x: anchor.x - Math.floor(maxX / 2),
          y: anchor.y - Math.floor(maxY / 2),
        };
      }
      // すでに浮かせていれば置き換える
      nextStartId.current += 1;
      setSession({
        panelId: activePanelId,
        clipboard,
        anchor,
        startId: nextStartId.current,
      });
      store.set(viewSelectedCellsAtom, []);
      store.set(selectedModuleAtom, null);
      return true;
    },
    [store, readOnly, effectiveMode, activePanelId, setSession]
  );

  const moveBy = useCallback(
    (delta: Pos) =>
      setSession((s) =>
        s
          ? {
              ...s,
              anchor: { x: s.anchor.x + delta.x, y: s.anchor.y + delta.y },
            }
          : s
      ),
    [setSession]
  );

  const cancel = useCallback(() => setSession(null), [setSession]);

  const commit = useCallback(
    (options?: { reportError?: boolean }) => {
      const current = store.get(pasteSessionAtom);
      if (!current) return false;
      // 書き込み先は浮かせ始めたパネルの回路（アクティブなパネルとの一致を取り消しの effect に任せない）
      const panel = findCircuitPanel(store.get(panelsAtom), current.panelId);
      if (!panel || isReadOnlyPanel(panel)) return false;
      const project = store.get(projectAtom);
      const plan = planPaste(
        project,
        panel.circuitRef,
        current.clipboard,
        current.anchor
      );
      if (!plan.check.ok) {
        if (options?.reportError) onEditError(plan.check.reason);
        return false;
      }
      const body = resolveCircuitInput(project, panel.circuitRef);
      // シミュレーション中は editProjectAtom が拒否する（取り消しの effect が先に走ることに頼らない）。
      // 拒否されたら浮かせたまま、選択を変えない（浮かせた状態は readOnly を見る取り消しの effect が閉じる）
      const reason = store.set(
        editProjectAtom,
        applyCircuitInput(project, panel.circuitRef, applyPaste(body, plan))
      );
      if (reason !== null) {
        if (options?.reportError) onEditError(reason);
        return false;
      }
      // 貼ったセルを選択する（すぐに削除・コピーできるように）
      store.set(viewSelectedCellsAtom, plan.cells);
      setSession(null);
      return true;
    },
    [store, onEditError, setSession]
  );

  // View 以外のモード・タブの切り替え・読み取り専用で取り消す
  // （PaneContainer はアクティブなパネルだけを描くので、パネルが閉じられた場合も activePanelId の変化で拾える）
  useEffect(() => {
    if (sessionPanelId === null) return;
    if (
      effectiveMode !== 'view' ||
      readOnly ||
      sessionPanelId !== activePanelId
    ) {
      setSession(null);
    }
  }, [sessionPanelId, effectiveMode, readOnly, activePanelId, setSession]);

  return { start, moveBy, commit, cancel };
}
