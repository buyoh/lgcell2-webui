import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CELL_SIZE,
  MAX_CELL_SIZE,
  MIN_CELL_SIZE,
  cellCenter,
  clampCellSize,
  getVisibleGridRange,
  gridToSvg,
  posKey,
  svgToGrid,
} from '../../../web/utils/gridGeometry';

describe('gridGeometry', () => {
  it('posKey は座標を "x,y" 形式の文字列に変換する', () => {
    expect(posKey(3, 5)).toBe('3,5');
    expect(posKey(-1, -2)).toBe('-1,-2');
  });

  it('gridToSvg はグリッド座標を絶対 SVG 座標へ変換する', () => {
    expect(gridToSvg(3, 5)).toEqual({
      x: 3 * DEFAULT_CELL_SIZE,
      y: 5 * DEFAULT_CELL_SIZE,
    });
    expect(gridToSvg(-2, -3)).toEqual({
      x: -2 * DEFAULT_CELL_SIZE,
      y: -3 * DEFAULT_CELL_SIZE,
    });
  });

  it('cellCenter はセル中心座標を返す', () => {
    expect(cellCenter(4, 6)).toEqual({
      cx: 4 * DEFAULT_CELL_SIZE + DEFAULT_CELL_SIZE / 2,
      cy: 6 * DEFAULT_CELL_SIZE + DEFAULT_CELL_SIZE / 2,
    });
  });

  it('getVisibleGridRange は offset と viewport サイズから描画範囲を計算する', () => {
    expect(
      getVisibleGridRange({ x: 130, y: 75 }, { width: 180, height: 120 })
    ).toEqual({
      startGx: 1,
      startGy: 0,
      visibleCols: 6,
      visibleRows: 5,
    });
  });

  it.each([
    { name: 'セルの左上', sx: 180, sy: 300, cs: undefined, gx: 3, gy: 5 },
    {
      name: 'セル内の任意の位置',
      sx: 210,
      sy: 330,
      cs: undefined,
      gx: 3,
      gy: 5,
    },
    { name: 'カスタム cellSize', sx: 80, sy: 120, cs: 40, gx: 2, gy: 3 },
    {
      name: '負の SVG 座標',
      sx: -120,
      sy: -180,
      cs: undefined,
      gx: -2,
      gy: -3,
    },
  ])('svgToGrid: $name', ({ sx, sy, cs, gx, gy }) => {
    expect(svgToGrid(sx, sy, cs)).toEqual({ gx, gy });
  });

  describe('clampCellSize', () => {
    it('範囲内の値はそのまま返す', () => {
      expect(clampCellSize(60)).toBe(60);
    });

    it('範囲外の値は下限・上限に収める', () => {
      expect(clampCellSize(1)).toBe(MIN_CELL_SIZE);
      expect(clampCellSize(1000)).toBe(MAX_CELL_SIZE);
    });

    it('有限値でなければ null を返す', () => {
      expect(clampCellSize(NaN)).toBeNull();
      expect(clampCellSize(Infinity)).toBeNull();
    });
  });
});
