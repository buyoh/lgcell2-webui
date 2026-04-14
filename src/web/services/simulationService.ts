import type {
  WasmCircuitInput,
  WasmCellState,
  WasmTickResult,
} from '../libs/lgcell2-core/lgcell2_core';
import type { CellStateMap } from '../types/circuit';

/** テスト用依存性注入に対応したシミュレータのインターフェース */
export interface ISimulator {
  run(ticks: number): WasmTickResult;
  getState(): WasmCellState[];
  readonly currentTick: number;
  free(): void;
}

/** ISimulator を生成するファクトリのインターフェース */
export interface ISimulatorFactory {
  create(input: WasmCircuitInput): ISimulator | null;
}

/** WasmCellState[] を CellStateMap に変換する */
export function toCellStateMap(cells: WasmCellState[]): CellStateMap {
  const map = new Map<string, boolean>();
  for (const cell of cells) {
    map.set(`${cell.x},${cell.y}`, cell.value);
  }
  return map;
}
