import { atom } from 'jotai';
import { splitAtom } from 'jotai/utils';
import type { PanelId, PanelState } from '../types/circuit';
import type { WasmCircuitInput } from '../libs/lgcell2-core/lgcell2_core';
import defaultCircuitJson from '../resources/default-circuit.json';

const defaultCircuit = defaultCircuitJson as WasmCircuitInput;

/** パネルタイトルの自動命名で使う次の番号を算出する */
function nextPanelNumber(panels: PanelState[]): number {
  let max = 0;
  for (const p of panels) {
    const m = p.title.match(/^Circuit (\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return max + 1;
}

/** デフォルトパネルを作成する。テスト用に idGenerator を注入可能 */
export function createDefaultPanel(
  idGenerator: () => string = () => crypto.randomUUID()
): PanelState {
  return {
    id: idGenerator(),
    title: 'Circuit 1',
    circuitInput: defaultCircuit,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
}

/** 新しいパネルを作成し、パネル一覧に追加した結果を返す */
export function createPanel(
  panels: PanelState[],
  idGenerator: () => string = () => crypto.randomUUID()
): { panels: PanelState[]; newId: PanelId } {
  const num = nextPanelNumber(panels);
  const newPanel: PanelState = {
    id: idGenerator(),
    title: `Circuit ${num}`,
    circuitInput: defaultCircuit,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
  return { panels: [...panels, newPanel], newId: newPanel.id };
}

/** パネルを削除した結果を返す。最後の1つは削除不可（null を返す） */
export function removePanel(
  panels: PanelState[],
  id: PanelId
): PanelState[] | null {
  if (panels.length <= 1) return null;
  return panels.filter((p) => p.id !== id);
}

/** パネルのタイトルを変更 */
export function renamePanel(
  panels: PanelState[],
  id: PanelId,
  title: string
): PanelState[] {
  return panels.map((p) => (p.id === id ? { ...p, title } : p));
}

const initialPanel = createDefaultPanel();

/** すべてのパネル状態を保持 */
export const panelsAtom = atom<PanelState[]>([initialPanel]);

/** panelsAtom を要素ごとの PrimitiveAtom に分割 */
export const panelAtomsAtom = splitAtom(panelsAtom, (panel) => panel.id);

/** アクティブパネルの ID */
export const activePanelIdAtom = atom<PanelId>(initialPanel.id);

/**
 * アクティブパネルの PrimitiveAtom（読み取り専用で返す）。
 *
 * splitAtom が生成した個別 Atom の中からアクティブパネルに対応するものを返す。
 */
export const activePanelAtom = atom((get) => {
  const panelAtoms = get(panelAtomsAtom);
  const panels = get(panelsAtom);
  const activeId = get(activePanelIdAtom);
  const idx = panels.findIndex((p) => p.id === activeId);
  return panelAtoms[idx];
});
