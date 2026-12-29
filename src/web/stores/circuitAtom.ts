import { atom } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import { parseCircuit } from '../services/circuitParser';
import type { Circuit, CircuitRef } from '../types/circuit';
import { isCircuitPanel } from '../types/circuit';
import {
  applyCircuitInput,
  resolveCircuitInput,
  resolveSubPorts,
} from '../utils/circuitResolver';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';
import { activePanelAtom, activePanelReadOnlyAtom } from './panelAtom';
import { editProjectAtom } from './edit-project-atom';
import { projectAtom } from './projectAtom';

/**
 * アクティブパネルの回路参照。タブが無い場合と、コンソールのパネルでは null
 * （ツールバーの操作・circuitInputAtom の書き込みは無視される）
 */
export const activeCircuitRefAtom = atom<CircuitRef | null>((get) => {
  const panelAtom = get(activePanelAtom);
  if (!panelAtom) return null;
  const panel = get(panelAtom);
  return isCircuitPanel(panel) ? panel.circuitRef : null;
});

/**
 * 回路入力データ（アクティブパネルの回路参照に基づき projectAtom から派生）。
 *
 * 読み取り: activeCircuitRef に対応するワイヤ群を返す。タブが0個なら空の回路。
 * 書き込み: editProjectAtom で projectAtom の該当部分を更新する。タブが0個なら無視（null）。
 * 拒否したら理由（読み取り専用のパネル・シミュレーション中）を返す。
 *
 * 描画・グリッド編集はペインスコープ版（usePaneScopedAtoms）を使う。
 * こちらはツールバー・コンテキストメニュー等、アクティブパネルを対象とする操作で使う。
 */
export const circuitInputAtom = atom(
  (get): CircuitJson => {
    const project = get(projectAtom);
    const ref = get(activeCircuitRefAtom);
    if (!ref) return { wires: [] };
    return resolveCircuitInput(project, ref);
  },
  (
    get,
    set,
    update: CircuitJson | ((prev: CircuitJson) => CircuitJson)
  ): string | null => {
    const ref = get(activeCircuitRefAtom);
    // タブがないときは書くものがない
    if (!ref) return null;
    // 読み取り専用のパネル（インスタンスタブ）には書かない（最後の砦）。シミュレーション中の拒否は editProjectAtom が行う
    if (get(activePanelReadOnlyAtom)) {
      return EDIT_LOCK_MESSAGES.readOnlyInstance;
    }
    const newInput =
      typeof update === 'function' ? update(get(circuitInputAtom)) : update;
    return set(editProjectAtom, (p) => applyCircuitInput(p, ref, newInput));
  }
);

/** アクティブパネルのパース済み回路データ（サブ回路ならポート端子情報付き） */
export const circuitAtom = atom<Circuit>((get) => {
  const ref = get(activeCircuitRefAtom);
  if (!ref) return parseCircuit({ wires: [] });
  const project = get(projectAtom);
  return parseCircuit(
    resolveCircuitInput(project, ref),
    resolveSubPorts(project, ref)
  );
});
