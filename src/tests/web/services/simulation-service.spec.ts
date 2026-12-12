import { describe, it, expect } from 'vitest';
import { toCellStateMap } from '../../../web/services/simulationService';
import type { WasmCellState } from '../../../web/libs/lgcell2-core/lgcell2_core';

describe('toCellStateMap', () => {
  it('WasmCellState[] を CellStateMap に変換する', () => {
    const cells: WasmCellState[] = [
      { x: 0, y: 0, value: false },
      { x: 1, y: 0, value: true },
    ];
    const map = toCellStateMap(cells);
    expect(map.get('0,0')).toBe(false);
    expect(map.get('1,0')).toBe(true);
  });

  it('キーが "x,y" 形式である', () => {
    const cells: WasmCellState[] = [{ x: 3, y: 5, value: true }];
    const map = toCellStateMap(cells);
    expect(map.has('3,5')).toBe(true);
  });

  it('空配列は空のMapを返す', () => {
    const map = toCellStateMap([]);
    expect(map.size).toBe(0);
  });

  it('負の座標も正しく変換される', () => {
    const cells: WasmCellState[] = [{ x: -1, y: -2, value: true }];
    const map = toCellStateMap(cells);
    expect(map.get('-1,-2')).toBe(true);
  });
});
