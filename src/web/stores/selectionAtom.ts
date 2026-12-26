import { atom } from 'jotai';
import type { ModuleJson } from 'lgcell2-core';
import type {
  CircuitRef,
  ClipboardData,
  PanelId,
  Pos,
  SelectionRect,
} from '../types/circuit';
import { isCircuitPanel } from '../types/circuit';
import { resolveCircuitInput } from '../utils/circuitResolver';
import { panelsAtom } from './panelAtom';
import { projectAtom } from './projectAtom';

/** View モードで選択中のセル */
export const viewSelectedCellsAtom = atom<Pos[]>([]);

/** 矩形ドラッグ中の rect（ドラッグ中でなければ null） */
export const selectionRectAtom = atom<SelectionRect | null>(null);

/** アプリケーション内クリップボード */
export const clipboardAtom = atom<ClipboardData | null>(null);

/** モジュールの選択 */
export interface ModuleSelection {
  panelId: PanelId;
  /** パネルが表示する本体の modules の添字 */
  index: number;
  /** 選択した時点の ModuleJson の参照。同一性の確認に使う */
  module: ModuleJson;
}

/**
 * 選択中のモジュール。どのパネルの、何番目のモジュールか。
 * パネル単位で持つ（同じ定義の編集タブとインスタンスタブの間で選択が漏れないように）。
 * 読むときは selectedModuleViewAtom を使う
 */
export const selectedModuleAtom = atom<ModuleSelection | null>(null);

/** 選択中のモジュールと、それを置いている回路 */
export interface SelectedModuleView extends ModuleSelection {
  host: CircuitRef;
}

/**
 * 有効な選択。modules[index] === module（参照の一致）を確かめ、違えば null として扱う。
 * projectAtom は不変更新なので、触れていないモジュールの参照は保たれる。前方のモジュールが消えて添字がずれた場合も、
 * 別のモジュールを指したまま操作することがない
 */
export const selectedModuleViewAtom = atom<SelectedModuleView | null>((get) => {
  const selection = get(selectedModuleAtom);
  if (!selection) return null;
  const panel = get(panelsAtom).find((p) => p.id === selection.panelId);
  if (!panel || !isCircuitPanel(panel)) return null;
  const body = resolveCircuitInput(get(projectAtom), panel.circuitRef);
  if (body.modules?.[selection.index] !== selection.module) return null;
  return { ...selection, host: panel.circuitRef };
});

/**
 * Inspector のインスタンス名の欄にフォーカスする要求（コンテキストメニューの「名前を変更」）。
 * InspectorModuleSection が一度だけ消費する（null に戻す）
 */
export const inspectorFocusRequestAtom = atom<'instance-name' | null>(null);
