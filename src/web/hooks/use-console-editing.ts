import { useCallback, useMemo } from 'react';
import { useAtomValue, useStore } from 'jotai';
import type { ConsoleComponentJson, ConsoleJson } from 'lgcell2-core';
import type { Circuit, ConsoleMode, ConsolePanelState } from '../types/circuit';
import type {
  ConsoleComponentType,
  ConsoleProblem,
  ConsoleTarget,
} from '../types/console';
import { consoleRefEquals } from '../types/console';
import { projectAtom } from '../stores/projectAtom';
import { editProjectAtom } from '../stores/edit-project-atom';
import { panelsAtom } from '../stores/panelAtom';
import { consoleProblemsAtom } from '../stores/console-problem-atom';
import { consoleSelectionAtom } from '../stores/console-selection-atom';
import {
  addComponent,
  removeComponent,
  reorderComponent,
  setTitle as setLayoutTitle,
  setViewport as setLayoutViewport,
  updateComponent,
  type ReorderTarget,
} from '../services/console-operations';
import { getConsole, setConsole } from '../utils/console-store';
import type { TargetRole } from '../utils/console-targets';
import {
  consoleTargetsAtom,
  rootCircuitAtom,
} from '../stores/console-derived-atoms';
import {
  CONSOLE_KIND_DEFS,
  type ConsoleKindContext,
} from '../utils/console-kind-defs';
import {
  centeredRect,
  moveRect,
  type ConsoleRect,
  type Vec2,
} from '../utils/console-geometry';

/** 部品を足せない理由（種類ごと。足せるなら null） */
export type AddDisabledReasons = Record<ConsoleComponentType, string | null>;

export interface UseConsoleEditingResult {
  /** コンソールのレイアウト（components は配列に正規化済み）。消えていれば undefined */
  layout: ConsoleJson | undefined;
  /** このコンソールの問題 */
  problems: ConsoleProblem[];
  /** 選択中の部品の添字（このパネルの選択で、部品があるときだけ） */
  selectedIndex: number | null;
  /** 参照先の候補 */
  targets: Record<TargetRole, ConsoleTarget[]>;
  /** ルート回路（ウィンドウの描画に使う） */
  rootCircuit: Circuit;
  /** パレットの種類ごとの、足せない理由 */
  addDisabledReasons: AddDisabledReasons;
  select: (index: number | null) => void;
  /** 種類の部品を既定の大きさでビューポートの中央に足し、選択する */
  add: (type: ConsoleComponentType) => void;
  /** 部品を置き換える（Inspector の確定）。拒否なら理由 */
  update: (index: number, next: ConsoleComponentJson) => string | null;
  /**
   * 部品の矩形を変える（ドラッグの確定）。拒否なら理由。
   * expected はドラッグを始めたときの部品で、その添字に同じ部品がなければ（削除・並べ替え・矢印キーで変わった）書かない
   */
  setRect: (
    index: number,
    expected: ConsoleComponentJson,
    rect: ConsoleRect
  ) => string | null;
  /** 部品を delta だけ動かす（矢印キー）。ビューポートの端で止める */
  moveBy: (index: number, delta: Vec2) => void;
  remove: (index: number) => void;
  reorder: (index: number, to: ReorderTarget) => void;
  setViewport: (size: Vec2) => string | null;
  setTitle: (title: string) => void;
  setMode: (mode: ConsoleMode) => void;
}

/**
 * コンソールのパネル 1 つの編集操作。ConsoleContainer（描画・ドラッグ・キー）と Inspector の両方から使う。
 * project への書き込みは console-store の setConsole だけを通す
 */
export function useConsoleEditing(
  panel: ConsolePanelState
): UseConsoleEditingResult {
  const store = useStore();
  const project = useAtomValue(projectAtom);
  const allProblems = useAtomValue(consoleProblemsAtom);
  const selection = useAtomValue(consoleSelectionAtom);
  const ref = panel.consoleRef;
  const layout = getConsole(project, ref);
  const componentCount = layout?.components?.length ?? 0;

  const problems = useMemo(
    () => allProblems.filter((p) => consoleRefEquals(p.console, ref)),
    [allProblems, ref]
  );
  const selectedIndex =
    selection &&
    selection.panelId === panel.id &&
    selection.index < componentCount
      ? selection.index
      : null;

  const targets = useAtomValue(consoleTargetsAtom);
  const rootCircuit = useAtomValue(rootCircuitAtom);

  const kindContext = useMemo((): ConsoleKindContext | null => {
    if (!layout) return null;
    return {
      project,
      targets,
      layout,
      mainBounds: rootCircuit.cells.length > 0 ? rootCircuit.bounds : null,
    };
  }, [project, targets, layout, rootCircuit]);

  const addDisabledReasons = useMemo((): AddDisabledReasons => {
    const reasonOf = (type: ConsoleComponentType): string | null => {
      if (panel.mode !== 'edit') return '編集モードで追加できます';
      if (!kindContext) return 'コンソールがありません';
      const created = CONSOLE_KIND_DEFS[type].create(kindContext);
      return 'disabledReason' in created ? created.disabledReason : null;
    };
    return {
      button: reasonOf('button'),
      light: reasonOf('light'),
      window: reasonOf('window'),
    };
  }, [panel.mode, kindContext]);

  /** 最新の project の、このコンソールを fn で書き換える */
  const write = useCallback(
    (fn: (current: ConsoleJson) => ConsoleJson | null) => {
      const current = store.get(projectAtom);
      const before = getConsole(current, ref);
      if (!before) return;
      const next = fn(before);
      // consoles だけの変更なので、シミュレーション中も editProjectAtom が通す
      if (next) store.set(editProjectAtom, setConsole(current, ref, next));
    },
    [store, ref]
  );

  const select = useCallback(
    (index: number | null) =>
      store.set(
        consoleSelectionAtom,
        index === null ? null : { panelId: panel.id, index }
      ),
    [store, panel.id]
  );

  const add = useCallback(
    (type: ConsoleComponentType) => {
      if (!kindContext || panel.mode !== 'edit') return;
      const def = CONSOLE_KIND_DEFS[type];
      const body = def.create(kindContext);
      if ('disabledReason' in body) return;
      let index = -1;
      write((current) => {
        const rect = centeredRect(current.viewport, def.defaultSize);
        const added = addComponent(current, {
          ...body,
          ...rect,
        } as ConsoleComponentJson);
        index = added.index;
        return added.layout;
      });
      if (index >= 0) select(index);
    },
    [kindContext, panel.mode, write, select]
  );

  const update = useCallback(
    (index: number, next: ConsoleComponentJson): string | null => {
      let reason: string | null = null;
      write((current) => {
        const result = updateComponent(current, index, next);
        if (!result.ok) {
          reason = result.reason;
          return null;
        }
        return result.layout;
      });
      return reason;
    },
    [write]
  );

  const setRect = useCallback(
    (
      index: number,
      expected: ConsoleComponentJson,
      rect: ConsoleRect
    ): string | null => {
      let reason: string | null = null;
      write((current) => {
        // バグ修正: 描画時点の添字の部品を丸ごと置き換えていたため、ドラッグ中に部品を消す・並べ替える・矢印キーで動かすと、
        // ポインタを離したときに別の部品（または古い状態）へ矩形を書き込んでいた。最新の project で同じ部品かを確かめ、
        // pos と size だけを書き換える
        const c = current.components?.[index];
        if (c !== expected) return null;
        const result = updateComponent(current, index, {
          ...c,
          pos: rect.pos,
          size: rect.size,
        });
        if (!result.ok) {
          reason = result.reason;
          return null;
        }
        return result.layout;
      });
      return reason;
    },
    [write]
  );

  const moveBy = useCallback(
    (index: number, delta: Vec2) => {
      write((current) => {
        const c = current.components?.[index];
        if (!c) return null;
        const rect = moveRect(current.viewport, c, delta);
        const result = updateComponent(current, index, { ...c, ...rect });
        return result.ok ? result.layout : null;
      });
    },
    [write]
  );

  const remove = useCallback(
    (index: number) => {
      write((current) => removeComponent(current, index));
      select(null);
    },
    [write, select]
  );

  const reorder = useCallback(
    (index: number, to: ReorderTarget) => {
      let moved = index;
      write((current) => {
        const result = reorderComponent(current, index, to);
        moved = result.index;
        return result.layout;
      });
      select(moved);
    },
    [write, select]
  );

  const setViewport = useCallback(
    (size: Vec2): string | null => {
      let reason: string | null = null;
      write((current) => {
        const result = setLayoutViewport(current, size);
        if (!result.ok) {
          reason = result.reason;
          return null;
        }
        return result.layout;
      });
      return reason;
    },
    [write]
  );

  const setTitle = useCallback(
    (title: string) => write((current) => setLayoutTitle(current, title)),
    [write]
  );

  const setMode = useCallback(
    (mode: ConsoleMode) => {
      store.set(panelsAtom, (panels) =>
        panels.map((p) =>
          p.id === panel.id && p.kind === 'console' ? { ...p, mode } : p
        )
      );
    },
    [store, panel.id]
  );

  return {
    layout,
    problems,
    selectedIndex,
    targets,
    rootCircuit,
    addDisabledReasons,
    select,
    add,
    update,
    setRect,
    moveBy,
    remove,
    reorder,
    setViewport,
    setTitle,
    setMode,
  };
}
