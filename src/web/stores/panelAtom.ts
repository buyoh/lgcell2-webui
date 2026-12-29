import { atom, type PrimitiveAtom, type WritableAtom } from 'jotai';
import { splitAtom } from 'jotai/utils';
import type { CircuitJson } from 'lgcell2-core';
import type {
  CircuitPanelState,
  ConsoleMode,
  PanelId,
  PanelState,
  CircuitRef,
} from '../types/circuit';
import type { ConsoleRef } from '../types/console';
import { consoleRefEquals } from '../types/console';
import { renameInstanceInPath } from '../utils/circuitResolver';
import {
  MAIN_CIRCUIT_REF,
  circuitRefEquals,
  isCircuitPanel,
} from '../types/circuit';
import { DEFAULT_CELL_SIZE } from '../utils/gridGeometry';

/** デフォルトパネルを作成する。テスト用に idGenerator を注入可能 */
export function createDefaultPanel(
  idGenerator: () => string = () => crypto.randomUUID()
): CircuitPanelState {
  return {
    kind: 'circuit',
    id: idGenerator(),
    circuitRef: MAIN_CIRCUIT_REF,
    instancePath: null,
    viewportOffset: { x: 0, y: 0 },
    cellSize: DEFAULT_CELL_SIZE,
  };
}

/** 回路参照を開くタブを作成する。既に開いている場合はそのパネルIDを返す */
export function openCircuitTab(
  panels: PanelState[],
  circuitRef: CircuitRef,
  idGenerator: () => string = () => crypto.randomUUID()
): { panels: PanelState[]; panelId: PanelId } {
  // 同じ定義の編集タブとインスタンスタブは別のタブ。編集タブだけを同一視する
  const existing = panels.find(
    (p) =>
      isCircuitPanel(p) &&
      !isInstancePanel(p) &&
      circuitRefEquals(p.circuitRef, circuitRef)
  );
  if (existing) return { panels, panelId: existing.id };

  const newPanel: CircuitPanelState = {
    ...createDefaultPanel(idGenerator),
    circuitRef,
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
}

/** id の回路のパネル。ないか、コンソールのパネルなら undefined */
export function findCircuitPanel(
  panels: readonly PanelState[],
  id: PanelId
): CircuitPanelState | undefined {
  const panel = panels.find((p) => p.id === id);
  return panel && isCircuitPanel(panel) ? panel : undefined;
}

/** インスタンスタブか（回路のパネルで、instancePath が null でない）。コンソールのパネルは false */
export function isInstancePanel(panel: PanelState): boolean {
  return isCircuitPanel(panel) && panel.instancePath != null;
}

/**
 * 回路を編集できないパネルか。インスタンスタブは読み取り専用（中の値を観測するためのタブ）。
 * コンソールのパネルは回路を表示しないので false（回路への書き込みは activeCircuitRefAtom が null で止まる）
 */
export function isReadOnlyPanel(panel: PanelState): boolean {
  return isInstancePanel(panel);
}

/** 2 つのインスタンスパスが同じか */
export function samePath(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}

/** インスタンスタブを開く。同じパスのタブがあればそれを返す */
export function openInstanceTab(
  panels: PanelState[],
  defName: string,
  instancePath: string[],
  idGenerator: () => string = () => crypto.randomUUID()
): { panels: PanelState[]; panelId: PanelId } {
  // パスが同じでも、別の定義を指すようになった古いタブは同一視しない
  const existing = panels.find(
    (p) =>
      isCircuitPanel(p) &&
      p.instancePath &&
      samePath(p.instancePath, instancePath) &&
      !p.circuitRef.main &&
      p.circuitRef.id === defName
  );
  if (existing) return { panels, panelId: existing.id };
  const newPanel: CircuitPanelState = {
    ...createDefaultPanel(idGenerator),
    circuitRef: { main: false, id: defName },
    instancePath: [...instancePath],
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
}

/**
 * モジュールの改名に、開いているインスタンスタブの instancePath を追従させる。
 * パスのたどり方は renameInstanceInPath（コンソールの参照の追従と共通）。
 * project は改名前のもの（たどるのに古い名前が要る）
 */
export function renameInstanceInPanels(
  panels: PanelState[],
  project: CircuitJson,
  host: CircuitRef,
  oldName: string,
  newName: string
): PanelState[] {
  let changed = false;
  const next = panels.map((panel) => {
    if (!isCircuitPanel(panel) || !panel.instancePath) return panel;
    const renamedPath = renameInstanceInPath(
      panel.instancePath,
      project,
      host,
      oldName,
      newName
    );
    if (!renamedPath) return panel;
    changed = true;
    return { ...panel, instancePath: renamedPath };
  });
  return changed ? next : panels;
}

/** タブを閉じる。タブが0個になることも許容する */
export function closeTab(
  panels: PanelState[],
  id: PanelId
): PanelState[] | null {
  if (!panels.some((p) => p.id === id)) return null;
  return panels.filter((p) => p.id !== id);
}

/** from の定義を指すタブ（インスタンスタブを含む）の circuitRef を to に書き換える */
export function renameCircuitRefInPanels(
  panels: PanelState[],
  from: string,
  to: string
): PanelState[] {
  if (from === to) return panels;
  let changed = false;
  const next = panels.map((p) => {
    if (!isCircuitPanel(p) || p.circuitRef.main || p.circuitRef.id !== from) {
      return p;
    }
    changed = true;
    return { ...p, circuitRef: { main: false as const, id: to } };
  });
  return changed ? next : panels;
}

/**
 * コンソールのタブを開く。同じコンソールのタブがあればそれを返す（モードは変えない）
 */
export function openConsoleTab(
  panels: PanelState[],
  consoleRef: ConsoleRef,
  mode: ConsoleMode,
  idGenerator: () => string = () => crypto.randomUUID()
): { panels: PanelState[]; panelId: PanelId } {
  const existing = panels.find(
    (p) => p.kind === 'console' && consoleRefEquals(p.consoleRef, consoleRef)
  );
  if (existing) return { panels, panelId: existing.id };
  const panel: PanelState = {
    kind: 'console',
    id: idGenerator(),
    consoleRef,
    mode,
  };
  return { panels: [...panels, panel], panelId: panel.id };
}

/**
 * consoleRef のコンソールのタブを閉じる（コンソールの削除で使う）。
 * 閉じたパネルを指す部品の選択の解除は呼び出し側で行う
 */
export function closeConsoleTabs(
  panels: PanelState[],
  consoleRef: ConsoleRef
): PanelState[] {
  const next = panels.filter(
    (p) => !(p.kind === 'console' && consoleRefEquals(p.consoleRef, consoleRef))
  );
  return next.length === panels.length ? panels : next;
}

/**
 * パネルの atom から、回路のパネルだけを読み書きする派生 atom を作る。
 * 読み取りは回路のパネルなら値・それ以外は null、書き込みは回路のパネルのときだけ更新する。
 * splitAtom の PrimitiveAtom<PanelState> は書き込みの型を絞れないため、ペイン向けの atom はこれから派生させる。
 * 呼ぶたびに新しい atom を作るので、呼び出し側で panelAtom をキーにメモ化する
 */
export function circuitPanelAtom(
  panelAtom: PrimitiveAtom<PanelState>
): WritableAtom<
  CircuitPanelState | null,
  [(prev: CircuitPanelState) => CircuitPanelState],
  void
> {
  return atom(
    (get) => {
      const panel = get(panelAtom);
      return isCircuitPanel(panel) ? panel : null;
    },
    (_get, set, update: (prev: CircuitPanelState) => CircuitPanelState) => {
      set(panelAtom, (prev) => (isCircuitPanel(prev) ? update(prev) : prev));
    }
  );
}

const initialPanel = createDefaultPanel();

/** すべてのパネル状態を保持 */
export const panelsAtom = atom<PanelState[]>([initialPanel]);

/** panelsAtom を要素ごとの PrimitiveAtom に分割 */
export const panelAtomsAtom = splitAtom(panelsAtom, (panel) => panel.id);

/** アクティブパネルの ID（タブが0個の場合は null） */
export const activePanelIdAtom = atom<PanelId | null>(initialPanel.id);

/** アクティブパネルの PrimitiveAtom（splitAtom が生成したもの）。タブが0個なら undefined */
export const activePanelAtom = atom((get) => {
  const panelAtoms = get(panelAtomsAtom);
  const panels = get(panelsAtom);
  const activeId = get(activePanelIdAtom);
  if (activeId === null) return undefined;
  const idx = panels.findIndex((p) => p.id === activeId);
  if (idx < 0) return undefined;
  return panelAtoms[idx];
});

/** アクティブパネルが読み取り専用か（インスタンスタブ） */
export const activePanelReadOnlyAtom = atom((get) => {
  const panelAtom = get(activePanelAtom);
  return panelAtom ? isReadOnlyPanel(get(panelAtom)) : false;
});
