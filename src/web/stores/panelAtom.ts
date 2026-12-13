import { atom } from 'jotai';
import { splitAtom } from 'jotai/utils';
import type { CircuitJson, ModuleJson } from 'lgcell2-core';
import type { PanelId, PanelState, CircuitRef } from '../types/circuit';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { MAIN_CIRCUIT_REF, circuitRefEquals } from '../types/circuit';
import { DEFAULT_CELL_SIZE } from '../utils/gridGeometry';

/** デフォルトパネルを作成する。テスト用に idGenerator を注入可能 */
export function createDefaultPanel(
  idGenerator: () => string = () => crypto.randomUUID()
): PanelState {
  return {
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
    (p) => !isInstancePanel(p) && circuitRefEquals(p.circuitRef, circuitRef)
  );
  if (existing) return { panels, panelId: existing.id };

  const newPanel: PanelState = {
    id: idGenerator(),
    circuitRef,
    instancePath: null,
    viewportOffset: { x: 0, y: 0 },
    cellSize: DEFAULT_CELL_SIZE,
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
}

/** インスタンスタブか（instancePath が null でない） */
export function isInstancePanel(panel: PanelState): boolean {
  return panel.instancePath !== undefined && panel.instancePath !== null;
}

/** 読み取り専用のパネルか。インスタンスタブは読み取り専用（中の値を観測するためのタブ） */
export function isReadOnlyPanel(panel: PanelState): boolean {
  return isInstancePanel(panel);
}

function samePath(a: readonly string[], b: readonly string[]): boolean {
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
      p.instancePath &&
      samePath(p.instancePath, instancePath) &&
      !p.circuitRef.main &&
      p.circuitRef.id === defName
  );
  if (existing) return { panels, panelId: existing.id };
  const newPanel: PanelState = {
    id: idGenerator(),
    circuitRef: { main: false, id: defName },
    instancePath: [...instancePath],
    viewportOffset: { x: 0, y: 0 },
    cellSize: DEFAULT_CELL_SIZE,
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
}

/**
 * モジュールの改名に、開いているインスタンスタブの instancePath を追従させる。
 * パスを先頭からたどり、host の本体の oldName のモジュール（改名したモジュール）を通る段の名前を newName にする。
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
    const path = panel.instancePath;
    if (!path) return panel;
    let current: CircuitRef = MAIN_CIRCUIT_REF;
    let renamedPath: string[] | null = null;
    for (const [i, name] of path.entries()) {
      if (circuitRefEquals(current, host) && name === oldName) {
        renamedPath = [...path];
        renamedPath[i] = newName;
        break;
      }
      const modules: ModuleJson[] =
        resolveCircuitInput(project, current).modules ?? [];
      const m = modules.find((mod) => mod.name === name);
      if (!m) break;
      current = { main: false, id: m.def };
    }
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
  const panel = panels.find((p) => p.id === id);
  if (!panel) return null;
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
    if (p.circuitRef.main || p.circuitRef.id !== from) return p;
    changed = true;
    return { ...p, circuitRef: { main: false as const, id: to } };
  });
  return changed ? next : panels;
}

const initialPanel = createDefaultPanel();

/** すべてのパネル状態を保持 */
export const panelsAtom = atom<PanelState[]>([initialPanel]);

/** panelsAtom を要素ごとの PrimitiveAtom に分割 */
export const panelAtomsAtom = splitAtom(panelsAtom, (panel) => panel.id);

/** アクティブパネルの ID（タブが0個の場合は null） */
export const activePanelIdAtom = atom<PanelId | null>(initialPanel.id);

/**
 * アクティブパネルの PrimitiveAtom（読み取り専用で返す）。
 *
 * splitAtom が生成した個別 Atom の中からアクティブパネルに対応するものを返す。
 * タブが0個（activePanelIdAtom が null）の場合は undefined を返す。
 */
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
