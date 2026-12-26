import type { CircuitPanelState, PanelState } from '../../../web/types/circuit';

/** 回路のパネルとして読む（テストで回路のパネルの値を確かめるため）。回路のパネルでなければ失敗させる */
export function asCircuitPanel(
  panel: PanelState | undefined | null
): CircuitPanelState {
  if (!panel || panel.kind !== 'circuit') {
    throw new Error(`回路のパネルではありません: ${JSON.stringify(panel)}`);
  }
  return panel;
}
