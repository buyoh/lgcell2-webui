import type {
  CircuitJson,
  WasmCellState,
  WasmTickResult,
} from '../libs/lgcell2-core/lgcell2_core';
import type { CellStateMap } from '../types/circuit';

/**
 * テスト用依存性注入に対応したシミュレータのインターフェース。
 * WasmSimulator がそのまま実装する。tick 数・tick 番号は core に合わせて bigint で扱う
 */
export interface ISimulator {
  run(ticks: bigint): WasmTickResult;
  getState(): WasmCellState[];
  readonly currentTick: bigint;
  free(): void;
}

/** ISimulator を生成するファクトリのインターフェース */
export interface ISimulatorFactory {
  /** 生成できない回路（core が拒否する回路）なら null を返す */
  create(input: CircuitJson): ISimulator | null;
}

/** WasmCellState[] を CellStateMap に変換する */
export function toCellStateMap(cells: WasmCellState[]): CellStateMap {
  const map = new Map<string, boolean>();
  for (const cell of cells) {
    map.set(`${cell.x},${cell.y}`, cell.value);
  }
  return map;
}
