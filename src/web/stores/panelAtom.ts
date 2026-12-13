import { atom } from 'jotai';
import { splitAtom } from 'jotai/utils';
import type { PanelId, PanelState, CircuitRef } from '../types/circuit';
import { MAIN_CIRCUIT_REF, circuitRefEquals } from '../types/circuit';
import { DEFAULT_CELL_SIZE } from '../utils/gridGeometry';

/** デフォルトパネルを作成する。テスト用に idGenerator を注入可能 */
export function createDefaultPanel(
  idGenerator: () => string = () => crypto.randomUUID()
): PanelState {
  return {
    id: idGenerator(),
    circuitRef: MAIN_CIRCUIT_REF,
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
  const existing = panels.find((p) =>
    circuitRefEquals(p.circuitRef, circuitRef)
  );
  if (existing) return { panels, panelId: existing.id };

  const newPanel: PanelState = {
    id: idGenerator(),
    circuitRef,
    viewportOffset: { x: 0, y: 0 },
    cellSize: DEFAULT_CELL_SIZE,
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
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
