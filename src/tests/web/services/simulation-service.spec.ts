import { describe, it, expect } from 'vitest';
import { toCellStateMap } from '../../../web/services/simulationService';

describe('toCellStateMap', () => {
  it('WasmCellState[] を "x,y" をキーとする CellStateMap に変換する', () => {
    const map = toCellStateMap([
      { x: 0, y: 0, value: false },
      { x: 1, y: 0, value: true },
      { x: -1, y: -2, value: true },
    ]);
    expect([...map.entries()]).toEqual([
      ['0,0', false],
      ['1,0', true],
      ['-1,-2', true],
    ]);
  });
});
